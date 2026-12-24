# AI 协同记录（可审计的过程证据）

本目录记录作品中「由 AI 参与生成」的全部环节，供评审核查 AI 使用的真实性与可复现性。

## 2026-12-14-M8-国赛AI升级.md —— 国赛运行期 AI 架构（Agent/RAG/OCR/MCP）的设计决策与验证证据

## 2026-12-24-M9-国赛收口与材料一致性.md —— 检索证据可视化与离线评测、字段映射修复、MCP 实测、文档口径统一（111 项测试）

## 2026-12-25-M10-全站视觉升级.md —— 靛青朱砂泥金宣纸视觉体系、全站 11 个视图与组件统一、首页判定意见书预览与双主题审计

## policies/ —— 政策库生成记录

资格判定始终由本地确定性引擎执行（判定环节零 token、可离线）；AI 用在两个环节：建库期把政策原文抽取成结构化条件树，运行期 AI 顾问只负责理解与追问。

- 生成脚本：`server/scripts/extract-policies.mjs`
- 输入：`data/policies/raw/*.txt`（政策原文，附 `_sources.json` 来源链接）
- 输出：`data/policies/*.json`（网站运行期读取的条件树）
- 本目录 `policies/<id>.json` 保存每次调用的完整请求体、原始响应体、token 用量与模型名

复现方式：

```bash
cd server
node scripts/extract-policies.mjs --dry-run   # 检查原文与 key
node scripts/extract-policies.mjs             # 重新生成全部政策库
```

需要注意：大模型输出存在不确定性，重新生成的结果与仓库中已提交的 JSON 可能不完全一致。仓库中以已提交的 JSON 为准，本目录的记录用于证明「这些数据确实由 AI 生成」以及使用了什么提示词。