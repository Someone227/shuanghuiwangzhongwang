/**
 * Agent 对话的 SSE 客户端。
 *
 * 为什么不用 EventSource：它只支持 GET，而对话需要 POST 一段 JSON。
 * 这里用 fetch + ReadableStream 自己解析 text/event-stream。
 *
 * 事件类型与 server/src/agent/types.ts 的 AgentEvent 一一对应。
 */

export interface AgentTurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ToolResultRecord {
  id: string;
  name: string;
  ok: boolean;
  summary: string;
  data?: unknown;
  error?: string;
  durationMs: number;
}

/** search_policies 单条命中：关键词 / 本地语义双路检索的来源与出处 */
export interface PolicySearchHit {
  id: string;
  title: string;
  category: string;
  issuer?: string;
  year?: number | string;
  score: number;
  snippet: string;
  /** 命中片段出处：章节标题 / 条件组名 / 材料清单 */
  ref?: string;
  kind?: 'section' | 'group' | 'material';
  /** 命中的检索通道：keyword 关键词、semantic 语义 */
  sources?: Array<'keyword' | 'semantic'>;
  keywordScore?: number;
  semanticScore?: number;
}

export interface VerdictSummary {
  pass: number;
  fail: number;
  unknown: number;
  warn: number;
  requiredTotal: number;
}

export interface VerdictPayload {
  policyId: string;
  policyTitle: string;
  overall: 'pass' | 'fail' | 'unknown' | 'warn';
  headline: string;
  summary: VerdictSummary;
  missingFields: string[];
  /** 完整判定结果：结构与 domain/types.ts 的 EvaluationResult 一致 */
  result: unknown;
}

export type AgentEvent =
  | { type: 'status'; text: string }
  | { type: 'token'; text: string }
  | { type: 'tool_call'; call: ToolCallRecord }
  | { type: 'tool_result'; result: ToolResultRecord }
  | { type: 'verdict'; payload: VerdictPayload }
  | { type: 'error'; message: string }
  | { type: 'done'; usage?: { promptTokens: number; completionTokens: number } };

export interface StreamOptions {
  messages: AgentTurnMessage[];
  profile?: Record<string, unknown>;
  policyId?: string;
  signal?: AbortSignal;
  onEvent: (event: AgentEvent) => void;
}

function parseErrorEnvelope(text: string): string {
  try {
    const payload = JSON.parse(text) as { error?: string };
    if (payload?.error) return payload.error;
  } catch {
    /* 不是 JSON，走通用提示 */
  }
  return text || '请求失败';
}

/** 发起一次对话，事件逐个回调；返回后连接已关闭 */
export async function streamAgentChat(options: StreamOptions): Promise<void> {
  let res: Response;
  try {
    res = await fetch('/api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: options.messages,
        profile: options.profile,
        policyId: options.policyId,
      }),
      signal: options.signal,
    });
  } catch {
    throw new Error('连不上后端服务，请确认已运行 pnpm dev（server 端口 8787）');
  }

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => '');
    throw new Error(parseErrorEnvelope(text));
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';
    for (const block of blocks) {
      let payload = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('data:')) payload += line.slice(5).trim();
      }
      if (!payload) continue;
      try {
        options.onEvent(JSON.parse(payload) as AgentEvent);
      } catch {
        /* 半帧（被拆开的 JSON）丢弃即可，下一轮会补齐 */
      }
    }
  }
}

/** 工具名的中文展示名：卡片标题用，避免直接把 snake_case 甩给用户 */
export const TOOL_LABELS: Record<string, string> = {
  search_policies: '检索政策库',
  get_policy_detail: '读取政策条件',
  match_policy: '逐条判定',
  radar_match: '政策雷达扫描',
  get_calendar: '查询申报时间',
};
