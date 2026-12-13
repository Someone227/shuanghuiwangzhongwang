/**
 * SSE 输出封装：把 AgentEvent 编码成 text/event-stream。
 * 前端用 fetch + ReadableStream 读取（EventSource 不支持 POST）。
 */

import type { Response } from 'express';

import type { AgentEvent } from './types.js';

export function sseInit(res: Response): void {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  // nginx 之类的反向代理会缓冲流式响应，显式关掉
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
}

export function sseSend(res: Response, event: AgentEvent): void {
  if (res.writableEnded) return;
  res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

export function sseClose(res: Response): void {
  if (res.writableEnded) return;
  res.write('event: end\ndata: {"type":"end"}\n\n');
  res.end();
}
