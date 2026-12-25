# 国赛 AI 改造进度（已合并 main）

> 最后更新：2026-12-26 · 功能代码基线 `0109a01`（`main` 与 `feat/national-ai` 一致）· 静态演示 `gh-pages` 部署 `c50c93d`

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
| D6-7 多模态 | 截图 OCR（本地 tesseract，chi_sim）+ 语音输入（Web Speech API）+ `/import` 页 | `254b23f` |
| D8 技术文档 v2 | 第 4 章 AI 架构重写（建库期编译 + 运行期 Agent/RAG/MCP/多模态 + 降级链）、附录压至 2 页、全文 30 页 | `3fb84bf` |
| D9 收口 | RAG 来源/分数/片段可视化；离线评测 32 正 + 8 负（Recall@3 100%、MRR 0.979）；字段清洗修复；MCP 演示脚本；README/截图/文档同步 | `f05d888`、`79f9f6d` |
| D10 在线演示与隐私清理 | 静态版 `/advisor` 真实运行回放、`/import` 真实 OCR 示例、首页运行期 AI 展示；仓库本机路径清理；GitHub topics 补齐 | `0594fbc` |
| D11 README v2 | README 重写 + LICENSE + 技术文档 v2.0 PDF 入库 | `51d15b7` |
| D13 质量门 | 111 项测试（13 个测试文件）全过；前后端 typecheck/build 全过；静态版线上逐页验证 | 见下 |
| D15 离线可复现 | 本地 RAG 模型（约 24.5MB）与 OCR 语言包（约 2.5MB）随仓库提交，清理首次下载说明，README 补第三方资源许可；干净克隆无需外部模型缓存即可 111 项全过（0 skip） | `cd20a05` |
| D16 全站视觉升级 | 靛青 + 朱砂 + 泥金 + 宣纸纸面美学；11 个视图与 6 个组件统一、首页判定意见书预览、登录双栏、4 张截图重拍；无头浏览器 20 组页面/主题组合审计 0 错误 0 溢出 | `0109a01` |

## 验证基线（下次改动后必须复跑）

- 安装与启动：Node.js ≥ 20.19、pnpm ≥ 9；`pnpm install` → `pnpm dev`（前端 `http://localhost:5173`、后端 `http://localhost:8787`）
- 测试：`pnpm test` → 当前 **111 项全过**（13 个测试文件）
- 类型检查：`pnpm typecheck`（web + server）
- 构建：`pnpm build`
- 视觉升级后复验（2026-12-25）：`vue-tsc --noEmit`、`vite build` 通过；`pnpm test` 111 项全过；浅/深色 × 多视口共 20 组无头 DOM 审计 0 控制台错误、0 横向溢出；线上静态版首页、`/advisor` 真实回放与 `/import` OCR 示例验证通过
- 可复现性（2026-12-24 实测）：从 `main` 做全新克隆（不带 `.env`、不额外拷模型）→ `pnpm install --frozen-lockfile` → `pnpm test` 111 过 / 0 fail / 0 skip；`pnpm typecheck`、`pnpm build` 全过；`pnpm --filter server eval:rag` 复现 Recall@3 100%、Recall@1 96.9%、MRR 0.979；`node tools/mcp-demo.mjs` 5 工具与 9/9 判定通过；OCR 实测 275 字 / 置信度 90 / 约 1.2 秒
- 端到端：`pnpm dev` 后打开 `http://localhost:5173/advisor`，问「我是大二本科生，家里务农，家庭年收入 3 万，能申请助学金吗」
- 静态版发布：`pnpm --filter server exec tsx scripts/export-static-data.mjs` → `pnpm --filter web run build:pages` → `node tools/deploy-pages.mjs`

## 环境说明

- 模型缓存：`data/rag/models/`（`Xenova/bge-small-zh-v1.5` q8，约 24.5MB）随仓库提交；RAG 索引 `data/rag/index.json`（约 2.1MB）同步入库；重建索引：`pnpm --filter server exec tsx scripts/build-rag-index.ts`
- OCR 语言包：`data/vision/tessdata/chi_sim.traineddata`（约 2.5MB）随仓库提交；克隆后语义检索与 OCR 均可离线运行
- RAG 语义检索失败时 `search_policies` 自动降级为纯关键词检索，判定引擎不受影响
- `.env` 需要 `DEEPSEEK_API_KEY`（服务端从仓库根目录兜底加载，`config.ts` 已修）；不配 Key 仍可完整使用判定、政策库、雷达、日历与申请进度
- 静态版（GitHub Pages）无后端：`/advisor` 为 2026-12-24 服务端真实运行回放，`/import` 附 OCR 真实识别示例

## 归档材料

- 技术文档：`docs/能申吗-技术文档-v2.0.pdf`（A4 / 30 页，≤30 页要求）；源文件 `docs/tech-report/`
- AI 协同记录：`docs/ai-log/`（建库期 32 份抽取留痕 + M8 改造记录 + M9 收口记录 + M10 视觉升级记录）
- 视频脚本：`docs/video-script.md`（约 6:00 精简版，满足 5–8 分钟要求，供后续录制）
- 在线演示：<https://someone227.github.io/shuanghuiwangzhongwang/>

## 收尾状态

| 事项 | 状态 |
| --- | --- |
| 技术文档回填最终提交与分支、PDF 重建校验 | ✅ 功能基线 `0109a01`（main 分支），PDF 30 页 |
| 进度文档与 README 一致性 | ✅ 111 测试 / 29 端点 / 13 测试文件；模型/语言包随仓库提交，离线可跑 |
| GitHub Pages 静态版 v2 发布与线上验证 | ✅ `gh-pages` 部署 `c50c93d`，三页面 DOM 验证通过 |
| D16 全站视觉升级 | ✅ 靛青朱砂泥金宣纸纸面美学，11 个视图与 6 个组件统一、登录双栏、4 张截图重拍，20 组无头审计 0 问题（`0109a01`） |
| D12 演示视频（5–8 分钟 1080p 普通话） | ✅ 用户已录制并上传 B 站：<https://www.bilibili.com/video/BV1RES3zYERv/>（README 与作品介绍文档已填链接） |
| D14 官网个人中心提交 | ⏳ 待用户本人操作，官方截止 2026-12-27 15:00 |

## 关键风险

- 多模态语音输入未在自动化环境验证（需麦克风权限）
- RAG 阈值 0.5 是按当前 418 块语料实测定的，换语料要重测分布
- 官网个人中心提交由用户本人在截止前完成（2026-12-27 15:00）
