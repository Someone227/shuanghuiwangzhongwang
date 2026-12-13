/**
 * Agent 路由：/api/agent/tools（能力清单）与 /api/agent/chat（SSE 对话）。
 *
 * 与其它路由的区别：这是本项目唯一在运行期调用大模型的入口。
 * 判定链路（matcher/radar/calendar）仍然是纯函数，不受影响。
 */

import { Router } from 'express';

import { runAgent } from '../agent/loop.js';
import { sseClose, sseInit, sseSend } from '../agent/stream.js';
import { TOOL_SCHEMAS } from '../agent/tools.js';
import type { AgentRequest, AgentTurn } from '../agent/types.js';
import { config } from '../config.js';

export const agentRouter = Router();

const MAX_TURNS = 20;
const MAX_TURN_CHARS = 2000;

function normalizeMessages(input: unknown): AgentTurn[] {
  if (!Array.isArray(input)) return [];
  const turns: AgentTurn[] = [];
  for (const item of input) {
    if (typeof item !== 'object' || item === null) continue;
    const { role, content } = item as { role?: unknown; content?: unknown };
    if (role !== 'user' && role !== 'assistant') continue;
    if (typeof content !== 'string') continue;
    const text = content.trim().slice(0, MAX_TURN_CHARS);
    if (!text) continue;
    turns.push({ role, content: text });
  }
  return turns.slice(-MAX_TURNS);
}

/** 能力清单：前端据此展示「这个助手能做什么」，也方便评委核对工具集 */
agentRouter.get('/agent/tools', (_req, res) => {
  res.json({ ok: true, data: TOOL_SCHEMAS.map((tool) => tool.function) });
});

agentRouter.post('/agent/chat', async (req, res) => {
  const body = (req.body ?? {}) as { messages?: unknown; profile?: unknown; policyId?: unknown };
  const messages = normalizeMessages(body.messages);
  if (messages.length === 0) {
    res.status(400).json({ ok: false, error: 'messages 不能为空' });
    return;
  }
  if (!config.deepseek.apiKey) {
    res.status(503).json({
      ok: false,
      error: '服务端未配置 DEEPSEEK_API_KEY：AI 对话不可用，但确定性判定功能不受影响。',
    });
    return;
  }

  const profile =
    typeof body.profile === 'object' && body.profile !== null && !Array.isArray(body.profile)
      ? (body.profile as Record<string, unknown>)
      : undefined;
  const policyId = typeof body.policyId === 'string' ? body.policyId : undefined;
  const request: AgentRequest = { messages, profile, policyId };

  const controller = new AbortController();
  res.on('close', () => controller.abort());

  sseInit(res);
  try {
    await runAgent(request, (event) => sseSend(res, event), { signal: controller.signal });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const friendly = message.includes('aborted') || message.includes('AbortError')
      ? '请求已中断'
      : `AI 服务异常：${message.slice(0, 200)}`;
    sseSend(res, { type: 'error', message: friendly });
  } finally {
    sseClose(res);
  }
});
