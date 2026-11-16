import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';

import {
  MAX_APPLICATION_HISTORY,
  MAX_APPLICATIONS,
  clearApplications,
  createApplication,
  deleteApplication,
  listApplications,
  updateApplication,
} from './store.js';

let dir = '';

before(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'nengshenma-applications-'));
  process.env.USERDATA_FILE = path.join(dir, 'user-data.json');
});

after(() => {
  rmSync(dir, { recursive: true, force: true });
  delete process.env.USERDATA_FILE;
});

beforeEach(() => {
  rmSync(path.join(dir, 'user-data.json'), { force: true });
});

const sampleInput = {
  policyId: 'national-scholarship',
  policyTitle: '本专科生国家奖学金评审办法',
  materials: [
    { name: '成绩单', required: true },
    { name: '获奖证书', required: false },
  ],
  steps: [{ label: '学生向学校提出申请', date: '每年 9 月 30 日前' }],
  deadline: '2026-09-30',
};

describe('申请进度追踪', () => {
  it('新建申请单默认停在「准备材料」，材料与节点未勾选', () => {
    const application = createApplication('user-a', sampleInput);
    assert.equal(application.stage, 'preparing');
    assert.equal(application.policyId, 'national-scholarship');
    assert.equal(application.materials.length, 2);
    assert.equal(application.materials[0]?.done, false);
    assert.equal(application.steps[0]?.done, false);
    assert.equal(application.deadline, '2026-09-30');
    assert.equal(application.history.length, 1);
    assert.match(application.history[0]?.label ?? '', /国家奖学金/);
    // 材料里的 note 是可选的，不传就不该出现空字段
    assert.deepEqual(Object.keys(application.materials[0] ?? {}).sort(), ['done', 'name', 'required']);
  });

  it('申请单按最近更新倒序，不同账号互不影响', () => {
    createApplication('user-a', { ...sampleInput, policyId: 'student-loan', policyTitle: '助学贷款' });
    createApplication('user-a', { ...sampleInput, policyId: 'national-scholarship', policyTitle: '国家奖学金' });
    const list = listApplications('user-a');
    assert.equal(list.length, 2);
    assert.equal(list[0]?.policyId, 'national-scholarship');
    assert.deepEqual(listApplications('user-b'), []);
  });

  it('推进阶段会写进操作记录', () => {
    const created = createApplication('user-a', sampleInput);
    const submitted = updateApplication('user-a', created.id, { stage: 'submitted' });
    assert.equal(submitted?.stage, 'submitted');
    assert.equal(submitted?.history.length, 2);
    assert.match(submitted?.history[1]?.label ?? '', /准备材料 → 已提交/);

    const approved = updateApplication('user-a', created.id, { stage: 'approved' });
    assert.equal(approved?.stage, 'approved');
    assert.equal(approved?.history.length, 3);

    // 阶段没变就不该重复记一条
    const again = updateApplication('user-a', created.id, { stage: 'approved' });
    assert.equal(again?.history.length, 3);
  });

  it('材料勾选、备注、截止日期都能单字段更新', () => {
    const created = createApplication('user-a', sampleInput);
    const materials = [
      { name: '成绩单', required: true, done: true },
      { name: '获奖证书', required: false, done: false },
    ];
    const updated = updateApplication('user-a', created.id, { materials, note: '学院通知 9 月 20 日前交纸质版' });
    assert.equal(updated?.materials[0]?.done, true);
    assert.equal(updated?.note, '学院通知 9 月 20 日前交纸质版');
    // 没传的字段保持原样
    assert.equal(updated?.deadline, '2026-09-30');
    assert.equal(updated?.stage, 'preparing');

    const cleared = updateApplication('user-a', created.id, { deadline: null });
    assert.equal(cleared?.deadline, null);
  });

  it('删除只影响指定的一张，清空会清掉整账号', () => {
    const first = createApplication('user-a', sampleInput);
    const second = createApplication('user-a', { ...sampleInput, policyId: 'student-loan', policyTitle: '助学贷款' });
    assert.equal(deleteApplication('user-a', first.id), true);
    assert.equal(deleteApplication('user-a', first.id), false);
    assert.deepEqual(listApplications('user-a').map((item) => item.id), [second.id]);
    clearApplications('user-a');
    assert.deepEqual(listApplications('user-a'), []);
  });

  it('申请单数量有上限，超出后丢最旧的', () => {
    for (let i = 0; i < MAX_APPLICATIONS + 3; i += 1) {
      createApplication('user-a', { ...sampleInput, policyTitle: '第 ' + i + ' 份' });
    }
    const list = listApplications('user-a');
    assert.equal(list.length, MAX_APPLICATIONS);
    assert.equal(list[0]?.policyTitle, '第 ' + (MAX_APPLICATIONS + 2) + ' 份');
  });

  it('操作记录有上限，不会无限增长', () => {
    const created = createApplication('user-a', sampleInput);
    const stages = ['submitted', 'reviewing', 'approved', 'rejected'] as const;
    let id = created.id;
    for (let i = 0; i < MAX_APPLICATION_HISTORY + 10; i += 1) {
      id = updateApplication('user-a', id, { stage: stages[i % stages.length] })?.id ?? id;
    }
    const [application] = listApplications('user-a');
    assert.ok(application);
    assert.equal(application.history.length, MAX_APPLICATION_HISTORY);
  });

  it('更新不存在的申请单返回 null', () => {
    assert.equal(updateApplication('user-a', 'not-exist', { stage: 'submitted' }), null);
    assert.equal(deleteApplication('user-a', 'not-exist'), false);
  });
});
