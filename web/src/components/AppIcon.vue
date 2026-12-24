<script setup lang="ts">
/**
 * 内联 SVG 图标集：全站一套 24px 线性图标，不引入任何图标依赖。
 * 所有图标都用 stroke=currentColor 画，颜色跟随所在文字，深浅主题自动适配。
 */
import { computed } from 'vue';

type IconName =
  | 'sparkles'
  | 'radar'
  | 'calendar'
  | 'arrow-left'
  | 'clipboard'
  | 'search'
  | 'arrow-right'
  | 'check'
  | 'alert'
  | 'info'
  | 'upload'
  | 'image'
  | 'mic'
  | 'send'
  | 'book'
  | 'clock'
  | 'shield'
  | 'chart'
  | 'file-text'
  | 'user'
  | 'refresh'
  | 'chevron-down'
  | 'sun'
  | 'moon'
  | 'stop';

const ICONS: Record<IconName, string[]> = {
  sparkles: [
    'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z',
    'M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z',
  ],
  radar: [
    'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20',
    'M12 6a6 6 0 1 0 0 12 6 6 0 1 0 0-12',
    'M12 12l6-6',
    'M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4',
  ],
  calendar: [
    'M8 2v4',
    'M16 2v4',
    'M3 10h18',
    'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  ],
  clipboard: [
    'M9 5h6a1 1 0 0 1 1 1v1H8V6a1 1 0 0 1 1-1z',
    'M16 7h2a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h2',
    'm9 14 2 2 4-4',
  ],
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14', 'm20 20-3.5-3.5'],
  'arrow-right': ['M5 12h14', 'm13 6 6 6-6 6'],
  check: ['m5 12 4.5 4.5L19 7'],
  alert: ['M12 4 2.8 19.5h18.4z', 'M12 10v4', 'M12 17v.01'],
  info: ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20', 'M12 11v5', 'M12 8v.01'],
  upload: ['M12 16V4', 'm7 9 5-5 5 5', 'M4 20h16'],
  image: [
    'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
    'M4 17l4.5-4.5 3 3L15 12l5 5',
    'M15 9h.01',
  ],
  mic: [
    'M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z',
    'M5 11a7 7 0 0 0 14 0',
    'M12 18v4',
  ],
  send: ['M22 2 11 13', 'M22 2 15 22l-4-9-9-4z'],
  book: [
    'M2 5h6a4 4 0 0 1 4 4v10a3 3 0 0 0-3-3H2z',
    'M22 5h-6a4 4 0 0 0-4 4v10a3 3 0 0 1 3-3h7z',
  ],
  clock: ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20', 'M12 7v5l3 2'],
  shield: ['M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6z', 'm9 12 2 2 4-4'],
  chart: ['M4 20h16', 'M7 16v-5', 'M12 16V6', 'M17 16v-8'],
  'file-text': [
    'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z',
    'M14 3v6h6',
    'M8 13h8',
    'M8 17h8',
  ],
  user: ['M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8', 'M4 21a8 8 0 0 1 16 0'],
  refresh: [
    'M20 11a8 8 0 0 0-14.5-4L4 8',
    'M4 5v3h3',
    'M4 13a8 8 0 0 0 14.5 4L20 16',
    'M20 19v-3h-3',
  ],
  'chevron-down': ['m6 9 6 6 6-6'],
  'arrow-left': ['M19 12H5', 'm12 19-7-7 7-7'],
  sun: [
    'M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8',
    'M12 2v2',
    'M12 20v2',
    'M4.9 4.9l1.4 1.4',
    'M17.7 17.7l1.4 1.4',
    'M2 12h2',
    'M20 12h2',
    'M4.9 19.1l1.4-1.4',
    'M17.7 6.3l1.4-1.4',
  ],
  moon: ['M21 12.8A8.5 8.5 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'],
  stop: ['M7 7h10v10H7z'],
};

const props = withDefaults(
  defineProps<{
    name: IconName;
    size?: number;
    strokeWidth?: number;
  }>(),
  { size: 16, strokeWidth: 1.8 },
);

const paths = computed(() => ICONS[props.name]);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="shrink-0"
  >
    <path v-for="(d, index) in paths" :key="index" :d="d" />
  </svg>
</template>
