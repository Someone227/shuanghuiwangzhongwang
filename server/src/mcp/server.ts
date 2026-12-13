/**
 * MCP Server：把确定性判定引擎暴露给任何 MCP 客户端（Claude Desktop / Cursor / Continue）。
 *
 * 为什么单独做一层：别的队伍把 AI 做进自己的网页；我们把判定引擎做成
 * 行业标准协议下的工具 —— 任何支持 MCP 的编辑器都能直接问「我这种条件能申国家助学金吗」，
 * 拿到的结论和网页版完全一致（同一个 matcher.evaluate）。
 *
 * 通信走 stdio：stdout 只允许协议消息，日志一律写 stderr。
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';

import { runTool, TOOL_SCHEMAS } from '../agent/tools.js';

const server = new Server(
  { name: 'neng-shen-ma', version: '1.0.0' },
  {
    capabilities: { tools: {} },
    instructions:
      '能申吗 · 政策资格匹配器。提供中国国家级学生资助政策的检索与资格判定。所有资格结论来自确定性规则引擎，可复现、可追溯原文。回答用户前请先调用 match_policy，不要凭空判断。',
  },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOL_SCHEMAS.map((schema) => ({
    name: schema.function.name,
    description: schema.function.description,
    inputSchema: schema.function.parameters as { type: 'object'; [key: string]: unknown },
  })),
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const name = request.params.name;
  const args = (request.params.arguments ?? {}) as Record<string, unknown>;
  const outcome = await runTool({ id: `mcp-${Date.now()}`, name, args }, { profile: {} });
  return {
    content: [{ type: 'text', text: outcome.record.ok ? outcome.record.summary : `调用失败：${outcome.record.summary}` }],
    isError: !outcome.record.ok,
  };
});

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[mcp] 能申吗 MCP server 已启动（stdio），工具数：' + TOOL_SCHEMAS.length);
}

main().catch((error: unknown) => {
  console.error('[mcp] 启动失败：', error);
  process.exit(1);
});
