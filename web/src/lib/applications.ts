/**
 * 申请进度追踪：判定之后的「办到哪一步」。
 *
 * 两种存储：
 * - 登录 + 服务端模式：数据存在服务端（data/user-data.json），换设备登录能接上；
 * - 未登录 / 静态演示版（GitHub Pages）：只存在当前浏览器，不上传。
 *
 * 与判定页一样，这里不保存任何判定时填写的个人情况，
 * 只记录材料勾选、阶段、时间节点、备注与截止日期。
 */
import { inferNextDeadline } from '@domain/applications';

import type { Policy } from './api';
import { isStaticMode } from './api';
import { isLoggedIn } from './auth';
import { request, sendJson } from './http';

export type ApplicationStage = 'preparing' | 'submitted' | 'reviewing' | 'approved' | 'rejected';

/** 阶段顺序：列表左侧的进度条与「下一步」按钮都按这个顺序走 */
export const APPLICATION_STAGES: ApplicationStage[] = ['preparing', 'submitted', 'reviewing', 'approved', 'rejected'];

export const STAGE_LABEL: Record<ApplicationStage, string> = {
  preparing: '准备材料',
  submitted: '已提交',
  reviewing: '审核中',
  approved: '已通过',
  rejected: '未通过',
};

/** 阶段徽标的语义类名（深浅两套主题共用） */
export const STAGE_TONE: Record<ApplicationStage, string> = {
  preparing: 'border-line-2 bg-surface-2 text-ink-2',
  submitted: 'border-brand-200 bg-brand-50 text-brand-700',
  reviewing: 'border-amber-200 bg-amber-50 text-amber-700',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
};

/** 流程走到头（出结果）之后，进度条不再按「下一步」推进 */
export function isSettled(stage: ApplicationStage): boolean {
  return stage === 'approved' || stage === 'rejected';
}

export interface ApplicationMaterial {
  name: string;
  required: boolean;
  done: boolean;
  note?: string;
}

export interface ApplicationStep {
  label: string;
  date?: string;
  note?: string;
  done: boolean;
}

export interface ApplicationEvent {
  at: string;
  label: string;
}

export interface Application {
  id: string;
  policyId: string;
  policyTitle: string;
  stage: ApplicationStage;
  materials: ApplicationMaterial[];
  steps: ApplicationStep[];
  note: string;
  deadline: string | null;
  createdAt: string;
  updatedAt: string;
  history: ApplicationEvent[];
}

export interface ApplicationPatch {
  stage?: ApplicationStage;
  materials?: ApplicationMaterial[];
  steps?: ApplicationStep[];
  note?: string;
  deadline?: string | null;
}

/** 浏览器本地兜底存储的键；换 key 相当于丢弃旧数据，升级时注意兼容 */
const LOCAL_KEY = 'nengshenma:applications:v1';

function readLocal(): Application[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as Application[]).filter((item) => item && typeof item.id === 'string');
  } catch {
    return [];
  }
}

function writeLocal(list: Application[]): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch {
    /* 隐私模式或存储满了：功能仍可用，只是关掉页面后不保留 */
  }
}

/** 本地新建时用的 id：浏览器与 Node 都有 randomUUID，老环境退化成时间戳 */
function localId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return 'app-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
}

/**
 * 本地新建申请单：与后端同一条规则，从政策原文带出材料与时间节点，
 * 截止日按政策节点推断（推断不出就是空，用户自己填）。
 */
function createLocal(policy: Policy): Application {
  const at = new Date().toISOString();
  const application: Application = {
    id: localId(),
    policyId: policy.id,
    policyTitle: policy.title,
    stage: 'preparing',
    materials: policy.materials.map((item) => ({
      name: item.name,
      required: item.required,
      done: false,
      ...(item.note ? { note: item.note } : {}),
    })),
    steps: policy.deadlines.map((item) => ({
      label: item.label,
      done: false,
      ...(item.date ? { date: item.date } : {}),
      ...(item.note ? { note: item.note } : {}),
    })),
    note: '',
    deadline: inferNextDeadline(policy as unknown as Parameters<typeof inferNextDeadline>[0]),
    createdAt: at,
    updatedAt: at,
    history: [{ at, label: '加入我的申请进度（存在本机浏览器）' }],
  };
  writeLocal([application, ...readLocal()].slice(0, 30));
  return application;
}

/** 走服务端还是本地：静态演示版没有后端；未登录时也没有账号可用 */
function useServer(): boolean {
  return !isStaticMode && isLoggedIn.value;
}

/** 该账号（或本机浏览器）的全部申请单，最近更新在前 */
export async function fetchApplications(): Promise<Application[]> {
  if (!useServer()) return readLocal().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return request<Application[]>('/api/me/applications');
}

/**
 * 从一份政策新建申请单。
 * 服务端模式只传政策编号，材料与节点由服务端按政策库补齐；
 * 本地模式用当前页面的政策数据就地生成。
 */
export async function createApplication(policy: Policy): Promise<Application> {
  if (!useServer()) return createLocal(policy);
  return sendJson<Application>('/api/me/applications', { policyId: policy.id });
}

/** 更新一张申请单：只传要改的字段 */
export async function updateApplication(id: string, patch: ApplicationPatch): Promise<Application> {
  if (!useServer()) {
    const list = readLocal();
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) throw new Error('申请单不存在');
    const current = list[index] as Application;
    const next: Application = { ...current, updatedAt: new Date().toISOString() };
    if (patch.stage && patch.stage !== current.stage) {
      next.stage = patch.stage;
      next.history = [
        ...current.history,
        { at: next.updatedAt, label: '阶段推进：' + STAGE_LABEL[current.stage] + ' → ' + STAGE_LABEL[patch.stage] },
      ].slice(-50);
    }
    if (patch.materials) next.materials = patch.materials;
    if (patch.steps) next.steps = patch.steps;
    if (patch.note !== undefined) next.note = patch.note;
    if (patch.deadline !== undefined) next.deadline = patch.deadline;
    list[index] = next;
    writeLocal(list);
    return next;
  }
  return request<Application>('/api/me/applications/' + encodeURIComponent(id), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
}

/** 删除一张申请单 */
export async function deleteApplication(id: string): Promise<void> {
  if (!useServer()) {
    writeLocal(readLocal().filter((item) => item.id !== id));
    return;
  }
  await request<{ deleted: boolean }>('/api/me/applications/' + encodeURIComponent(id), { method: 'DELETE' });
}

/** 清空全部申请单（本地版与「清空我的数据」共用） */
export async function clearApplications(): Promise<void> {
  if (!useServer()) {
    writeLocal([]);
    return;
  }
  await request<{ cleared: boolean }>('/api/me/applications', { method: 'DELETE' });
}
