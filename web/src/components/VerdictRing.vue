<script setup lang="ts">
/**
 * 判定结果环形进度：用纯 SVG 画一个圆环，按段展示各项判定结果占比。
 *
 * segments 的每一段给出 value 和 Tailwind 的 stroke-* 颜色类；
 * 中心文字由调用方传入（例如「符合率 80%」）。不引入任何图表库。
 */
import { computed } from 'vue';

interface RingSegment {
  key: string;
  label: string;
  value: number;
  /** 例如 'stroke-emerald-500'，需在调用方文件的模板里出现字面量以便 Tailwind 扫描到 */
  stroke: string;
}

const props = withDefaults(
  defineProps<{
    segments: RingSegment[];
    total?: number;
    centerValue?: string;
    centerLabel?: string;
    size?: number;
    trackClass?: string;
    ariaLabel?: string;
  }>(),
  {
    total: 0,
    centerValue: '',
    centerLabel: '',
    size: 96,
    trackClass: 'stroke-surface-3',
    ariaLabel: '',
  },
);

const sum = computed(() => {
  if (props.total > 0) return props.total;
  return props.segments.reduce((acc, seg) => acc + Math.max(0, seg.value), 0);
});

/** 预处理每段在圆周上的百分比与偏移（pathLength=100 时即百分比数值） */
const drawn = computed(() => {
  const total = sum.value;
  if (total <= 0) return [];
  let offset = 0;
  return props.segments
    .filter((seg) => seg.value > 0)
    .map((seg) => {
      const pct = (seg.value / total) * 100;
      const current = { key: seg.key, label: seg.label, value: seg.value, stroke: seg.stroke, pct, offset };
      offset += pct;
      return current;
    });
});
</script>

<template>
  <div
    class="relative inline-flex shrink-0 items-center justify-center"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    <svg viewBox="0 0 120 120" class="h-full w-full -rotate-90" role="img" :aria-label="ariaLabel">
      <circle cx="60" cy="60" r="46" fill="none" stroke-width="12" :class="trackClass" />
      <circle
        v-for="seg in drawn"
        :key="seg.key"
        cx="60"
        cy="60"
        r="46"
        fill="none"
        stroke-width="12"
        stroke-linecap="butt"
        pathLength="100"
        :stroke-dasharray="`${seg.pct} ${100 - seg.pct}`"
        :stroke-dashoffset="-seg.offset"
        :class="seg.stroke"
        class="transition-[stroke-dasharray] duration-500"
      >
        <title>{{ seg.label }}：{{ seg.value }}</title>
      </circle>
    </svg>
    <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none">
      <span class="text-lg font-bold tabular-nums text-ink">{{ centerValue }}</span>
      <span v-if="centerLabel" class="mt-1 text-[10px] text-muted">{{ centerLabel }}</span>
    </div>
  </div>
</template>
