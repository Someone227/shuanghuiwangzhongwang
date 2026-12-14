# 国赛 AI 改造进度（feat/national-ai）

> 最后更新：2026-12-14 12:50 · 分支 `feat/national-ai` · `main` 保持旧版可回滚

## 目标

省赛 75 分（B 组省第 37 名）失分集中在「AI 技术深度 35%」：Agent/RAG/多模态/MCP 四项为零。
本次改造在不改判定语义（`server/src/domain/*` 零改动）的前提下，补齐这四项。

## 已完成

| 模块 | 内容 | 提交 |
| --- | --- | --- |
| D1 Agent 骨架 | 5 工具 + DeepSeek function calling + 两段式循环（决策非流式/生成流式）+ SSE 路由 | `d9c45d5` |
| D2 修正 | 雷达槽位映射（36 条路径→槽位）、数字归一化、token 事件节流 | `70efabd` |
| D3 前端 | `/advisor` 对话页：工具卡片、判定卡片、流式渲染、停止/清空 | `b3a02ea` |
| D4 RAG | 418 块语料 + bge-small-zh（q8）+ 余弦检索 + 混合检索（阈值 0.5）+ 索引入库 | `d7538d0` |
| D5 MCP | stdio MCP Server，5 工具对外暴露，SDK Client 实测通过 | `3bad7e8` |
| D6-7 多模态 | 截图 OCR（本地 tesseract，115 字/置信度 90）+ 语音输入（Web Speech API）+ `/import` 页 | `254b23f` |
| D8 技术文档 v2 | 第 4 章 AI 架构重写（建库期编译 + 运行期 Agent/RAG/MCP/多模态 + 降级链）、数字更新（11 路由/27 端点/106 测试/13 文件）、附录压至 2 页、全文 30 页；输出桌面《能申吗-技术文档-v2.0.pdf》 | 本次提交 |

## 验证基线（下次改动后必须复跑）

- 服务端：`cd server && .\node_modules\.bin\tsc.cmd --noEmit -p tsconfig.json`
- 测试：`cd server && .\node_modules\.bin\tsx.cmd --test "src/**/*.test.ts"` → 当前 **106 项全过**
- 前端：`cd web && .\node_modules\.bin\vue-tsc.cmd --noEmit`
- 端到端：`pnpm dev` 后打开 `http://localhost:5173/advisor`，问「我是大二本科生，家里务农，家庭年收入 3 万，能申请助学金吗」

## 环境说明

- Node 不在系统 PATH，用 DSH 自带：`C:\Users\30516\.dsh\dsh-runtimes\dsh-next-primary-runtime\dependencies\node\bin\node.exe`
- 模型缓存：`data/rag/models/`（约 40MB，已 gitignore）；重建索引：`pnpm --filter server exec tsx scripts/build-rag-index.ts`
- `.env` 需要 `DEEPSEEK_API_KEY`（服务端从仓库根目录兜底加载，`config.ts` 已修）
- 静态版（GitHub Pages）无后端：`/advisor` 与 `/import` 自动降级为提示卡片

## 待办

| 日期 | 任务 |
| --- | --- |
| 12/14-12/16 | ~~D8-10 技术文档 v2~~ → 已完成 30 页定稿；剩：目录页码已核对一致、12/26 前回填最终提交 SHA（现写 feat/national-ai 分支） |
| 12/14 ✅ | D11 README v2 完成，提交 51d15b7（README v2 + LICENSE + 技术文档 v2.0 PDF 入库）。待办：B 站视频链接仍省赛版 BV147sd6vEzq，D12 录新视频后替换（README:320） |
| 12/18 | D12 演示视频重录（5-8 分钟，含 Agent/RAG/OCR 演示），当晚传 B 站 |
| 12/14 ✅ | D13 提前完成：106 项测试全过、tsc/vue-tsc/build 全过、gh-pages 已发布 v2.0 静态版（commit c87eaf6）并线上验证 4 页面、ai-log 补国赛 M8 证据。剩 D12 视频（用户自理）、D14 提交、12/26 回填 SHA |
| 12/20 | D14 **提交**（官网个人中心，12/27 15:00 截止） |
| 12/21-12/27 | 缓冲（B 站审核、意外处理） |

## 关键风险

- 多模态语音输入未在自动化环境验证（需麦克风权限）
- RAG 阈值 0.5 是按当前 418 块语料实测定的，换语料要重测分布
- 国赛一等奖需要多模态+交互创新同时到顶，当前改造目标为二等奖（84~89 分区间）
