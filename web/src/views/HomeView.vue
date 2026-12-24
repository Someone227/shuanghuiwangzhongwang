<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';

import { listPolicies } from '@/lib/api';
import AppIcon from '@/components/AppIcon.vue';
import VerdictRing from '@/components/VerdictRing.vue';

const steps = [
  { no: '01', title: '政策入库', desc: '原文来自教育部、全国学生资助管理中心官网，逐字存档不加工' },
  { no: '02', title: 'AI 抽条件', desc: 'DeepSeek 把上万字原文抽成结构化条件树：学历、年级、户籍、金额…' },
  { no: '03', title: '人工复核', desc: '逐条核对条款与引用，过时条款（如 2008 年的贷款额度）显式标注' },
  { no: '04', title: '填自己', desc: '表单字段由政策动态生成，只问这份政策真正用得上的信息' },
  { no: '05', title: '本地判定', desc: '判定零 token：规则引擎在服务端本地逐条判定，可复现、可单测；AI 顾问只负责理解与编排' },
  { no: '06', title: '回溯原文', desc: '每条结论都能点回原文章节并高亮原句，结论有据可查' },
];

const stacks = [
  'Vue 3',
  'Vite',
  'Tailwind v4',
  'TypeScript',
  'Express',
  'DeepSeek',
  'bge-small-zh · 本地 RAG',
  'tesseract.js',
  'MCP',
];

const aiCapabilities = [
  {
    icon: 'sparkles',
    title: 'AI 顾问 Agent',
    desc: '自然语言提问 → 最多 5 轮工具编排（检索 / 读政策 / 判定 / 雷达 / 日历）→ 回答流式输出；资格结论必须由引擎给出。',
    to: '/advisor',
    link: '体验真实回放',
  },
  {
    icon: 'search',
    title: '本地 RAG 双路检索',
    desc: '418 块政策语料，bge-small-zh-v1.5 离线向量 + 关键词召回；命中来源、分数、章节出处与片段在工具卡片直接可见。',
    to: '/advisor',
    link: '看检索命中',
  },
  {
    icon: 'image',
    title: '截图 OCR · 语音提问',
    desc: 'tesseract 中文 OCR 在本机识别政策截图，Web Speech 语音输入（浏览器原生）；识别结果可一键带去问顾问。',
    to: '/import',
    link: '看 OCR 示例',
  },
  {
    icon: 'shield',
    title: 'MCP Server',
    desc: '同一套 5 个工具通过 stdio MCP 暴露，可接入 Claude / Cursor 等客户端；共用一套实现与确定性判定。',
    to: '/advisor',
    link: '看工具调用',
  },
] as const;
const sceneTags = [
  '国家奖学金',
  '励志奖学金',
  '助学金',
  '助学贷款',
  '勤工助学',
  '入伍资助',
  '困难认定',
  '基层就业',
  '推免保研',
  '公费师范',
  '中职资助',
  '社会救助',
];

type Totals = { policies: number; conditions: number; fields: number; materials: number };

const totals = ref<Totals | null>(null);

/** 首页统计数字：从 0 滚到目标值，给首屏一点分量 */
const display = ref<Totals>({ policies: 0, conditions: 0, fields: 0, materials: 0 });

function countUp(target: Totals, duration = 900): void {
  // 系统开启「减少动效」时不做滚动，直接给出终值（无障碍，也让自动化截图拿到真实数字）
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (reducedMotion || duration <= 0) {
    display.value = { ...target };
    return;
  }
  const from = { ...display.value };
  const start = performance.now();
  const step = (now: number): void => {
    const t = Math.min(1, (now - start) / duration);
    const e = 1 - Math.pow(1 - t, 3);
    display.value = {
      policies: Math.round(from.policies + (target.policies - from.policies) * e),
      conditions: Math.round(from.conditions + (target.conditions - from.conditions) * e),
      fields: Math.round(from.fields + (target.fields - from.fields) * e),
      materials: Math.round(from.materials + (target.materials - from.materials) * e),
    };
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  // 兜底：标签页在后台、系统禁用动画或截图工具冻结 rAF 时，动画可能中途停下；
  // 定时器保证无论如何都会落到真实值，页面不会停在半路。
  window.setTimeout(() => {
    display.value = { ...target };
  }, duration + 150);
}

watch(totals, (t) => {
  if (t) countUp(t);
});

onMounted(async () => {
  try {
    const list = await listPolicies();
    totals.value = list.reduce<Totals>(
      (acc, p) => ({
        policies: acc.policies + 1,
        conditions: acc.conditions + p.stats.conditions,
        fields: acc.fields + p.stats.fields,
        materials: acc.materials + p.stats.materials,
      }),
      { policies: 0, conditions: 0, fields: 0, materials: 0 },
    );
  } catch {
    // 首页统计拿不到就不展示，不影响主流程
  }
});

const statItems = [
  { label: '份国家级政策', key: 'policies' as const },
  { label: '条可判定条件', key: 'conditions' as const },
  { label: '个表单字段 · 已归并为 26 项画像', key: 'fields' as const },
  { label: '份申请材料', key: 'materials' as const },
];

/** 首页预览用的静态判定结果（只作示意，不参与真实判定） */
const previewSegments = [
  { key: 'pass', label: '符合', value: 4, stroke: 'stroke-emerald-500' },
  { key: 'unknown', label: '待补充', value: 1, stroke: 'stroke-amber-500' },
];
</script>

<template>
  <div class="mx-auto max-w-6xl px-6 py-16">
    <div class="grid items-center gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
      <div class="max-w-4xl">
      <span
        class="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700"
      >
        <AppIcon name="sparkles" :size="13" />
        已收录 {{ totals?.policies ?? 32 }} 份国家级政策 · 逐条判定 + 原文回溯
      </span>

      <h1
        class="mt-6 border-l-[3px] border-accent pl-5 text-4xl leading-[1.24] font-bold tracking-tight text-ink sm:text-[2.6rem]"
      >
        填一次自己的情况，
        <span class="whitespace-nowrap text-brand-500">30 秒</span>
        知道自己能申什么。
      </h1>

      <p class="mt-5 text-base leading-relaxed text-ink-2">
        奖助学金、专项补贴、保研推免、基层就业 —— 政策文件动辄上万字，条件散落在正文、附件和脚注里。
        {{ totals?.policies ?? 32 }} 份国家级政策的原文我们已经逐条拆成可判定的条件，
        <strong class="font-semibold text-ink">你只需要回答一次「我是谁」</strong>，剩下的交给规则引擎。
      </p>

      <div class="mt-8 flex flex-wrap gap-3">
        <RouterLink
          to="/policies"
          class="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-6 py-3 text-sm font-medium text-on-brand shadow-sm transition hover:bg-brand-700"
        >
          开始匹配
          <AppIcon name="arrow-right" :size="16" />
        </RouterLink>
        <RouterLink
          to="/radar"
          class="inline-flex items-center gap-2 rounded-lg border border-brand-300 bg-brand-50 px-6 py-3 text-sm font-medium text-brand-700 transition hover:border-brand-400 hover:bg-brand-100"
        >
          <AppIcon name="radar" :size="16" />
          政策雷达
        </RouterLink>
        <RouterLink
          to="/calendar"
          class="inline-flex items-center gap-2 rounded-lg border border-line-2 bg-surface px-6 py-3 text-sm font-medium text-ink-2 transition hover:border-brand-400 hover:text-brand-700"
        >
          <AppIcon name="calendar" :size="16" />
          看全年申报日历
        </RouterLink>
      </div>

      <p class="mt-3 text-xs text-faint">无需注册、无需 API Key，打开就能用。</p>
    </div>

      <!-- 首屏视觉锚点：一张真实产品的判定结果预览（静态示意） -->
      <aside class="relative isolate" aria-label="判定结果预览示例">
        <div
          class="absolute -inset-3 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-100/70 via-brand-50/40 to-transparent dark:from-brand-900/40 dark:via-brand-950/20"
          aria-hidden="true"
        />
        <div class="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-[11px] font-medium tracking-wider text-emerald-800/70">判定结论 · 示例</p>
              <h2 class="mt-1 text-2xl font-bold text-emerald-900">大概率可以申</h2>
            </div>
            <span class="verdict-seal shrink-0 text-emerald-700">符合</span>
          </div>
          <p class="mt-3 text-sm leading-relaxed text-emerald-900/90">
            5 项必满足条件里 4 项符合，还有 1 项待补充。
          </p>

          <div class="mt-4 flex items-center gap-4 rounded-xl bg-surface/75 p-3">
            <VerdictRing
              :segments="previewSegments"
              center-value="80%"
              center-label="符合率"
              :size="88"
              aria-label="示例：4 项符合，1 项待补充"
            />
            <div class="min-w-0">
              <p class="truncate text-sm font-semibold text-ink">国家励志奖学金</p>
              <p class="mt-1 text-xs text-muted">4 项符合 · 1 项待补充</p>
              <p class="mt-1 text-[11px] text-faint">本地规则引擎逐条判定</p>
            </div>
          </div>

          <ul class="mt-3 space-y-2 text-xs">
            <li class="flex items-start gap-2 text-emerald-900/90">
              <span class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <AppIcon name="check" :size="10" :stroke-width="2.4" />
              </span>
              二年级以上全日制本科 · 已满足
            </li>
            <li class="flex items-start gap-2 text-emerald-900/90">
              <span class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <AppIcon name="check" :size="10" :stroke-width="2.4" />
              </span>
              家庭经济困难认定 · 已满足
            </li>
            <li class="flex items-start gap-2 text-amber-900/90">
              <span class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <AppIcon name="alert" :size="10" :stroke-width="2.4" />
              </span>
              学业成绩排名前 30% · 待补充
            </li>
          </ul>
          <p class="mt-3 text-[11px] text-emerald-900/60">示意预览 · 真实结果按你填写的情况逐条计算</p>
        </div>
      </aside>
    </div>

    <section v-if="totals" class="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-sm sm:grid-cols-4">
      <div v-for="item in statItems" :key="item.key" class="bg-surface px-5 py-6">
        <div class="font-mono text-3xl font-semibold tabular-nums text-ink">{{ display[item.key] }}</div>
        <div class="mt-1 text-xs text-muted">{{ item.label }}</div>
      </div>
    </section>

    <section class="mt-6 flex flex-wrap items-center gap-2">
      <span class="mr-1 text-xs text-faint">覆盖场景</span>
      <span
        v-for="tag in sceneTags"
        :key="tag"
        class="rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink-2"
      >
        {{ tag }}
      </span>
    </section>

    <section class="mt-16">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div class="max-w-2xl">
          <h2 class="text-sm font-semibold tracking-wider text-faint uppercase">国赛新增 · 运行期 AI 能力</h2>
          <p class="mt-2 text-sm leading-relaxed text-ink-2">
            AI 不是外挂一个聊天框：Agent 编排 5 个工具，RAG 本地双路检索，OCR / 语音多模态输入，MCP 对外开放；资格结论始终由确定性引擎给出。
            <span class="text-faint">在线演示版里的顾问对话为 2026-12-24 真实运行录制回放。</span>
          </p>
        </div>
        <RouterLink
          to="/advisor"
          class="inline-flex shrink-0 items-center gap-2 rounded-lg border border-brand-300 bg-brand-50 px-4 py-2 text-sm font-medium text-brand-700 transition hover:border-brand-400 hover:bg-brand-100"
        >
          <AppIcon name="sparkles" :size="15" />
          打开 AI 顾问
        </RouterLink>
      </div>
      <div class="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article
          v-for="cap in aiCapabilities"
          :key="cap.title"
          class="rounded-2xl border border-line bg-surface p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
        >
          <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <AppIcon :name="cap.icon" :size="16" />
          </div>
          <h3 class="mt-3 text-sm font-semibold text-ink">{{ cap.title }}</h3>
          <p class="mt-1.5 text-xs leading-relaxed text-ink-2">{{ cap.desc }}</p>
          <RouterLink :to="cap.to" class="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
            {{ cap.link }}
            <AppIcon name="arrow-right" :size="12" />
          </RouterLink>
        </article>
      </div>
    </section>

    <section class="mt-16">
      <h2 class="text-sm font-semibold tracking-wider text-faint uppercase">六步走完一条链路</h2>
      <div class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <article
          v-for="(step, index) in steps"
          :key="step.no"
          :style="{ '--i': index }"
          class="stagger-item rounded-2xl border border-line bg-surface p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
        >
          <div class="flex items-baseline gap-3">
            <span class="font-mono text-xs font-semibold text-brand-500">{{ step.no }}</span>
            <h3 class="text-base font-semibold text-ink">{{ step.title }}</h3>
          </div>
          <p class="mt-2 text-sm leading-relaxed text-ink-2">{{ step.desc }}</p>
        </article>
      </div>
    </section>

    <section class="mt-16 rounded-2xl border border-brand-200 bg-brand-50/60 p-6">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="max-w-2xl">
          <h2 class="text-base font-semibold text-ink">第一次来？先填一次个人情况</h2>
          <p class="mt-2 text-sm leading-relaxed text-ink-2">
            32 份政策里共有 {{ totals?.fields ?? 333 }} 个表单字段、285 种写法，一份份填不现实。政策雷达只问 26 项共性信息，
            把这些字段映射到每份政策自己的写法上，一次给出「初筛适合 / 差几项 / 信息不够 / 不符」四层结论 ——
            判定只说明「画像覆盖的硬性条件」，不代替学校或主管部门审核。
          </p>
        </div>
        <RouterLink
          to="/radar"
          class="inline-flex shrink-0 items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-medium text-on-brand transition hover:bg-brand-700"
        >
          <AppIcon name="radar" :size="15" />
          打开政策雷达
        </RouterLink>
      </div>
    </section>

    <section class="mt-6 rounded-2xl border border-line bg-surface p-6">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="max-w-2xl">
          <h2 class="text-base font-semibold text-ink">判定之外，还差一问：什么时候申？</h2>
          <p class="mt-2 text-sm leading-relaxed text-ink-2">
            奖助学金不是全年都能申请。把 {{ totals?.policies ?? 32 }} 份政策里的时间节点按月份摊开，
            一眼看到哪几个月该准备材料、哪几个月只剩等结果 —— 全部规则解析，可回到原文核对。
          </p>
        </div>
        <RouterLink
          to="/calendar"
          class="inline-flex shrink-0 items-center gap-2 rounded-lg bg-invert dark:bg-surface-3 px-5 py-2.5 text-sm font-medium text-on-brand dark:text-ink transition hover:bg-brand-600"
        >
          <AppIcon name="calendar" :size="15" />
          打开申报日历
        </RouterLink>
      </div>
    </section>

    <section class="mt-6 rounded-2xl border border-line bg-surface p-6">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div class="max-w-2xl">
          <h2 class="flex items-center gap-2 text-base font-semibold text-ink">
            <AppIcon name="sparkles" :size="16" class="text-brand-500" />
            建库期用大模型抽取，运行期各司其职
          </h2>
          <p class="mt-2 text-sm leading-relaxed text-ink-2">
            政策解析是最难的一步，交给 DeepSeek：一次调用把原文抽成条件树，抽取请求与响应全部留档在
            <code class="rounded bg-surface-3 px-1 py-0.5 text-xs">docs/ai-log</code>，可审计、可复现。
            运行期，AI 顾问（DeepSeek + 5 个工具）负责理解问题、检索原文、追问补充，RAG 用本地 bge-small-zh 向量，OCR 用本地 tesseract；
            而资格结论永远回到本地规则引擎 —— 判定不联网、不消耗 token、结果稳定可复现。
          </p>
        </div>
        <div class="flex shrink-0 flex-wrap gap-2 text-xs text-muted">
          <span v-for="stack in stacks" :key="stack" class="rounded-md bg-surface-3 px-2.5 py-1">{{ stack }}</span>
        </div>
      </div>
    </section>

  </div>
</template>
