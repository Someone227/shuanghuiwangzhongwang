import { Router } from 'express';

import { currentUser, requireAuth } from '../auth/middleware.js';
import {
  addRecord,
  clearAllProgress,
  clearApplications,
  clearDraft,
  clearProgress,
  clearRecords,
  getDraft,
  listProgress,
  listRecords,
  saveDraft,
  saveProgress,
  type JudgementSummary,
  type VerdictValue,
} from '../userdata/store.js';

export const meRouter = Router();

const POLICY_ID_PATTERN = /^[a-z0-9-]+$/;
const VERDICTS: VerdictValue[] = ['pass', 'fail', 'unknown', 'warn'];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidPolicyId(value: string): boolean {
  return POLICY_ID_PATTERN.test(value);
}

/** 读取某份政策的草稿（保留接口；前端已不再读取，填写内容只在页面内存中） */
meRouter.get('/me/drafts/:policyId', requireAuth, (req, res) => {
  const policyId = req.params.policyId ?? '';
  if (!isValidPolicyId(policyId)) {
    res.status(400).json({ ok: false, error: '政策编号不合法' });
    return;
  }
  res.json({ ok: true, data: getDraft(currentUser(res).id, policyId) });
});

/** 保存草稿（保留接口；当前前端不落库，个人情况不离开页面） */
meRouter.put('/me/drafts/:policyId', requireAuth, (req, res) => {
  const policyId = req.params.policyId ?? '';
  if (!isValidPolicyId(policyId)) {
    res.status(400).json({ ok: false, error: '政策编号不合法' });
    return;
  }
  const profile = (req.body as { profile?: unknown } | undefined)?.profile;
  if (!isPlainObject(profile)) {
    res.status(400).json({ ok: false, error: 'profile 必须是对象' });
    return;
  }
  res.json({ ok: true, data: saveDraft(currentUser(res).id, policyId, profile) });
});

/** 清除某份政策的草稿（前端离开判定页时调用，个人情况不在服务端留存） */
meRouter.delete('/me/drafts/:policyId', requireAuth, (req, res) => {
  const policyId = req.params.policyId ?? '';
  if (!isValidPolicyId(policyId)) {
    res.status(400).json({ ok: false, error: '政策编号不合法' });
    return;
  }
  res.json({ ok: true, data: { cleared: clearDraft(currentUser(res).id, policyId) } });
});

/** 该账号最近的判定记录 */
meRouter.get('/me/records', requireAuth, (_req, res) => {
  res.json({ ok: true, data: listRecords(currentUser(res).id) });
});

/** 追加一条判定记录（判定成功后由前端调用） */
meRouter.post('/me/records', requireAuth, (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const policyId = typeof body.policyId === 'string' ? body.policyId : '';
  const policyTitle = typeof body.policyTitle === 'string' ? body.policyTitle : '';
  const overall = body.overall as VerdictValue;
  const summary = body.summary as JudgementSummary | undefined;

  if (!isValidPolicyId(policyId) || !policyTitle) {
    res.status(400).json({ ok: false, error: '缺少政策信息' });
    return;
  }
  if (!VERDICTS.includes(overall)) {
    res.status(400).json({ ok: false, error: '判定结论不合法' });
    return;
  }
  if (!summary || typeof summary !== 'object') {
    res.status(400).json({ ok: false, error: '缺少判定统计' });
    return;
  }
  const counts = [summary.pass, summary.fail, summary.unknown, summary.warn, summary.requiredTotal];
  if (counts.some((item) => typeof item !== 'number' || !Number.isFinite(item) || item < 0)) {
    res.status(400).json({ ok: false, error: '判定统计不合法' });
    return;
  }
  res.status(201).json({
    ok: true,
    data: addRecord(currentUser(res).id, {
      policyId,
      policyTitle,
      overall,
      summary: {
        pass: summary.pass,
        fail: summary.fail,
        unknown: summary.unknown,
        warn: summary.warn,
        requiredTotal: summary.requiredTotal,
      },
    }),
  });
});

/** 清空判定记录 */
meRouter.delete('/me/records', requireAuth, (_req, res) => {
  clearRecords(currentUser(res).id);
  res.json({ ok: true, data: { cleared: true } });
});

// ===== 填报进度：只有数量，没有内容 =====

/** 该账号所有「填到一半」的政策，按更新时间倒序 */
meRouter.get('/me/progress', requireAuth, (_req, res) => {
  res.json({ ok: true, data: listProgress(currentUser(res).id) });
});

/** 上报一份政策的填报进度（前端按填写变化节流上报，不包含任何字段值） */
meRouter.put('/me/progress/:policyId', requireAuth, (req, res) => {
  const policyId = req.params.policyId ?? '';
  if (!isValidPolicyId(policyId)) {
    res.status(400).json({ ok: false, error: '政策编号不合法' });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const policyTitle = typeof body.policyTitle === 'string' ? body.policyTitle.trim() : '';
  const filled = body.filled;
  const total = body.total;
  if (!policyTitle) {
    res.status(400).json({ ok: false, error: '缺少政策标题' });
    return;
  }
  if (
    typeof filled !== 'number' ||
    typeof total !== 'number' ||
    !Number.isInteger(filled) ||
    !Number.isInteger(total) ||
    filled < 0 ||
    total <= 0 ||
    filled > total
  ) {
    res.status(400).json({ ok: false, error: '进度数值不合法' });
    return;
  }
  res.json({
    ok: true,
    data: saveProgress(currentUser(res).id, policyId, {
      policyTitle: policyTitle.slice(0, 120),
      filled,
      total,
    }),
  });
});

/** 判定完成后清掉该政策的填报进度 */
meRouter.delete('/me/progress/:policyId', requireAuth, (req, res) => {
  const policyId = req.params.policyId ?? '';
  if (!isValidPolicyId(policyId)) {
    res.status(400).json({ ok: false, error: '政策编号不合法' });
    return;
  }
  res.json({ ok: true, data: { cleared: clearProgress(currentUser(res).id, policyId) } });
});

/** 清空账号下的全部个人数据（判定记录、填报进度、申请单），用于隐私自查 */
meRouter.delete('/me/data', requireAuth, (req, res) => {
  const userId = currentUser(res).id;
  clearRecords(userId);
  clearAllProgress(userId);
  clearApplications(userId);
  res.json({ ok: true, data: { cleared: true } });
});
