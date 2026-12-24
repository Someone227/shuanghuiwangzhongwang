/**
 * Agent 工具层单测：不碰大模型，只验证「工具能不能正确驱动确定性引擎」。
 *
 * 覆盖的失败模式：
 * - 工具清单缺项（评分表要求五个能力）
 * - 检索没有命中却假装命中
 * - 没有任何个人情况就下判定（应拒绝）
 * - 政策 id 不存在时抛异常（应返回错误摘要）
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { runTool, TOOL_NAMES, TOOL_SCHEMAS } from './tools.js';
import type { ToolCallRecord } from './types.js';

function call(name: string, args: Record<string, unknown> = {}): ToolCallRecord {
  return { id: 'call_test', name, args };
}

test('工具清单：五个工具齐全且带描述', () => {
  assert.equal(TOOL_SCHEMAS.length, 5);
  for (const schema of TOOL_SCHEMAS) {
    assert.equal(schema.type, 'function');
    assert.ok(schema.function.name.length > 0);
    assert.ok(schema.function.description.length > 20, `${schema.function.name} 缺少描述`);
  }
  assert.deepEqual([...TOOL_NAMES].sort(), [
    'get_calendar',
    'get_policy_detail',
    'match_policy',
    'radar_match',
    'search_policies',
  ]);
});

test('search_policies：检索「助学金」能命中', async () => {
  const { record } = await runTool(call('search_policies', { query: '助学金', limit: 3 }), { profile: {} });
  assert.equal(record.ok, true);
  const data = record.data as { hits: Array<{ id: string }> };
  assert.ok(data.hits.length > 0, '应至少命中一份政策');
  assert.match(record.summary, /命中/);
});

test('search_policies：无命中时给出换词建议而不是空结果', async () => {
  const { record } = await runTool(call('search_policies', { query: '量子引力补贴' }), { profile: {} });
  assert.equal(record.ok, true);
  assert.match(record.summary, /没有命中/);
});

test('search_policies：结果带检索来源、出处与分数', async () => {
  const { record } = await runTool(call('search_policies', { query: '国家助学金', limit: 5 }), { profile: {} });
  assert.equal(record.ok, true);
  const data = record.data as {
    hits: Array<{ id: string; score: number; snippet: string; ref: string; sources: string[]; keywordScore?: number }>;
  };
  assert.ok(data.hits.length > 0);
  for (const hit of data.hits) {
    assert.ok(Array.isArray(hit.sources) && hit.sources.length > 0, '每条命中必须标注检索来源');
    assert.ok(hit.sources.includes('keyword'), '关键词命中的政策应标记 keyword');
    assert.ok(hit.score > 0);
    assert.ok(hit.keywordScore && hit.keywordScore > 0);
    assert.ok(hit.ref.length > 0, '命中片段必须带章节出处');
    assert.ok(hit.snippet.length > 0, '命中片段不能为空');
  }
  assert.match(record.summary, /来源：关键词/);
});

test('search_policies：同一政策两路命中时合并来源且不重复返回', async () => {
  const { record } = await runTool(call('search_policies', { query: '助学金', limit: 10 }), { profile: {} });
  assert.equal(record.ok, true);
  const data = record.data as { hits: Array<{ id: string; sources: string[] }> };
  const ids = data.hits.map((hit) => hit.id);
  assert.equal(new Set(ids).size, ids.length, '同一份政策只出现一次');
  for (const hit of data.hits) {
    assert.equal(new Set(hit.sources).size, hit.sources.length, '来源列表不应重复');
  }
});

test('get_policy_detail：返回条件组与原文引用', async () => {
  const { record } = await runTool(call('get_policy_detail', { policyId: 'national-education-grant' }), { profile: {} });
  assert.equal(record.ok, true);
  const data = record.data as { groups: Array<{ conditions: Array<{ quote: string }> }> };
  assert.ok(data.groups.length > 0);
  assert.ok(data.groups[0].conditions.length > 0);
  assert.ok(data.groups[0].conditions[0].quote.length > 0, '条件必须带原文引用');
});

test('get_policy_detail：摘要包含字段 key、类型与选项，供 match_policy 使用', async () => {
  const { record } = await runTool(call('get_policy_detail', { policyId: 'national-education-grant' }), { profile: {} });
  assert.equal(record.ok, true);
  assert.match(record.summary, /可填字段/);
  assert.match(record.summary, /student\.status/);
  assert.match(record.summary, /已认定为家庭经济困难/);
  assert.match(record.summary, /布尔值 true\/false/);
});

test('match_policy：产出确定性判定与缺失字段', async () => {
  const outcome = await runTool(
    call('match_policy', { policyId: 'national-education-grant', profile: { 'student.status': '全日制普通本科' } }),
    { profile: {} },
  );
  assert.equal(outcome.record.ok, true);
  assert.ok(outcome.verdict, '必须返回 VerdictPayload');
  assert.equal(outcome.verdict.policyId, 'national-education-grant');
  assert.ok(outcome.verdict.headline.length > 0);
  assert.ok(Array.isArray(outcome.verdict.missingFields));
});

test('match_policy：select 字段收到 boolean 时忽略，不误判为不符合', async () => {
  const outcome = await runTool(
    call('match_policy', {
      policyId: 'national-education-grant',
      profile: { 'student.status': '全日制普通本科', 'family.economicDifficulty': true },
    }),
    { profile: {} },
  );
  assert.equal(outcome.record.ok, true);
  assert.ok(outcome.verdict);
  assert.equal(outcome.verdict.summary.pass, 1);
  assert.equal(outcome.verdict.summary.fail, 0, '非法 boolean 不能被当成真值判为不符合');
  const condition = outcome.verdict.result.conditions.find((c) => c.label === '家庭经济困难学生');
  assert.equal(condition?.verdict, 'unknown');
  assert.match(outcome.record.summary, /字段提示/);
});

test('match_policy：只有无效字段时拒绝判定并提示回查字段清单', async () => {
  const outcome = await runTool(
    call('match_policy', { policyId: 'national-education-grant', profile: { 'education.level': '本科' } }),
    { profile: {} },
  );
  assert.equal(outcome.record.ok, false);
  assert.match(outcome.record.error ?? '', /没有识别到该政策可用的字段/);
  assert.equal(outcome.verdict, undefined);
});

test('match_policy：没有任何个人情况时拒绝判定', async () => {
  const outcome = await runTool(call('match_policy', { policyId: 'national-education-grant' }), { profile: {} });
  assert.equal(outcome.record.ok, false);
  assert.match(outcome.record.error ?? '', /还没有任何个人情况/);
  assert.equal(outcome.verdict, undefined);
});

test('不存在的政策返回错误而不是抛异常', async () => {
  const { record } = await runTool(call('get_policy_detail', { policyId: 'no-such-policy' }), { profile: {} });
  assert.equal(record.ok, false);
  assert.match(record.error ?? '', /不存在/);
});

test('radar_match：空画像也能返回分层摘要', async () => {
  const { record } = await runTool(call('radar_match', {}), { profile: {} });
  assert.equal(record.ok, true);
  assert.match(record.summary, /扫描/);
});

test('get_calendar：返回时间节点统计', async () => {
  const { record } = await runTool(call('get_calendar', {}), { profile: {} });
  assert.equal(record.ok, true);
  assert.match(record.summary, /时间节点/);
});
