/**
 * Agent 层类型：把「对话 / 工具调用 / 判定结果」串成一条可追溯的链路。
 *
 * 设计要点：
 * 1. 工具调用的参数与结果全部留痕，前端可以把「检索了什么、判定了哪份政策」原样展示。
 * 2. AgentEvent 是 SSE 的传输单元：status / token / tool_call / tool_result / verdict / error / done。
 * 3. 判定结论只能以 VerdictPayload 的形态出现（来自 matcher.evaluate），不让模型自己编一句话结论。
 */

import type { EvaluationResult } from '../domain/types.js';

export type AgentRole = 'user' | 'assistant' | 'tool' | 'system';

export interface AgentTurn {
  role: AgentRole;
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
  /** 给模型看的一句话摘要（保持短，避免撑爆上下文） */
  summary: string;
  /** 给前端渲染的结构化结果（可选） */
  data?: unknown;
  error?: string;
  durationMs: number;
}

/** 一次确定性判定的完整载荷：结论来自 matcher，不是模型写的 */
export interface VerdictPayload {
  policyId: string;
  policyTitle: string;
  overall: EvaluationResult['overall'];
  headline: string;
  summary: EvaluationResult['summary'];
  /** 需要向用户追问才能下结论的字段（label 列表） */
  missingFields: string[];
  result: EvaluationResult;
}

export type AgentEvent =
  | { type: 'status'; text: string }
  | { type: 'token'; text: string }
  | { type: 'tool_call'; call: ToolCallRecord }
  | { type: 'tool_result'; result: ToolResultRecord }
  | { type: 'verdict'; payload: VerdictPayload }
  | { type: 'error'; message: string }
  | { type: 'done'; usage?: { promptTokens: number; completionTokens: number } };

export interface AgentRequest {
  messages: AgentTurn[];
  /** 用户已填的个人情况（可选，来自表单或上一轮追问） */
  profile?: Record<string, unknown>;
  /** 用户正在看的政策（可选） */
  policyId?: string;
}

export interface AgentOptions {
  maxRounds?: number;
  signal?: AbortSignal;
}
