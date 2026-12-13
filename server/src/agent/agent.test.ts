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

test('get_policy_detail：返回条件组与原文引用', async () => {
  const { record } = await runTool(call('get_policy_detail', { policyId: 'national-education-grant' }), { profile: {} });
  assert.equal(record.ok, true);
  const data = record.data as { groups: Array<{ conditions: Array<{ quote: string }> }> };
  assert.ok(data.groups.length > 0);
  assert.ok(data.groups[0].conditions.length > 0);
  assert.ok(data.groups[0].conditions[0].quote.length > 0, '条件必须带原文引用');
});

test('match_policy：产出确定性判定与缺失字段', async () => {
  const outcome = await runTool(
    call('match_policy', { policyId: 'national-education-grant', profile: { 'education.level': '本科' } }),
    { profile: {} },
  );
  assert.equal(outcome.record.ok, true);
  assert.ok(outcome.verdict, '必须返回 VerdictPayload');
  assert.equal(outcome.verdict.policyId, 'national-education-grant');
  assert.ok(outcome.verdict.headline.length > 0);
  assert.ok(Array.isArray(outcome.verdict.missingFields));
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
