import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inferNextDeadline } from './applications.js';
import type { Policy } from './types.js';

/** 只关心时间节点的政策片段 */
function policyWith(deadlines: { label: string; date?: string }[]): Policy {
  return { deadlines } as unknown as Policy;
}

const NOW = new Date('2026-06-15T10:00:00');

describe('申请进度：从政策时间节点推断默认截止日', () => {
  it('年度节点今年还没到，就取今年的日期', () => {
    const policy = policyWith([{ label: '学生向学校提出申请', date: '每年 9 月 30 日前' }]);
    assert.equal(inferNextDeadline(policy, NOW), '2026-09-30');
  });

  it('年度节点今年已经过了，就顺延到明年', () => {
    const policy = policyWith([{ label: '每年 3 月 31 日前报送' }]);
    assert.equal(inferNextDeadline(policy, NOW), '2027-03-31');
  });

  it('只写到月底的节点按当月最后一天算', () => {
    const policy = policyWith([{ label: '每年 6 月底前完成公示' }]);
    assert.equal(inferNextDeadline(policy, NOW), '2026-06-30');
  });

  it('写死年份且已经过期的日期不作为默认截止日', () => {
    const policy = policyWith([{ label: '集中受理', date: '2025-08-31' }]);
    assert.equal(inferNextDeadline(policy, NOW), null);
  });

  it('相对时限（工作日内）推断不出具体日期', () => {
    const policy = policyWith([{ label: '受理之日起 30 个工作日内办结' }]);
    assert.equal(inferNextDeadline(policy, NOW), null);
  });

  it('多个节点时取最近的那个未来日期', () => {
    const policy = policyWith([
      { label: '申请', date: '每年 9 月 30 日前' },
      { label: '校内初审', date: '每年 7 月 1 日前' },
    ]);
    assert.equal(inferNextDeadline(policy, NOW), '2026-07-01');
  });
});
