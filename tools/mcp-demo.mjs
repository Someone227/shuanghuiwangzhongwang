/**
 * MCP 演示脚本：以真实 MCP 客户端通过 stdio 连接 server/src/mcp/server.ts，
 * 依次完成 initialize、tools/list、tools/call(match_policy)。
 * 用法（仓库根目录）：node tools/mcp-demo.mjs
 */
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Client } from '../server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StdioClientTransport } from '../server/node_modules/@modelcontextprotocol/sdk/dist/esm/client/stdio.js';

const toolsDir = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(toolsDir, '../server');
const tsxCli = path.join(serverDir, 'node_modules/tsx/dist/cli.mjs');
const serverEntry = path.join(serverDir, 'src/mcp/server.ts');
const env = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== undefined));

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [tsxCli, serverEntry],
  cwd: serverDir,
  env,
  stderr: 'inherit',
});
const client = new Client({ name: 'nengshenma-demo', version: '1.0.0' });

try {
  await client.connect(transport);
  console.log('[1] initialize 完成：' + JSON.stringify(client.getServerVersion()));

  const { tools } = await client.listTools();
  console.log(`[2] tools/list 返回 ${tools.length} 个工具：` + tools.map((tool) => tool.name).join(', '));

  const result = await client.callTool({
    name: 'match_policy',
    arguments: {
      policyId: 'national-education-grant',
      profile: {
        'student.status': '全日制普通本科',
        'school.type': '公办普通本科高校',
        'school.isNormalFree': false,
        'family.economicDifficulty': '已认定为家庭经济困难',
        'personal.political': true,
        'personal.lawAbiding': true,
        'personal.honest': true,
        'personal.diligent': true,
        'personal.thrifty': true,
      },
    },
  });
  console.log('[3] tools/call match_policy（national-education-grant · 9 项信息齐全的示例画像）返回：');
  for (const block of result.content ?? []) {
    if (block.type === 'text') console.log(block.text);
  }
  if (result.isError) {
    console.error('MCP 工具调用失败');
    process.exitCode = 1;
  }
} catch (error) {
  console.error('MCP 演示失败：', error);
  process.exitCode = 1;
} finally {
  await client.close().catch(() => {});
}
