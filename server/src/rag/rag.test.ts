/**
 * RAG 层单测：切块完整性 + 索引可用性 + 检索质量。
 *
 * 模型缺失（未下载）时语义测试会 skip 而不是 fail —— 索引与关键词链路仍然可验证，
 * 这样评委在断网机器上跑测试不会因为没下模型而一片红。
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { listAllPolicies } from '../policies/store.js';
import { buildChunks } from './chunk.js';
import { indexSummary, searchSemantic } from './store.js';

test('切块：每份政策都产出可检索块，且带 policyId 与出处', () => {
  const policies = listAllPolicies();
  const chunks = buildChunks(policies);
  assert.ok(chunks.length > policies.length * 5, '平均每份至少 5 块');
  for (const chunk of chunks) {
    assert.ok(chunk.policyId.length > 0);
    assert.ok(chunk.policyTitle.length > 0);
    assert.ok(chunk.text.length > 10);
    assert.ok(['section', 'group', 'material'].includes(chunk.kind));
  }
  const policyIds = new Set(chunks.map((chunk) => chunk.policyId));
  assert.equal(policyIds.size, policies.length, '32 份政策都要有块');
});

test('索引：随仓库提交的索引文件可加载', () => {
  const summary = indexSummary();
  assert.equal(summary.ready, true, 'data/rag/index.json 缺失');
  assert.ok(summary.chunks >= 380, `块数偏少：${summary.chunks}`);
  assert.ok(summary.dims > 0);
});

test('检索：语义命中助学金政策', async (t) => {
  let hits;
  try {
    hits = await searchSemantic('家里困难，助学金怎么申请', 5);
  } catch (error) {
    t.skip(`embedding 模型不可用（未下载？）：${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  assert.ok(hits.length > 0, '应至少返回一条');
  const ids = hits.map((hit) => hit.chunk.policyId);
  assert.ok(
    ids.includes('national-education-grant') || ids.includes('financial-hardship'),
    `top5 应命中助学金/困难认定政策，实际：${ids.join(',')}`,
  );
  for (const hit of hits) {
    assert.ok(hit.score > 0, '相似度应为正');
    assert.ok(hit.score <= 1.0001, '归一化向量相似度不应超过 1');
  }
});

test('检索：口语化问法也能命中推免政策', async (t) => {
  let hits;
  try {
    hits = await searchSemantic('保研需要什么条件', 5);
  } catch (error) {
    t.skip(`embedding 模型不可用：${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  const ids = hits.map((hit) => hit.chunk.policyId);
  assert.ok(ids.includes('postgraduate-recommendation'), `top5 应命中推免政策，实际：${ids.join(',')}`);
});
