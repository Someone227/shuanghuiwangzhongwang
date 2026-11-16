/**
 * 申请进度追踪接口。
 *
 * 判定回答「我够不够格」，这里回答「我办到哪一步了」：
 * 从政策库新建一张申请单 → 勾材料 → 推进阶段 → 记截止日期与备注。
 *
 * 数据边界：只存流程状态（材料勾选、阶段、备注、截止日期），
 * 不存判定时填写的个人情况 —— 与判定页「填写内容不落库」的约定一致。
 * 全部是本地 JSON 读写，不联网、不调用大模型。
 */
import { Router } from 'express';

import { currentUser, requireAuth } from '../auth/middleware.js';
import { inferNextDeadline } from '../domain/applications.js';
import { getPolicy } from '../policies/store.js';
import {
  APPLICATION_STAGES,
  createApplication,
  deleteApplication,
  listApplications,
  updateApplication,
  type ApplicationMaterial,
  type ApplicationStage,
  type ApplicationStep,
} from '../userdata/store.js';

export const applicationsRouter = Router();

const POLICY_ID_PATTERN = /^[a-z0-9-]+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 一份申请最多列多少条材料 / 节点，防止请求体把存储撑爆 */
const MAX_MATERIALS = 40;
const MAX_STEPS = 40;
const MAX_NAME_LENGTH = 120;
const MAX_NOTE_LENGTH = 1000;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 只接受真实存在的日期（2026-02-31 这类会被 Date 归一化，所以回读校验） */
function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map((part) => Number(part));
  const date = new Date(year as number, (month as number) - 1, day as number);
  return (
    date.getFullYear() === year &&
    date.getMonth() === (month as number) - 1 &&
    date.getDate() === day
  );
}

function parseStage(value: unknown): ApplicationStage | null {
  return typeof value === 'string' && (APPLICATION_STAGES as string[]).includes(value)
    ? (value as ApplicationStage)
    : null;
}

/**
 * 校验材料勾选数组。
 * 前端传来的是完整数组（勾一项就整份回传），这里逐条清洗后再写库。
 */
function parseMaterials(value: unknown): ApplicationMaterial[] | null {
  if (!Array.isArray(value) || value.length > MAX_MATERIALS) return null;
  const result: ApplicationMaterial[] = [];
  for (const item of value) {
    if (!isPlainObject(item)) return null;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name || name.length > MAX_NAME_LENGTH) return null;
    if (typeof item.required !== 'boolean' || typeof item.done !== 'boolean') return null;
    const note = typeof item.note === 'string' ? item.note.trim() : '';
    result.push({ name, required: item.required, done: item.done, ...(note ? { note } : {}) });
  }
  return result;
}

function parseSteps(value: unknown): ApplicationStep[] | null {
  if (!Array.isArray(value) || value.length > MAX_STEPS) return null;
  const result: ApplicationStep[] = [];
  for (const item of value) {
    if (!isPlainObject(item)) return null;
    const label = typeof item.label === 'string' ? item.label.trim() : '';
    if (!label || label.length > MAX_NAME_LENGTH) return null;
    if (typeof item.done !== 'boolean') return null;
    const date = typeof item.date === 'string' ? item.date.trim().slice(0, 60) : '';
    const note = typeof item.note === 'string' ? item.note.trim().slice(0, 200) : '';
    result.push({ label, done: item.done, ...(date ? { date } : {}), ...(note ? { note } : {}) });
  }
  return result;
}

/** 该账号的全部申请单 */
applicationsRouter.get('/me/applications', requireAuth, (_req, res) => {
  res.json({ ok: true, data: listApplications(currentUser(res).id) });
});

/**
 * 从政策库新建一张申请单。
 * 材料清单与时间节点由服务端按政策原文补齐，前端只需要给政策编号，
 * 避免前端自行编造材料项、也保证与政策详情页展示的是同一份数据。
 */
applicationsRouter.post('/me/applications', requireAuth, (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const policyId = typeof body.policyId === 'string' ? body.policyId : '';
  if (!POLICY_ID_PATTERN.test(policyId)) {
    res.status(400).json({ ok: false, error: '政策编号不合法' });
    return;
  }
  const policy = getPolicy(policyId);
  if (!policy) {
    res.status(404).json({ ok: false, error: '政策不存在' });
    return;
  }
  const deadline = isValidIsoDate(body.deadline) ? body.deadline : inferNextDeadline(policy);
  res.status(201).json({
    ok: true,
    data: createApplication(currentUser(res).id, {
      policyId: policy.id,
      policyTitle: policy.title,
      materials: policy.materials.map((item) => ({
        name: item.name,
        required: item.required,
        note: item.note,
      })),
      steps: policy.deadlines.map((item) => ({
        label: item.label,
        date: item.date,
        note: item.note,
      })),
      deadline,
    }),
  });
});

/** 更新一张申请单：阶段、材料勾选、节点勾选、备注、截止日期 */
applicationsRouter.patch('/me/applications/:id', requireAuth, (req, res) => {
  const id = req.params.id ?? '';
  const body = (req.body ?? {}) as Record<string, unknown>;

  const patch: {
    stage?: ApplicationStage;
    materials?: ApplicationMaterial[];
    steps?: ApplicationStep[];
    note?: string;
    deadline?: string | null;
  } = {};

  if (body.stage !== undefined) {
    const stage = parseStage(body.stage);
    if (!stage) {
      res.status(400).json({ ok: false, error: '阶段不合法' });
      return;
    }
    patch.stage = stage;
  }
  if (body.materials !== undefined) {
    const materials = parseMaterials(body.materials);
    if (!materials) {
      res.status(400).json({ ok: false, error: '材料清单不合法' });
      return;
    }
    patch.materials = materials;
  }
  if (body.steps !== undefined) {
    const steps = parseSteps(body.steps);
    if (!steps) {
      res.status(400).json({ ok: false, error: '时间节点不合法' });
      return;
    }
    patch.steps = steps;
  }
  if (body.note !== undefined) {
    if (typeof body.note !== 'string' || body.note.length > MAX_NOTE_LENGTH) {
      res.status(400).json({ ok: false, error: '备注不合法' });
      return;
    }
    patch.note = body.note.trim();
  }
  if (body.deadline !== undefined) {
    if (body.deadline === null) patch.deadline = null;
    else if (isValidIsoDate(body.deadline)) patch.deadline = body.deadline;
    else {
      res.status(400).json({ ok: false, error: '截止日期不合法' });
      return;
    }
  }

  const updated = updateApplication(currentUser(res).id, id, patch);
  if (!updated) {
    res.status(404).json({ ok: false, error: '申请单不存在' });
    return;
  }
  res.json({ ok: true, data: updated });
});

/** 删除一张申请单 */
applicationsRouter.delete('/me/applications/:id', requireAuth, (req, res) => {
  const deleted = deleteApplication(currentUser(res).id, req.params.id ?? '');
  if (!deleted) {
    res.status(404).json({ ok: false, error: '申请单不存在' });
    return;
  }
  res.json({ ok: true, data: { deleted: true } });
});

/** 清空全部申请单 */
applicationsRouter.delete('/me/applications', requireAuth, (req, res) => {
  const userId = currentUser(res).id;
  for (const item of listApplications(userId)) deleteApplication(userId, item.id);
  res.json({ ok: true, data: { cleared: true } });
});