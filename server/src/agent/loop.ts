/**
 * Agent 主循环：规划 → 调工具 → 拿确定性结果 → 流式作答。
 *
 * 两段式设计（成本与体验的折中）：
 * 1. 决策段：非流式调用，只判断「要不要调工具、调哪个」；
 * 2. 生成段：流式调用，把最终回答逐 token 吐给前端。
 * 这样工具轮次不需要处理增量 tool_calls 解析，最终回答又是真流式。
 *
 * 兜底策略：
 * - 模型没拿到任何判定结果就想下结论 → 注入提醒重来一次；
 * - 达到轮数上限 → 强制收尾，不许继续调工具；
 * - 工具异常 → 把错误摘要喂回模型，让它自己换路。
 */

import { chat, chatStream, type LlmMessage, type LlmUsage } from './llm.js';
import { NO_VERDICT_REMINDER, ROUND_LIMIT_NOTICE, SYSTEM_PROMPT } from './prompts.js';
import { runTool, TOOL_NAMES, TOOL_SCHEMAS, type ToolContext } from './tools.js';
import type { AgentEvent, AgentOptions, AgentRequest, ToolCallRecord } from './types.js';

const DEFAULT_MAX_ROUNDS = 5;

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(raw || '{}');
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function addUsage(target: LlmUsage, delta: LlmUsage): void {
  target.promptTokens += delta.promptTokens;
  target.completionTokens += delta.completionTokens;
}

export async function runAgent(
  request: AgentRequest,
  emit: (event: AgentEvent) => void,
  options: AgentOptions = {},
): Promise<void> {
  const maxRounds = Math.max(1, Math.min(options.maxRounds ?? DEFAULT_MAX_ROUNDS, 8));
  const messages: LlmMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }];

  for (const turn of request.messages) {
    if (turn.role !== 'user' && turn.role !== 'assistant') continue;
    const content = typeof turn.content === 'string' ? turn.content.trim() : '';
    if (!content) continue;
    messages.push({ role: turn.role, content });
  }
  if (request.policyId) {
    messages.push({ role: 'user', content: `（用户当前正在查看政策 ${request.policyId}）` });
  }

  const context: ToolContext = { profile: { ...(request.profile ?? {}) } };
  const usage: LlmUsage = { promptTokens: 0, completionTokens: 0 };
  let verdictSeen = false;
  let corrected = false;

  const streamAnswer = async (): Promise<void> => {
    emit({ type: 'status', text: '正在整理结论…' });
    let full = '';
    let buffer = '';
    let lastFlush = Date.now();
    // DeepSeek 的 delta 常按单字返回，直接透传会产生上百个 SSE 事件；
    // 这里按「攒够 6 字或间隔 40ms」合并，前端渲染更顺，事件数降一个量级。
    const flush = (force = false): void => {
      if (!buffer) return;
      const now = Date.now();
      if (!force && buffer.length < 6 && now - lastFlush < 40) return;
      emit({ type: 'token', text: buffer });
      buffer = '';
      lastFlush = now;
    };
    for await (const chunk of chatStream({ messages, signal: options.signal })) {
      if (chunk.type === 'token') {
        full += chunk.text;
        buffer += chunk.text;
        flush();
      } else {
        addUsage(usage, chunk.usage);
      }
    }
    flush(true);
    if (!full.trim()) emit({ type: 'token', text: '（模型没有返回内容，请重试或换一种问法。）' });
    emit({ type: 'done', usage });
  };

  for (let round = 0; round < maxRounds; round += 1) {
    const decision = await chat({ messages, tools: TOOL_SCHEMAS, signal: options.signal });
    addUsage(usage, decision.usage);

    if (decision.toolCalls.length === 0) {
      // 模型没调工具：要么它想直接回答（可能违规），要么信息已足够
      if (!verdictSeen && !corrected) {
        corrected = true;
        if (decision.content.trim()) messages.push({ role: 'assistant', content: decision.content });
        messages.push({ role: 'user', content: NO_VERDICT_REMINDER });
        continue;
      }
      messages.push({ role: 'assistant', content: decision.content });
      messages.push({
        role: 'user',
        content: verdictSeen
          ? '请基于上面的判定结果，用一段话回答用户，最后给出下一步建议。不要再调用工具。'
          : '你目前没有任何判定结果。请如实告诉用户还需要补充哪些信息才能判断，不要给出资格结论。',
      });
      await streamAnswer();
      return;
    }

    // 有工具调用：把 assistant 的 tool_calls 原样回填，再逐个执行
    if (decision.content.trim()) emit({ type: 'status', text: decision.content.trim().slice(0, 80) });
    messages.push({ role: 'assistant', content: decision.content, tool_calls: decision.toolCalls });

    for (const toolCall of decision.toolCalls) {
      const name = toolCall.function.name;
      if (!TOOL_NAMES.has(name)) {
        messages.push({ role: 'tool', tool_call_id: toolCall.id, content: `未知工具 ${name}，可用工具：${[...TOOL_NAMES].join('、')}` });
        continue;
      }
      const args = parseArgs(toolCall.function.arguments);
      const record: ToolCallRecord = { id: toolCall.id, name, args };
      emit({ type: 'tool_call', call: record });
      const outcome = await runTool(record, context);
      emit({ type: 'tool_result', result: outcome.record });
      if (outcome.verdict) {
        verdictSeen = true;
        emit({ type: 'verdict', payload: outcome.verdict });
      }
      // 把工具里带的个人情况累积下来，后续工具（尤其 radar）可以复用
      if (name === 'match_policy' || name === 'radar_match') {
        const incoming = args.profile;
        if (typeof incoming === 'object' && incoming !== null && !Array.isArray(incoming)) {
          Object.assign(context.profile, incoming as Record<string, unknown>);
        }
      }
      messages.push({ role: 'tool', tool_call_id: toolCall.id, content: outcome.record.summary });
    }
  }

  // 轮数用尽：强制收尾
  messages.push({ role: 'user', content: ROUND_LIMIT_NOTICE });
  await streamAnswer();
}
