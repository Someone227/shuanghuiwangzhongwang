<script setup lang="ts">
/**
 * 单条工具调用卡片：把「模型刚刚做了什么」摊开给用户看。
 *
 * 这是本项目「AI 可追溯」的一部分：每一次检索、判定都留下参数与结果摘要，
 * 用户不需要相信模型，只需要看卡片。
 */
import { computed } from 'vue';

import { TOOL_LABELS, type ToolCallRecord, type ToolResultRecord } from '@/lib/agent';

const props = defineProps<{
  call: ToolCallRecord;
  result?: ToolResultRecord;
}>();

const label = computed(() => TOOL_LABELS[props.call.name] ?? props.call.name);
const pending = computed(() => props.result === undefined);
const failed = computed(() => props.result !== undefined && !props.result.ok);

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
</script>

<template>
  <div
    class="rounded-xl border px-3 py-2 text-xs transition"
    :class="failed ? 'border-rose-200 bg-rose-50/60 dark:border-rose-900/60 dark:bg-rose-950/20' : 'border-line bg-surface-2'"
  >
    <div class="flex items-center gap-2">
      <span
        class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
        :class="failed ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' : 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300'"
      >
        {{ failed ? '!' : pending ? '…' : '✓' }}
      </span>
      <span class="font-medium text-ink-2">{{ label }}</span>
      <span v-if="argText" class="truncate text-muted">{{ argText }}</span>
      <span v-if="result" class="ml-auto shrink-0 text-[10px] text-muted">{{ result.durationMs }} ms</span>
    </div>
    <ul v-if="summaryLines.length" class="mt-1.5 space-y-0.5 pl-7 text-muted">
      <li v-for="(line, index) in summaryLines" :key="index" class="truncate">{{ line }}</li>
    </ul>
    <p v-else-if="pending" class="mt-1.5 pl-7 text-muted">正在执行…</p>
  </div>
</template>
