/**
 * DeepSeek 客户端（OpenAI 兼容协议）。
 *
 * 为什么不用官方 SDK：本项目坚持「零运行期外部依赖」的工程叙事，
 * 一个 200 行的 fetch 封装足以覆盖 chat + function calling + 流式，
 * 也避免了 SDK 版本升级带来的不可控变化。
 *
 * 失败策略：网络/5xx 自动重试 2 次（600ms / 1200ms 退避）；4xx 直接抛错。
 */

import { config, requireDeepSeekKey } from '../config.js';

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: LlmToolCall[];
  tool_call_id?: string;
}

export interface LlmToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface LlmToolSchema {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface LlmUsage {
  promptTokens: number;
  completionTokens: number;
}

export interface LlmChatOptions {
  messages: LlmMessage[];
  tools?: LlmToolSchema[];
  temperature?: number;
  maxTokens?: number;
  sessionId?: string;
  signal?: AbortSignal;
}

export interface LlmChatResult {
  content: string;
  toolCalls: LlmToolCall[];
  usage: LlmUsage;
}

export type LlmStreamChunk =
  | { type: 'token'; text: string }
  | { type: 'usage'; usage: LlmUsage };

const MAX_RETRY = 2;
const TIMEOUT_MS = 60_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.message.includes('aborted'));
}

async function post(body: unknown, signal?: AbortSignal): Promise<Response> {
  const key = requireDeepSeekKey();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const onAbort = (): void => controller.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    return await fetch(`${config.deepseek.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

function baseBody(options: LlmChatOptions, stream: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: config.deepseek.modelChat,
    messages: options.messages,
    temperature: options.temperature ?? 0,
    stream,
  };
  if (options.maxTokens) body.max_tokens = options.maxTokens;
  if (options.tools?.length) {
    body.tools = options.tools;
    body.tool_choice = 'auto';
  }
  if (stream) body.stream_options = { include_usage: true };
  return body;
}

function parseChatJson(json: unknown): LlmChatResult {
  const data = json as {
    choices?: Array<{ message?: { content?: string | null; tool_calls?: LlmToolCall[] } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const message = data.choices?.[0]?.message ?? {};
  return {
    content: typeof message.content === 'string' ? message.content : '',
    toolCalls: Array.isArray(message.tool_calls) ? message.tool_calls : [],
    usage: {
      promptTokens: data.usage?.prompt_tokens ?? 0,
      completionTokens: data.usage?.completion_tokens ?? 0,
    },
  };
}

/** 非流式对话：用于「判断是否需要调用工具」的回合 */
export async function chat(options: LlmChatOptions): Promise<LlmChatResult> {
  const body = baseBody(options, false);
  let lastError: unknown = null;
  for (let attempt = 0; attempt <= MAX_RETRY; attempt += 1) {
    try {
      const res = await post(body, options.signal);
      if (!res.ok) {
        const text = await res.text();
        if (res.status >= 400 && res.status < 500) {
          throw new Error(`DeepSeek 请求失败 (${res.status}): ${text.slice(0, 300)}`);
        }
        throw new Error(`DeepSeek 服务异常 (${res.status}): ${text.slice(0, 300)}`);
      }
      return parseChatJson(await res.json());
    } catch (error) {
      lastError = error;
      if (isAbortError(error) || String(error).includes('(4')) throw error;
      if (attempt < MAX_RETRY) await sleep(600 * (attempt + 1));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('DeepSeek 调用失败');
}

/** 流式对话：用于最终回答，逐 token 吐给前端 */
export async function* chatStream(options: LlmChatOptions): AsyncGenerator<LlmStreamChunk> {
  const res = await post(baseBody(options, true), options.signal);
  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    throw new Error(`DeepSeek 流式请求失败 (${res.status}): ${text.slice(0, 300)}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === '[DONE]') return;
        let json: unknown;
        try {
          json = JSON.parse(payload);
        } catch {
          continue;
        }
        const data = json as {
          choices?: Array<{ delta?: { content?: string | null } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
        };
        const text = data.choices?.[0]?.delta?.content;
        if (typeof text === 'string' && text.length > 0) yield { type: 'token', text };
        if (data.usage) {
          yield {
            type: 'usage',
            usage: {
              promptTokens: data.usage.prompt_tokens ?? 0,
              completionTokens: data.usage.completion_tokens ?? 0,
            },
          };
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
