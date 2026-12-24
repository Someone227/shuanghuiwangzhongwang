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
  { label: '份国家级政策', hint: '原文逐字存档', key: 'policies' as const },
  { label: '条可判定条件', hint: '人工逐条复核', key: 'conditions' as const },
  { label: '个表单字段', hint: '归并为 26 项共性画像', key: 'fields' as const },
  { label: '份申请材料', hint: '对齐全年申报节点', key: 'materials' as const },
];

/** 首页预览用的静态判定结果（只作示意，不参与真实判定） */
const previewSegments = [
  { key: 'pass', label: '符合', value: 4, stroke: 'stroke-emerald-500' },
  { key: 'unknown', label: '待补充', value: 1, stroke: 'stroke-amber-500' },
];
</script>

<template>
  <div class="pb-4">
    <!-- 首屏：左侧编辑级标题，右侧判定意见书预览 -->
    <section class="relative isolate overflow-hidden">
      <div class="hero-wash" aria-hidden="true" />
      <div class="hero-rings" aria-hidden="true" />
      <div class="relative mx-auto max-w-6xl px-6 pt-16 pb-14 lg:pt-24 lg:pb-20">
        <div class="grid items-center gap-14 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
          <div class="max-w-3xl">
            <span class="eyebrow">国家级学生资助政策 · 智能资格匹配</span>
            <h1 class="mt-6 font-serif text-[2.35rem] leading-[1.2] font-bold tracking-[0.005em] text-ink sm:text-[3rem] lg:text-[3rem]">
              填一次自己的情况，
              <br />
              <span class="relative inline-block text-brand-600">
                30 秒
                <span class="absolute -bottom-1 left-0 h-[3px] w-full rounded-full bg-gradient-to-r from-gold-500/80 via-gold-400/60 to-transparent" aria-hidden="true" />
              </span>
              知道自己能申什么。
            </h1>
            <p class="mt-6 max-w-2xl text-[15px] leading-[1.95] text-ink-2">
              奖助学金、专项补贴、保研推免、基层就业 —— 政策文件动辄上万字，条件散落在正文、附件和脚注里。
              {{ totals?.policies ?? 32 }} 份国家级政策的原文已经逐条拆成可判定的条件，
              <strong class="font-semibold text-ink">你只需要回答一次「我是谁」</strong>
              ，剩下的交给规则引擎。
            </p>

            <div class="mt-8 flex flex-wrap items-center gap-3">
              <RouterLink to="/policies" class="btn-primary px-6 py-3 text-sm">
                开始匹配
                <AppIcon name="arrow-right" :size="16" />
              </RouterLink>
              <RouterLink to="/radar" class="btn-secondary px-5 py-3 text-sm">
                <AppIcon name="radar" :size="15" />
                政策雷达
              </RouterLink>
              <RouterLink
                to="/calendar"
                class="inline-flex items-center gap-1.5 px-2 py-3 text-sm font-medium text-ink-2 transition hover:text-brand-700"
              >
                <AppIcon name="calendar" :size="15" />
                看全年申报日历
              </RouterLink>
            </div>

            <div class="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
              <span class="inline-flex items-center gap-1.5">
                <AppIcon name="check" :size="13" class="text-brand-600" />
                无需注册
              </span>
              <span class="inline-flex items-center gap-1.5">
                <AppIcon name="check" :size="13" class="text-brand-600" />
                无需 API Key
              </span>
              <span class="inline-flex items-center gap-1.5">
                <AppIcon name="check" :size="13" class="text-brand-600" />
                每条结论可回溯原文
              </span>
            </div>
          </div>

          <!-- 首屏视觉锚点：一张真实产品的判定结果预览（静态示意） -->
          <aside class="relative isolate mx-auto w-full max-w-md lg:max-w-none" aria-label="判定结果预览示例">
            <div class="preview-halo" aria-hidden="true" />
            <div class="preview-sheet-back" aria-hidden="true" />
            <div class="preview-sheet">
              <span
                class="pointer-events-none absolute top-0 right-2 -z-10 font-serif text-[8.5rem] leading-none text-gold-700/[0.09] select-none dark:text-gold-300/[0.07]"
                aria-hidden="true"
              >
                申
              </span>
              <div class="flex items-start justify-between gap-3">
                <div>
                  <p class="font-serif text-[11px] font-semibold tracking-[0.2em] text-gold-700">
                    判定意见书 · 示例
                  </p>
                  <h2 class="mt-2 font-serif text-2xl font-bold text-ink">大概率可以申</h2>
                  <p class="mt-2 text-xs text-muted">国家励志奖学金 · 5 项必满足条件逐条判定</p>
                </div>
                <span class="verdict-seal shrink-0 text-emerald-700">符合</span>
              </div>

              <div class="mt-5 flex items-center gap-4 rounded-xl border border-line-sub bg-surface-2/70 p-3.5">
                <VerdictRing
                  :segments="previewSegments"
                  center-value="80%"
                  center-label="符合率"
                  :size="92"
                  aria-label="示例：4 项符合，1 项待补充"
                />
                <div class="min-w-0 flex-1">
                  <p class="font-serif text-base font-bold text-ink">国家励志奖学金</p>
                  <p class="mt-1 text-xs text-muted">4 项符合 · 1 项待补充</p>
                  <p class="mt-1 text-[11px] text-faint">本地规则引擎逐条判定</p>
                </div>
              </div>

              <ul class="mt-4 space-y-2.5 text-xs">
                <li class="flex items-start gap-2.5">
                  <span class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <AppIcon name="check" :size="10" :stroke-width="2.4" />
                  </span>
                  <span class="flex-1 leading-relaxed text-ink-2">二年级以上全日制本科</span>
                  <span class="shrink-0 font-serif text-[11px] text-emerald-700">已满足</span>
                </li>
                <li class="flex items-start gap-2.5">
                  <span class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    <AppIcon name="check" :size="10" :stroke-width="2.4" />
                  </span>
                  <span class="flex-1 leading-relaxed text-ink-2">家庭经济困难认定</span>
                  <span class="shrink-0 font-serif text-[11px] text-emerald-700">已满足</span>
                </li>
                <li class="flex items-start gap-2.5">
                  <span class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                    <AppIcon name="alert" :size="10" :stroke-width="2.4" />
                  </span>
                  <span class="flex-1 leading-relaxed text-ink-2">学业成绩排名前 30%</span>
                  <span class="shrink-0 font-serif text-[11px] text-amber-700">待补充</span>
                </li>
              </ul>

              <div class="mt-5 flex items-center justify-between gap-3 border-t border-line-sub pt-3 text-[10px] text-faint">
                <span>逐条引用政策原文</span>
                <span>示意预览 · 真实结果按填写情况计算</span>
              </div>
            </div>
            <span class="preview-float hidden sm:inline-flex">
              <span class="flex h-5 w-5 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <AppIcon name="book" :size="11" />
              </span>
              每条结论可回到原文
            </span>
          </aside>
        </div>
      </div>
    </section>

    <!-- 数据带 -->
    <section v-if="totals" class="mx-auto max-w-6xl px-6">
      <div class="stats-band grid grid-cols-2 lg:grid-cols-4">
        <div v-for="(item, index) in statItems" :key="item.key" class="stat-cell">
          <div class="stat-index">{{ String(index + 1).padStart(2, '0') }}</div>
          <div class="stat-value">{{ display[item.key] }}</div>
          <div class="stat-label">{{ item.label }}</div>
          <div class="stat-hint">{{ item.hint }}</div>
        </div>
      </div>
    </section>

    <!-- 覆盖场景 -->
    <section class="mx-auto mt-8 max-w-6xl px-6">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-b border-line-sub pb-8">
        <span class="mr-1 font-serif text-[11px] font-semibold tracking-[0.18em] text-gold-700">覆盖场景</span>
        <span
          v-for="tag in sceneTags"
          :key="tag"
          class="rounded-md border border-line bg-surface px-2.5 py-1 text-[11.5px] text-ink-2"
        >
          {{ tag }}
        </span>
      </div>
    </section>

    <!-- 国赛 AI 能力 -->
    <section class="mx-auto mt-20 max-w-6xl px-6">
      <div class="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div class="max-w-2xl">
          <span class="eyebrow">国赛新增 · 运行期 AI</span>
          <h2 class="mt-4 font-serif text-3xl leading-tight font-bold text-ink sm:text-4xl">
            AI 负责查证，引擎负责结论。
          </h2>
          <p class="mt-4 text-sm leading-relaxed text-ink-2">
            AI 不是外挂一个聊天框：Agent 编排 5 个工具，RAG 本地双路检索，OCR / 语音多模态输入，MCP 对外开放；资格结论始终由确定性引擎给出。
            <span class="text-faint">在线演示版里的顾问对话为 2026-12-24 真实运行录制回放。</span>
          </p>
        </div>
        <RouterLink to="/advisor" class="btn-secondary shrink-0 px-4 py-2.5 text-sm">
          <AppIcon name="sparkles" :size="15" />
          打开 AI 顾问
        </RouterLink>
      </div>
      <div class="mt-8 grid gap-4 sm:grid-cols-2">
        <article
          v-for="(cap, index) in aiCapabilities"
          :key="cap.title"
          class="feature-card p-6"
          :style="{ '--i': index }"
        >
          <div class="flex items-start justify-between gap-3">
            <span class="icon-tile">
              <AppIcon :name="cap.icon" :size="18" />
            </span>
            <span class="numeral text-xs text-gold-600/75">0{{ index + 1 }}</span>
          </div>
          <h3 class="mt-5 font-serif text-lg font-bold text-ink">{{ cap.title }}</h3>
          <p class="mt-2 text-sm leading-relaxed text-ink-2">{{ cap.desc }}</p>
          <RouterLink
            :to="cap.to"
            class="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-brand-700 transition-all hover:gap-2"
          >
            {{ cap.link }}
            <AppIcon name="arrow-right" :size="12" />
          </RouterLink>
        </article>
      </div>
    </section>

    <!-- 六步链路 -->
    <section class="mx-auto mt-20 max-w-6xl px-6">
      <div class="flex items-end justify-between gap-4">
        <div>
          <span class="eyebrow">一条链路的六步</span>
          <h2 class="mt-4 font-serif text-3xl leading-tight font-bold text-ink sm:text-4xl">
            从原文入库，到结论有据。
          </h2>
        </div>
        <span class="hidden font-serif text-[11px] tracking-[0.22em] text-faint sm:block">SIX STEPS</span>
      </div>
      <ol class="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        <li
          v-for="(step, index) in steps"
          :key="step.no"
          class="stagger-item border-t border-line-2 pt-5"
          :style="{ '--i': index }"
        >
          <div class="flex items-baseline justify-between">
            <span class="numeral text-sm font-semibold text-gold-700">{{ step.no }}</span>
            <span class="h-1.5 w-1.5 rounded-full bg-gold-400/70" />
          </div>
          <h3 class="mt-3 font-serif text-lg font-bold text-ink">{{ step.title }}</h3>
          <p class="mt-2 text-sm leading-relaxed text-ink-2">{{ step.desc }}</p>
        </li>
      </ol>
    </section>

    <!-- 双栏 CTA：政策雷达（深色） + 申报日历（纸面） -->
    <section class="mx-auto mt-20 max-w-6xl px-6">
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="ink-panel isolate overflow-hidden p-7 sm:p-9">
          <span class="eyebrow eyebrow-light">第一次来？</span>
          <h2 class="mt-4 font-serif text-2xl leading-snug font-bold text-white">
            先填一次个人情况，<br />一次看 32 份政策。
          </h2>
          <p class="mt-4 text-sm leading-[1.9] text-white/65">
            {{ totals?.policies ?? 32 }} 份政策里共有 {{ totals?.fields ?? 332 }} 个表单字段、285 种写法，一份份填不现实。政策雷达只问 26 项共性信息，把这些字段映射到每份政策自己的写法上，一次给出「初筛适合 / 差几项 / 信息不够 / 不符」四层结论 —— 判定只说明「画像覆盖的硬性条件」，不代替学校或主管部门审核。
          </p>
          <RouterLink to="/radar" class="btn-light mt-7 px-5 py-2.5 text-sm">
            <AppIcon name="radar" :size="15" />
            打开政策雷达
            <AppIcon name="arrow-right" :size="14" />
          </RouterLink>
          <span
            class="pointer-events-none absolute -right-3 -bottom-8 -z-10 font-serif text-[11rem] leading-none text-white/[0.04] select-none"
            aria-hidden="true"
          >
            查
          </span>
        </div>
        <div class="paper-card isolate overflow-hidden p-7 sm:p-9">
          <span class="eyebrow">时间线</span>
          <h2 class="mt-4 font-serif text-2xl leading-snug font-bold text-ink">
            判定之外，还差一问：<br />什么时候申？
          </h2>
          <p class="mt-4 text-sm leading-[1.9] text-ink-2">
            奖助学金不是全年都能申请。把 {{ totals?.policies ?? 32 }} 份政策里的时间节点按月份摊开，一眼看到哪几个月该准备材料、哪几个月只剩等结果 —— 全部规则解析，可回到原文核对。
          </p>
          <RouterLink to="/calendar" class="btn-secondary mt-7 px-5 py-2.5 text-sm">
            <AppIcon name="calendar" :size="15" />
            打开申报日历
            <AppIcon name="arrow-right" :size="14" />
          </RouterLink>
          <span
            class="pointer-events-none absolute -right-3 -bottom-8 -z-10 font-serif text-[11rem] leading-none text-ink/[0.035] select-none dark:text-white/[0.03]"
            aria-hidden="true"
          >
            历
          </span>
        </div>
      </div>
    </section>

    <!-- 技术底座 -->
    <section class="mx-auto mt-8 max-w-6xl px-6 pb-20">
      <div class="paper-card flex flex-col gap-6 p-7 sm:p-8 lg:flex-row lg:items-start lg:justify-between">
        <div class="max-w-3xl">
          <span class="eyebrow">技术底座</span>
          <h2 class="mt-4 font-serif text-xl font-bold text-ink">
            建库期用大模型抽取，运行期各司其职
          </h2>
          <p class="mt-3 text-sm leading-[1.85] text-ink-2">
            政策解析是最难的一步，交给 DeepSeek：一次调用把原文抽成条件树，抽取请求与响应全部留档在
            <code class="mx-1 rounded bg-surface-3 px-1.5 py-0.5 text-xs">docs/ai-log</code>
            ，可审计、可复现。运行期，AI 顾问（DeepSeek + 5 个工具）负责理解问题、检索原文、追问补充，RAG 用本地 bge-small-zh 向量，OCR 用本地 tesseract；而资格结论永远回到本地规则引擎 —— 判定不联网、不消耗 token、结果稳定可复现。
          </p>
        </div>
        <div class="flex shrink-0 flex-wrap gap-2 lg:max-w-[15rem] lg:justify-end">
          <span
            v-for="stack in stacks"
            :key="stack"
            class="rounded-md border border-line-sub bg-surface-2 px-2.5 py-1 text-[11px] text-muted"
          >
            {{ stack }}
          </span>
        </div>
      </div>
    </section>
  </div>
</template>
