<script setup lang="ts">
/**
 * 我的申请：判定之后的另一半闭环。
 *
 * 判定页回答「我够不够格」，这一页回答「我办到哪一步了」：
 * 从政策库新建一张申请单 → 材料逐项勾掉 → 时间节点盯着 → 阶段一步步推进。
 *
 * 数据边界：只存流程状态（材料勾选、阶段、节点、备注、截止日），
 * 不存判定时填写的任何个人情况。登录后存服务端（换设备能接上），
 * 未登录或在线演示版只存在当前浏览器。
 */
import { computed, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';

import AppIcon from '@/components/AppIcon.vue';
import { isStaticMode } from '@/lib/api';
import {
  STAGE_LABEL,
  STAGE_TONE,
  deleteApplication,
  fetchApplications,
  isSettled,
  updateApplication,
  type Application,
  type ApplicationStage,
} from '@/lib/applications';
import { isLoggedIn } from '@/lib/auth';

const applications = ref<Application[]>([]);
const loading = ref(true);
const error = ref('');
const expandedId = ref('');
const busyId = ref('');
const noteDrafts = ref<Record<string, string>>({});

/** 「全部 / 进行中 / 已出结果」筛选 */
const filter = ref<'all' | 'active' | 'settled'>('all');

const isLocalOnly = computed(() => isStaticMode || !isLoggedIn.value);

// ===== 统计 =====

function materialProgress(item: Application): { done: number; total: number } {
  return {
    done: item.materials.filter((material) => material.done).length,
    total: item.materials.length,
  };
}

function stepProgress(item: Application): { done: number; total: number } {
  return {
    done: item.steps.filter((step) => step.done).length,
    total: item.steps.length,
  };
}

/** 距截止还有几天：过了 0 点按新的一天算，负数是已经过期 */
function daysToDeadline(deadline: string | null): number | null {
  if (!deadline) return null;
  const [year, month, day] = deadline.split('-').map((part) => Number(part));
  if (!year || !month || !day) return null;
  const target = new Date(year, month - 1, day);
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target.getTime() - start.getTime()) / 86400000);
}

function deadlineTone(deadline: string | null): string {
  const days = daysToDeadline(deadline);
  if (days === null) return 'border-line bg-surface-2 text-muted';
  if (days < 0) return 'border-rose-200 bg-rose-50 text-rose-700';
  if (days <= 7) return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-line bg-surface-2 text-ink-2';
}

function deadlineText(deadline: string | null): string {
  const days = daysToDeadline(deadline);
  if (days === null) return '未设截止日';
  if (days < 0) return '已过期 ' + Math.abs(days) + ' 天';
  if (days === 0) return '今天截止';
  return '还有 ' + days + ' 天';
}

function formatDay(value: string): string {
  const [, month, day] = value.split('-');
  return Number(month) + ' 月 ' + Number(day) + ' 日';
}

function formatAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

const stats = computed(() => {
  const active = applications.value.filter((item) => !isSettled(item.stage));
  const settled = applications.value.filter((item) => isSettled(item.stage));
  const soon = active.filter((item) => {
    const days = daysToDeadline(item.deadline);
    return days !== null && days >= 0 && days <= 7;
  });
  const todo = active.reduce((sum, item) => {
    const materials = materialProgress(item);
    const steps = stepProgress(item);
    return sum + materials.total - materials.done + (steps.total - steps.done);
  }, 0);
  return [
    { label: '进行中', value: active.length, hint: '材料准备到审核中' },
    { label: '7 天内截止', value: soon.length, hint: soon.length > 0 ? '先处理这几个' : '暂时没有', tone: soon.length > 0 ? 'text-amber-600' : 'text-ink' },
    { label: '已出结果', value: settled.length, hint: '通过 / 未通过' },
    { label: '待办小项', value: todo, hint: '材料与节点合计' },
  ];
});

const filtered = computed(() => {
  if (filter.value === 'active') return applications.value.filter((item) => !isSettled(item.stage));
  if (filter.value === 'settled') return applications.value.filter((item) => isSettled(item.stage));
  return applications.value;
});

// ===== 阶段 =====

/** 进度条上的 4 个节点：准备材料 / 已提交 / 审核中 / 结果 */
const STAGE_INDEX: Record<ApplicationStage, number> = {
  preparing: 0,
  submitted: 1,
  reviewing: 2,
  approved: 3,
  rejected: 3,
};

const FLOW_STEPS = [
  { key: 'preparing', label: '准备材料' },
  { key: 'submitted', label: '已提交' },
  { key: 'reviewing', label: '审核中' },
  { key: 'result', label: '出结果' },
] as const;

function flowState(item: Application, index: number): 'done' | 'current' | 'todo' {
  const current = STAGE_INDEX[item.stage];
  if (index < current) return 'done';
  if (index > current) return 'todo';
  // 出结果这一步：通过是绿的、未通过是红的，交给徽标区分，这里只算「到达」
  return 'current';
}

/** 主操作：下一步做什么 */
function primaryAction(item: Application): { label: string; stage: ApplicationStage } | null {
  if (item.stage === 'preparing') return { label: '材料齐了，标记已提交', stage: 'submitted' };
  if (item.stage === 'submitted') return { label: '进入审核中', stage: 'reviewing' };
  if (item.stage === 'approved' || item.stage === 'rejected') return { label: '重新开始申请', stage: 'preparing' };
  return null;
}

/** 回退一步；准备材料阶段与出结果之后不提供回退 */
function previousStage(stage: ApplicationStage): ApplicationStage | null {
  if (stage === 'submitted') return 'preparing';
  if (stage === 'reviewing') return 'submitted';
  return null;
}

function settle(item: Application, stage: 'approved' | 'rejected'): void {
  void patch(item, { stage });
}

/** 推进到下一步（模板里不能写 TS 的非空断言，所以收成药丸函数） */
function advance(item: Application): void {
  const action = primaryAction(item);
  if (action) void patch(item, { stage: action.stage });
}

/** 退回上一步 */
function goBack(item: Application): void {
  const previous = previousStage(item.stage);
  if (previous) void patch(item, { stage: previous });
}

/** 筛选切换（模板里不能写 as） */
function setFilter(key: string): void {
  if (key === 'all' || key === 'active' || key === 'settled') filter.value = key;
}

async function patch(item: Application, change: Parameters<typeof updateApplication>[1]): Promise<void> {
  busyId.value = item.id;
  error.value = '';
  try {
    const updated = await updateApplication(item.id, change);
    const index = applications.value.findIndex((entry) => entry.id === item.id);
    if (index >= 0) applications.value[index] = updated;
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败';
    await load();
  } finally {
    busyId.value = '';
  }
}

// ===== 材料 / 节点勾选 =====

function toggleMaterial(item: Application, index: number): void {
  const materials = item.materials.map((material, i) =>
    i === index ? { ...material, done: !material.done } : material,
  );
  // 乐观更新：勾选是高频操作，先改界面再落库，失败时重新拉取
  item.materials = materials;
  void patch(item, { materials });
}

function toggleStep(item: Application, index: number): void {
  const steps = item.steps.map((step, i) => (i === index ? { ...step, done: !step.done } : step));
  item.steps = steps;
  void patch(item, { steps });
}

// ===== 截止日期与备注 =====

function onDeadlineChange(item: Application, event: Event): void {
  const value = (event.target as HTMLInputElement).value;
  const next = value ? value : null;
  if (next === item.deadline) return;
  item.deadline = next;
  void patch(item, { deadline: next });
}

function onNoteFocus(item: Application): void {
  noteDrafts.value[item.id] = item.note;
}

function onNoteInput(item: Application, event: Event): void {
  item.note = (event.target as HTMLTextAreaElement).value;
}

function onNoteBlur(item: Application): void {
  const draft = noteDrafts.value[item.id];
  if (draft === undefined || draft === item.note) return;
  delete noteDrafts.value[item.id];
  void patch(item, { note: item.note });
}

// ===== 删除与加载 =====

async function remove(item: Application): Promise<void> {
  if (!window.confirm('删除这张申请单？材料勾选与阶段记录都会清掉，且不可恢复。')) return;
  busyId.value = item.id;
  try {
    await deleteApplication(item.id);
    applications.value = applications.value.filter((entry) => entry.id !== item.id);
    if (expandedId.value === item.id) expandedId.value = '';
  } catch (err) {
    error.value = err instanceof Error ? err.message : '删除失败';
  } finally {
    busyId.value = '';
  }
}

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  try {
    const list = await fetchApplications();
    applications.value = list;
    const firstActive = list.find((item) => !isSettled(item.stage));
    expandedId.value = firstActive?.id ?? list[0]?.id ?? '';
  } catch (err) {
    error.value = err instanceof Error ? err.message : '加载失败';
  } finally {
    loading.value = false;
  }
}

function toggleExpand(item: Application): void {
  expandedId.value = expandedId.value === item.id ? '' : item.id;
}

onMounted(load);
</script>

<template>
  <div class="mx-auto max-w-6xl px-6 py-8">
    <RouterLink to="/policies" class="text-sm text-muted transition hover:text-brand-600">← 返回政策库</RouterLink>

    <header class="mt-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-ink">我的申请</h1>
        <p class="mt-1.5 max-w-2xl text-sm text-muted">
          判定出「能申」只是第一步。这里把政策原文里的材料清单和时间节点接过来，勾材料、盯截止、一步步推进到出结果。
        </p>
      </div>
      <span
        class="rounded-full border px-3 py-1 text-xs"
        :class="isLocalOnly ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'"
      >
        {{ isLocalOnly ? '仅保存在本机浏览器' : '已登录 · 随账号同步' }}
      </span>
    </header>

    <!-- 概览 -->
    <section class="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
      <div v-for="item in stats" :key="item.label" class="bg-surface px-5 py-4">
        <div class="font-mono text-2xl font-semibold tabular-nums" :class="item.tone ?? 'text-ink'">{{ item.value }}</div>
        <div class="mt-1 text-xs font-medium text-ink-2">{{ item.label }}</div>
        <div class="mt-0.5 truncate text-[11px] text-faint">{{ item.hint }}</div>
      </div>
    </section>

    <p v-if="error" class="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{{ error }}</p>

    <!-- 筛选 -->
    <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
      <div class="flex gap-1 rounded-xl border border-line bg-surface p-1">
        <button
          v-for="tab in [
            { key: 'all', label: '全部', count: applications.length },
            { key: 'active', label: '进行中', count: stats[0]?.value ?? 0 },
            { key: 'settled', label: '已出结果', count: stats[2]?.value ?? 0 },
          ]"
          :key="tab.key"
          type="button"
          class="rounded-lg px-3 py-1.5 text-sm transition"
          :class="filter === tab.key ? 'bg-brand-600 font-medium text-on-brand' : 'text-ink-2 hover:bg-surface-2'"
          @click="setFilter(tab.key)"
        >
          {{ tab.label }}
          <span class="ml-1 font-mono text-xs tabular-nums opacity-80">{{ tab.count }}</span>
        </button>
      </div>
      <RouterLink
        to="/policies"
        class="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-on-brand transition hover:bg-brand-700"
        >+ 从政策库加一份</RouterLink
      >
    </div>

    <!-- 加载中 -->
    <div v-if="loading" class="mt-6 space-y-3" role="status" aria-live="polite">
      <span class="sr-only">正在加载申请单…</span>
      <div class="h-28 animate-pulse rounded-2xl bg-surface-3" />
      <div class="h-28 animate-pulse rounded-2xl bg-surface-3" />
    </div>

    <!-- 空状态 -->
    <div v-else-if="applications.length === 0" class="mt-6 rounded-2xl border border-dashed border-line-2 bg-surface p-10 text-center">
      <span class="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <AppIcon name="clipboard" :size="22" />
      </span>
      <p class="mt-3 text-base font-medium text-ink-2">还没有在办的政策</p>
      <p class="mx-auto mt-2 max-w-md text-sm text-muted">
        选一份政策、填一下自己的情况做判定。判定结果页会多出一个「加入我的申请」按钮，
        点它就能把材料清单和时间节点带到这一页。
      </p>
      <RouterLink
        to="/policies"
        class="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-medium text-on-brand shadow-sm transition hover:bg-brand-700"
      >
        去选一份政策
        <AppIcon name="arrow-right" :size="15" />
      </RouterLink>
    </div>

    <!-- 列表 -->
    <ul v-else class="mt-6 space-y-4">
      <li v-for="item in filtered" :key="item.id" class="overflow-hidden rounded-2xl border border-line bg-surface">
        <!-- 卡片头 -->
        <div class="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-2">
              <RouterLink
                :to="'/match/' + item.policyId"
                :title="item.policyTitle"
                class="min-w-0 truncate text-base font-semibold text-ink transition hover:text-brand-600"
                >{{ item.policyTitle }}</RouterLink
              >
              <span class="shrink-0 rounded-full border px-2 py-0.5 text-xs" :class="STAGE_TONE[item.stage]">
                {{ STAGE_LABEL[item.stage] }}
              </span>
              <span class="shrink-0 rounded-full border px-2 py-0.5 text-xs" :class="deadlineTone(item.deadline)">
                {{ deadlineText(item.deadline) }}
              </span>
            </div>
            <p class="mt-1.5 text-xs text-faint">
              材料 {{ materialProgress(item).done }} / {{ materialProgress(item).total }} 已备
              <span class="mx-1.5 text-line-2">·</span>
              节点 {{ stepProgress(item).done }} / {{ stepProgress(item).total }} 已办
              <span class="mx-1.5 text-line-2">·</span>
              最近更新 {{ formatAt(item.updatedAt) }}
            </p>
          </div>
          <button
            type="button"
            class="shrink-0 rounded-lg border border-line-2 px-3 py-1.5 text-xs text-ink-2 transition hover:bg-surface-2"
            @click="toggleExpand(item)"
          >
            {{ expandedId === item.id ? '收起' : '展开办理' }}
          </button>
        </div>

        <!-- 阶段进度条 -->
        <div class="flex items-center gap-0 px-5 pb-4">
          <template v-for="(step, index) in FLOW_STEPS" :key="step.key">
            <div class="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <span
                class="flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-semibold"
                :class="
                  flowState(item, index) === 'done'
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : flowState(item, index) === 'current'
                      ? item.stage === 'rejected'
                        ? 'border-rose-500 bg-rose-500 text-white'
                        : 'border-brand-600 bg-brand-600 text-on-brand'
                      : 'border-line-2 bg-surface text-faint'
                "
              >
                {{ flowState(item, index) === 'done' ? '✓' : index + 1 }}
              </span>
              <span class="truncate text-[11px]" :class="flowState(item, index) === 'todo' ? 'text-faint' : 'text-ink-2'">
                {{ index === 3 && item.stage === 'approved' ? '已通过' : index === 3 && item.stage === 'rejected' ? '未通过' : step.label }}
              </span>
            </div>
            <div
              v-if="index < FLOW_STEPS.length - 1"
              class="mb-5 h-0.5 flex-1 rounded-full"
              :class="index < STAGE_INDEX[item.stage] ? 'bg-emerald-500' : 'bg-line'"
            />
          </template>
        </div>

        <!-- 展开：办理区 -->
        <div v-if="expandedId === item.id" class="border-t border-line-sub bg-surface-2/40 px-5 py-4">
          <!-- 操作按钮 -->
          <div class="flex flex-wrap items-center gap-2">
            <button
              v-if="primaryAction(item)"
              type="button"
              :disabled="busyId === item.id"
              class="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-on-brand transition hover:bg-brand-700 disabled:opacity-60"
              @click="advance(item)"
            >
              {{ primaryAction(item)!.label }}
            </button>
            <template v-if="item.stage === 'reviewing'">
              <button
                type="button"
                :disabled="busyId === item.id"
                class="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-60"
                @click="settle(item, 'approved')"
              >
                结果：已通过
              </button>
              <button
                type="button"
                :disabled="busyId === item.id"
                class="rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-100 disabled:opacity-60"
                @click="settle(item, 'rejected')"
              >
                结果：未通过
              </button>
            </template>
            <button
              v-if="previousStage(item.stage)"
              type="button"
              :disabled="busyId === item.id"
              class="rounded-lg border border-line-2 px-3 py-2 text-sm text-ink-2 transition hover:bg-surface disabled:opacity-60"
              @click="goBack(item)"
            >
              退回上一步
            </button>
            <button
              type="button"
              :disabled="busyId === item.id"
              class="ml-auto rounded-lg border border-line px-3 py-2 text-xs text-muted transition hover:border-rose-300 hover:text-rose-600 disabled:opacity-60"
              @click="remove(item)"
            >
              删除申请单
            </button>
          </div>

          <div class="mt-4 grid gap-4 lg:grid-cols-2">
            <!-- 材料清单 -->
            <section class="rounded-xl border border-line bg-surface p-4">
              <h3 class="text-sm font-semibold text-ink">材料清单</h3>
              <ul v-if="item.materials.length" class="mt-2.5 space-y-1.5">
                <li v-for="(material, index) in item.materials" :key="material.name + index">
                  <label class="flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      class="mt-1 h-4 w-4 shrink-0 rounded border-line-2"
                      :checked="material.done"
                      @change="toggleMaterial(item, index)"
                    />
                    <span class="min-w-0">
                      <span :class="material.done ? 'text-muted line-through' : 'text-ink-2'">{{ material.name }}</span>
                      <span v-if="material.required" class="ml-1 rounded bg-rose-50 px-1 text-[11px] text-rose-600">必交</span>
                      <span v-if="material.note" class="mt-0.5 block text-xs text-faint">{{ material.note }}</span>
                    </span>
                  </label>
                </li>
              </ul>
              <p v-else class="mt-2 text-sm text-muted">这份政策没有单列材料清单，按学校通知准备即可。</p>
            </section>

            <!-- 时间节点 + 截止日期 -->
            <section class="rounded-xl border border-line bg-surface p-4">
              <h3 class="text-sm font-semibold text-ink">时间节点</h3>
              <ul v-if="item.steps.length" class="mt-2.5 space-y-1.5">
                <li v-for="(step, index) in item.steps" :key="step.label + index">
                  <label class="flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      class="mt-1 h-4 w-4 shrink-0 rounded border-line-2"
                      :checked="step.done"
                      @change="toggleStep(item, index)"
                    />
                    <span class="min-w-0">
                      <span :class="step.done ? 'text-muted line-through' : 'text-ink-2'">{{ step.label }}</span>
                      <span v-if="step.date" class="ml-1 text-xs text-faint">{{ step.date }}</span>
                      <span v-if="step.note" class="mt-0.5 block text-xs text-faint">{{ step.note }}</span>
                    </span>
                  </label>
                </li>
              </ul>
              <p v-else class="mt-2 text-sm text-muted">政策原文没有列时间节点，以学校通知为准。</p>

              <div class="mt-4 border-t border-line-sub pt-3">
                <label class="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span>我自己的截止日期</span>
                  <input
                    type="date"
                    class="rounded-lg border border-line-2 bg-surface px-2 py-1.5 text-sm text-ink"
                    :value="item.deadline ?? ''"
                    @change="onDeadlineChange(item, $event)"
                  />
                </label>
                <p v-if="item.deadline" class="mt-1.5 text-[11px] text-faint">
                  截止 {{ formatDay(item.deadline) }} · {{ deadlineText(item.deadline) }}
                </p>
              </div>
            </section>
          </div>

          <!-- 备注 -->
          <div class="mt-4">
            <label class="text-xs font-medium text-ink-2" :for="'note-' + item.id">备注</label>
            <textarea
              :id="'note-' + item.id"
              :value="item.note"
              rows="2"
              class="mt-1.5 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-faint focus:border-brand-400 focus:outline-none"
              placeholder="自己记一句，比如「学院 9 月 20 日截止交纸质版」「已找辅导员确认」"
              @focus="onNoteFocus(item)"
              @input="onNoteInput(item, $event)"
              @blur="onNoteBlur(item)"
            />
          </div>

          <!-- 操作记录 -->
          <details class="mt-3">
            <summary class="cursor-pointer text-xs font-medium text-muted transition hover:text-ink-2">
              操作记录（{{ item.history.length }} 条）
            </summary>
            <ol class="mt-2 space-y-1.5 border-l border-line pl-3">
              <li v-for="(event, index) in item.history" :key="index" class="text-xs text-muted">
                <span class="font-mono tabular-nums text-faint">{{ formatAt(event.at) }}</span>
                <span class="ml-2">{{ event.label }}</span>
              </li>
            </ol>
          </details>
        </div>
      </li>
    </ul>

    <div v-if="!loading && filter !== 'all' && filtered.length === 0 && applications.length > 0" class="mt-6 rounded-2xl border border-dashed border-line-2 bg-surface p-8 text-center">
      <span class="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 text-faint">
        <AppIcon name="search" :size="18" />
      </span>
      <p class="text-sm text-muted">这个分类下暂时没有申请单</p>
    </div>

    <p class="mt-8 text-center text-xs text-faint">
      申请单只记录材料勾选、阶段与备注，不包含判定时填写的个人情况。{{ isLocalOnly ? '当前未登录，数据存在本机浏览器。' : '登录后数据随账号保存，换设备可接上。' }}
    </p>
  </div>
</template>
