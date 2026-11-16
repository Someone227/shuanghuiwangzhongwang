import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** server/src/userdata -> 仓库根目录 */
const REPO_ROOT = path.resolve(HERE, '..', '..', '..');

export type VerdictValue = 'pass' | 'fail' | 'unknown' | 'warn';

export interface JudgementSummary {
  pass: number;
  fail: number;
  unknown: number;
  warn: number;
  requiredTotal: number;
}

export interface JudgementRecord {
  id: string;
  policyId: string;
  policyTitle: string;
  overall: VerdictValue;
  summary: JudgementSummary;
  at: string;
}

export interface DraftEntry {
  profile: Record<string, unknown>;
  updatedAt: string;
}

/**
 * 填报进度：只记录「填了几项」，不记录填了什么。
 *
 * 判定页的填写内容按设计不落库（离开页面即清空），但用户换台设备后
 * 需要知道「上次还有哪几份没填完」，所以这里存极少量的元数据：
 * 政策、已填项数、总项数、更新时间。任何一个字段值都不会被保存。
 */
export interface ProgressEntry {
  policyId: string;
  policyTitle: string;
  filled: number;
  total: number;
  updatedAt: string;
}

/** 申请单阶段：材料准备 → 已提交 → 审核中 → 出结果（通过 / 未通过） */
export type ApplicationStage = 'preparing' | 'submitted' | 'reviewing' | 'approved' | 'rejected';

export const APPLICATION_STAGES: ApplicationStage[] = ['preparing', 'submitted', 'reviewing', 'approved', 'rejected'];

/** 一份申请要交的材料，done 表示「已备齐」 */
export interface ApplicationMaterial {
  name: string;
  required: boolean;
  done: boolean;
  note?: string;
}

/** 一条时间节点（来自政策原文），用户可以自己勾掉 */
export interface ApplicationStep {
  label: string;
  date?: string;
  note?: string;
  done: boolean;
}

/** 申请单上的一条操作记录，用来还原「什么时候推进到哪一步」 */
export interface ApplicationEvent {
  at: string;
  label: string;
}

/**
 * 一份「我在申的政策」。
 *
 * 只记录流程状态（阶段、材料勾选、待办节点、备注、截止日期），
 * 不记录判定时填写的个人情况 —— 与判定页「填写内容不落库」的设计一致。
 */
export interface Application {
  id: string;
  policyId: string;
  policyTitle: string;
  stage: ApplicationStage;
  materials: ApplicationMaterial[];
  steps: ApplicationStep[];
  note: string;
  /** 自己填的截止日期 YYYY-MM-DD；从政策节点推断出来的只作参考，用户可以改 */
  deadline: string | null;
  createdAt: string;
  updatedAt: string;
  history: ApplicationEvent[];
}

interface UserDataFile {
  version: 1;
  /** userId -> policyId -> 草稿 */
  drafts: Record<string, Record<string, DraftEntry>>;
  /** userId -> 最近的判定记录（新的在前） */
  records: Record<string, JudgementRecord[]>;
  /** userId -> policyId -> 填报进度（只有数量，没有内容） */
  progress: Record<string, Record<string, ProgressEntry>>;
  /** userId -> 申请进度单（材料勾选、阶段、备注，不含判定时填写的个人情况） */
  applications: Record<string, Application[]>;
}

/** 每个账号最多保留的判定记录条数 */
export const MAX_RECORDS = 20;

function userDataFile(): string {
  return process.env.USERDATA_FILE ?? path.join(REPO_ROOT, 'data', 'user-data.json');
}

const EMPTY_DATA = (): UserDataFile => ({ version: 1, drafts: {}, records: {}, progress: {}, applications: {} });

function readData(): UserDataFile {
  const file = userDataFile();
  if (!existsSync(file)) return EMPTY_DATA();
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<UserDataFile>;
    return {
      version: 1,
      drafts: parsed.drafts ?? {},
      records: parsed.records ?? {},
      progress: parsed.progress ?? {},
      applications: parsed.applications ?? {},
    };
  } catch {
    return EMPTY_DATA();
  }
}

function writeData(data: UserDataFile): void {
  const file = userDataFile();
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  renameSync(tmp, file);
}

export function getDraft(userId: string, policyId: string): DraftEntry | null {
  return readData().drafts[userId]?.[policyId] ?? null;
}

export function saveDraft(userId: string, policyId: string, profile: Record<string, unknown>): DraftEntry {
  const data = readData();
  const entry: DraftEntry = { profile, updatedAt: new Date().toISOString() };
  data.drafts[userId] = { ...(data.drafts[userId] ?? {}), [policyId]: entry };
  writeData(data);
  return entry;
}

/** 清掉某个账号在某份政策下的草稿：离开判定页时调用，不在服务端留填报内容 */
export function clearDraft(userId: string, policyId: string): boolean {
  const data = readData();
  const bucket = data.drafts[userId];
  if (!bucket || !(policyId in bucket)) return false;
  delete bucket[policyId];
  if (Object.keys(bucket).length === 0) delete data.drafts[userId];
  writeData(data);
  return true;
}

export function listRecords(userId: string): JudgementRecord[] {
  return readData().records[userId] ?? [];
}

export interface AddRecordInput {
  policyId: string;
  policyTitle: string;
  overall: VerdictValue;
  summary: JudgementSummary;
}

export function addRecord(userId: string, input: AddRecordInput): JudgementRecord {
  const data = readData();
  const record: JudgementRecord = {
    id: randomUUID(),
    policyId: input.policyId,
    policyTitle: input.policyTitle,
    overall: input.overall,
    summary: input.summary,
    at: new Date().toISOString(),
  };
  const list = [record, ...(data.records[userId] ?? [])].slice(0, MAX_RECORDS);
  data.records[userId] = list;
  writeData(data);
  return record;
}

/** 某账号下所有「填到一半」的进度，按更新时间倒序 */
export function listProgress(userId: string): ProgressEntry[] {
  const bucket = readData().progress[userId] ?? {};
  return Object.values(bucket).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** 上报一份政策的填报进度：只有数量，没有内容 */
export function saveProgress(
  userId: string,
  policyId: string,
  input: { policyTitle: string; filled: number; total: number },
): ProgressEntry {
  const data = readData();
  const entry: ProgressEntry = {
    policyId,
    policyTitle: input.policyTitle,
    filled: input.filled,
    total: input.total,
    updatedAt: new Date().toISOString(),
  };
  data.progress[userId] = { ...(data.progress[userId] ?? {}), [policyId]: entry };
  writeData(data);
  return entry;
}

/** 清掉某份政策的填报进度：判定完成后调用 */
export function clearProgress(userId: string, policyId: string): boolean {
  const data = readData();
  const bucket = data.progress[userId];
  if (!bucket || !(policyId in bucket)) return false;
  delete bucket[policyId];
  if (Object.keys(bucket).length === 0) delete data.progress[userId];
  writeData(data);
  return true;
}

/** 清空全部填报进度（「清空我的数据」用） */
export function clearAllProgress(userId: string): void {
  const data = readData();
  if (!data.progress[userId]) return;
  delete data.progress[userId];
  writeData(data);
}

export function clearRecords(userId: string): void {
  const data = readData();
  data.records[userId] = [];
  writeData(data);
}

// ===== 申请进度追踪 =====
//
// 判定回答的是「我够不够格」，申请单回答的是「我办到哪一步了」。
// 一份申请从政策库带入材料清单与时间节点，之后只由用户勾选与推进，
// 服务端不推断、不联网、不调用大模型。

/** 每个账号最多保留的申请单数量（超出后丢弃最旧的） */
export const MAX_APPLICATIONS = 30;

/** 单份申请最多保留的操作记录条数 */
export const MAX_APPLICATION_HISTORY = 50;

/** 阶段的展示文案：写进操作记录，前端也复用同一套措辞 */
export const APPLICATION_STAGE_LABEL: Record<ApplicationStage, string> = {
  preparing: '准备材料',
  submitted: '已提交',
  reviewing: '审核中',
  approved: '已通过',
  rejected: '未通过',
};

/**
 * 新建申请单的入参：材料与节点只需要「是什么」，勾选状态一律从 false 开始。
 * 分成独立类型而不是复用 ApplicationMaterial，是为了让「创建时不能自带勾选」在类型上就成立。
 */
export interface CreateApplicationInput {
  policyId: string;
  policyTitle: string;
  materials: { name: string; required: boolean; note?: string }[];
  steps: { label: string; date?: string; note?: string }[];
  deadline?: string | null;
}

export interface UpdateApplicationInput {
  stage?: ApplicationStage;
  materials?: ApplicationMaterial[];
  steps?: ApplicationStep[];
  note?: string;
  deadline?: string | null;
}

function nowIso(): string {
  return new Date().toISOString();
}

/** 追加一条操作记录，超过上限时保留最近的那些 */
function appendEvent(history: ApplicationEvent[], label: string): ApplicationEvent[] {
  return [...history, { at: nowIso(), label }].slice(-MAX_APPLICATION_HISTORY);
}

/** 某账号的全部申请单，按最近更新倒序 */
export function listApplications(userId: string): Application[] {
  return [...(readData().applications[userId] ?? [])].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** 从一份政策新建申请单：材料与时间节点由调用方（路由层）从政策库取好传入 */
export function createApplication(userId: string, input: CreateApplicationInput): Application {
  const data = readData();
  const at = nowIso();
  const application: Application = {
    id: randomUUID(),
    policyId: input.policyId,
    policyTitle: input.policyTitle,
    stage: 'preparing',
    materials: input.materials.map((item) => ({
      name: item.name,
      required: item.required,
      done: false,
      ...(item.note ? { note: item.note } : {}),
    })),
    steps: input.steps.map((item) => ({
      label: item.label,
      done: false,
      ...(item.date ? { date: item.date } : {}),
      ...(item.note ? { note: item.note } : {}),
    })),
    note: '',
    deadline: input.deadline ?? null,
    createdAt: at,
    updatedAt: at,
    history: [{ at, label: `从政策库加入「${input.policyTitle}」` }],
  };
  data.applications[userId] = [application, ...(data.applications[userId] ?? [])].slice(0, MAX_APPLICATIONS);
  writeData(data);
  return application;
}

/**
 * 更新一份申请单。只覆盖调用方传了的字段，没传的保持原样。
 * 阶段变化会写进操作记录，材料勾选这类高频操作不写，避免历史被刷屏。
 */
export function updateApplication(userId: string, id: string, patch: UpdateApplicationInput): Application | null {
  const data = readData();
  const list = data.applications[userId];
  if (!list) return null;
  const index = list.findIndex((item) => item.id === id);
  if (index < 0) return null;

  const current = list[index] as Application;
  const next: Application = { ...current, updatedAt: nowIso() };

  if (patch.stage && patch.stage !== current.stage) {
    next.stage = patch.stage;
    next.history = appendEvent(
      current.history,
      `阶段推进：${APPLICATION_STAGE_LABEL[current.stage]} → ${APPLICATION_STAGE_LABEL[patch.stage]}`,
    );
  }
  if (patch.materials) next.materials = patch.materials;
  if (patch.steps) next.steps = patch.steps;
  if (patch.note !== undefined) next.note = patch.note;
  if (patch.deadline !== undefined) next.deadline = patch.deadline;

  list[index] = next;
  data.applications[userId] = list;
  writeData(data);
  return next;
}

/** 删除一份申请单；返回是否真的删掉了 */
export function deleteApplication(userId: string, id: string): boolean {
  const data = readData();
  const list = data.applications[userId];
  if (!list) return false;
  const next = list.filter((item) => item.id !== id);
  if (next.length === list.length) return false;
  if (next.length === 0) delete data.applications[userId];
  else data.applications[userId] = next;
  writeData(data);
  return true;
}

/** 清空某账号的全部申请单（「清空我的数据」用） */
export function clearApplications(userId: string): void {
  const data = readData();
  if (!data.applications[userId]) return;
  delete data.applications[userId];
  writeData(data);
}

