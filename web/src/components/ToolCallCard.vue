<script setup lang="ts">
/**
 * 单条工具调用卡片：把「模型刚刚做了什么」摊开给用户看。
 *
 * 这是本项目「AI 可追溯」的一部分：每一次检索、判定都留下参数与结果摘要，
 * 用户不需要相信模型，只需要看卡片。
 */
import { computed } from 'vue';

import AppIcon from '@/components/AppIcon.vue';
import { TOOL_LABELS, type PolicySearchHit, type ToolCallRecord, type ToolResultRecord } from '@/lib/agent';

const props = defineProps<{
  call: ToolCallRecord;
  result?: ToolResultRecord;
}>();

const label = computed(() => TOOL_LABELS[props.call.name] ?? props.call.name);
const pending = computed(() => props.result === undefined);
const failed = computed(() => props.result !== undefined && !props.result.ok);

type ToolIcon = 'search' | 'book' | 'shield' | 'radar' | 'calendar' | 'sparkles';
const TOOL_ICONS: Record<string, ToolIcon> = {
  search_policies: 'search',
  get_policy_detail: 'book',
  match_policy: 'shield',
  radar_match: 'radar',
  get_calendar: 'calendar',
};
const toolIcon = computed<ToolIcon>(() => TOOL_ICONS[props.call.name] ?? 'sparkles');

/** 参数摘要：只挑最关键的字段展示，避免整段 JSON 糊在卡片上 */
const argText = computed(() => {
  const args = props.call.args;
  if (props.call.name === 'search_policies') return `关键词：${String(args.query ?? '')}`;
  if (props.call.name === 'get_policy_detail') return `政策：${String(args.policyId ?? '')}`;
  if (props.call.name === 'match_policy') {
    const profile = args.profile as Record<string, unknown> | undefined;
    const count = profile && typeof profile === 'object' ? Object.keys(profile).length : 0;
    return `政策：${String(args.policyId ?? '')} · 已填 ${count} 项情况`;
  }
  if (props.call.name === 'radar_match') {
    const slots = (args.slots ?? args.profile) as Record<string, unknown> | undefined;
    const count = slots && typeof slots === 'object' ? Object.keys(slots).length : 0;
    return `画像 ${count} 项`;
  }
  if (props.call.name === 'get_calendar') return args.policyId ? `政策：${String(args.policyId)}` : '全部政策';
  return '';
});

const summaryLines = computed(() => {
  if (!props.result?.summary) return [];
  return props.result.summary.split('\n').slice(0, 4);
});

/** 检索命中最多展示 3 条，完整条数在 summary 与「还有 N 条」中说明 */
const searchHits = computed<PolicySearchHit[]>(() => {
  if (props.call.name !== 'search_policies' || !props.result?.ok) return [];
  const data = props.result.data as { hits?: unknown } | undefined;
  return Array.isArray(data?.hits) ? (data.hits as PolicySearchHit[]).slice(0, 3) : [];
});

const searchTotal = computed(() => {
  const data = props.result?.data as { hits?: unknown } | undefined;
  return Array.isArray(data?.hits) ? data.hits.length : 0;
});

function hasSource(hit: PolicySearchHit, source: 'keyword' | 'semantic'): boolean {
  return Array.isArray(hit.sources) && hit.sources.includes(source);
}

function sourceLabel(hit: PolicySearchHit): string {
  const keyword = hasSource(hit, 'keyword');
  const semantic = hasSource(hit, 'semantic');
  if (keyword && semantic) return '关键词 + 语义';
  if (semantic) return '语义';
  return '关键词';
}

function sourceClass(hit: PolicySearchHit): string {
  const keyword = hasSource(hit, 'keyword');
  const semantic = hasSource(hit, 'semantic');
  if (keyword && semantic) return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300';
  if (semantic) return 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300';
  return 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300';
}
</script>

<template>
  <div
    class="rounded-xl border px-3 py-2.5 text-xs shadow-paper transition"
    :class="failed ? 'border-rose-200 bg-rose-50/60 dark:border-rose-900/60 dark:bg-rose-950/20' : 'border-line bg-surface'"
  >
    <div class="flex items-start gap-2.5">
      <span
        class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
        :class="failed ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' : 'bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300'"
      >
        <AppIcon :name="toolIcon" :size="13" />
      </span>

      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span class="font-medium text-ink-2">{{ label }}</span>
          <span v-if="argText" class="min-w-0 truncate text-muted">{{ argText }}</span>
          <span class="ml-auto inline-flex shrink-0 items-center gap-1.5">
            <span
              v-if="pending"
              class="inline-flex items-center gap-1 rounded-full bg-brand-50 px-1.5 py-0.5 text-[10px] font-medium text-brand-700 dark:bg-brand-900/40 dark:text-brand-300"
            >
              <span class="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-500" />执行中
            </span>
            <span
              v-else-if="!failed"
              class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
            >
              <AppIcon name="check" :size="10" :stroke-width="2.4" />完成
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1 rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
            >
              <AppIcon name="alert" :size="10" />失败
            </span>
            <span v-if="result" class="tabular-nums text-[10px] text-muted">{{ result.durationMs }} ms</span>
          </span>
        </div>
        <div v-if="searchHits.length" class="mt-2 space-y-1.5">
          <div
            v-for="hit in searchHits"
            :key="hit.id"
            class="rounded-lg border border-line/70 bg-surface-2 px-2.5 py-2 transition hover:border-brand-300"
          >
            <div class="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <RouterLink :to="`/policies/${hit.id}`" class="min-w-0 truncate text-xs font-medium text-ink hover:text-brand-600">
                {{ hit.title }}
              </RouterLink>
              <span class="rounded-full border border-line px-1.5 py-px text-[10px] text-muted">{{ hit.category }}</span>
              <span class="ml-auto inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium" :class="sourceClass(hit)">
                {{ sourceLabel(hit) }}
              </span>
              <span v-if="typeof hit.score === 'number'" class="shrink-0 tabular-nums text-[10px] text-muted">分 {{ hit.score }}</span>
            </div>
            <p v-if="hit.ref || hit.snippet" class="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted">
              <span v-if="hit.ref" class="text-ink-2">「{{ hit.ref }}」</span>{{ hit.snippet }}
            </p>
          </div>
          <p v-if="searchTotal > searchHits.length" class="text-[10px] text-muted">还有 {{ searchTotal - searchHits.length }} 条命中未展开</p>
        </div>
        <ul v-else-if="summaryLines.length" class="mt-1.5 space-y-0.5 text-muted">
          <li v-for="(line, index) in summaryLines" :key="index" class="truncate">{{ line }}</li>
        </ul>
        <p v-else-if="pending" class="mt-1.5 text-muted">正在执行…</p>
        <p v-else-if="failed && result?.error" class="mt-1.5 text-rose-600 dark:text-rose-300">{{ result.error }}</p>
      </div>
    </div>
  </div>
</template>
