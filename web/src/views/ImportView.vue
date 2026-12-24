<script setup lang="ts">
/**
 * 政策截图识别页：上传一张政策截图 → OCR 出文本 → 直接丢给 AI 顾问提问。
 *
 * 这是多模态的「图像」入口。识别在服务端本地完成（tesseract 中文模型），
 * 不走付费视觉 API，演示时断网也能跑。
 */
import { onBeforeUnmount, ref } from 'vue';
import { useRouter } from 'vue-router';

import { isStaticMode } from '@/lib/api';
import ocrDemoImage from '@/assets/ocr-demo-policy.png';
import { OCR_SAMPLE } from '@/data/ocr-sample';

const router = useRouter();
const fileInput = ref<HTMLInputElement | null>(null);
const file = ref<File | null>(null);
const previewUrl = ref('');
const text = ref('');
const chars = ref(0);
const confidence = ref(0);
const busy = ref(false);
const error = ref('');
const copied = ref(false);

function pick(): void {
  fileInput.value?.click();
}

function onFile(event: Event): void {
  const target = event.target as HTMLInputElement;
  const selected = target.files?.[0];
  if (!selected) return;
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  file.value = selected;
  previewUrl.value = URL.createObjectURL(selected);
  text.value = '';
  error.value = '';
  copied.value = false;
}

async function recognize(): Promise<void> {
  if (!file.value || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    const form = new FormData();
    form.append('image', file.value);
    const res = await fetch('/api/vision/ocr', { method: 'POST', body: form });
    const payload = (await res.json()) as {
      ok: boolean;
      data?: { text: string; chars: number; confidence: number };
      error?: string;
    };
    if (!res.ok || !payload.ok || !payload.data) throw new Error(payload.error ?? '识别失败');
    text.value = payload.data.text;
    chars.value = payload.data.chars;
    confidence.value = payload.data.confidence;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause);
  } finally {
    busy.value = false;
  }
}

async function copyText(): Promise<void> {
  try {
    await navigator.clipboard.writeText(text.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 1500);
  } catch {
    error.value = '复制失败，请手动选择文本';
  }
}

function askAdvisor(): void {
  void router.push({ path: '/advisor', query: { q: text.value.slice(0, 500) } });
}

onBeforeUnmount(() => {
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
});
</script>

<template>
  <div class="mx-auto max-w-3xl px-4 py-6 sm:px-6">
    <header class="mb-4">
      <h1 class="text-xl font-semibold tracking-tight">政策截图识别</h1>
      <p class="mt-1 text-sm text-muted">
        拍一张政策公告/截图，本地 OCR 出文字，再交给 AI 顾问判定。<span class="text-ink-2">识别在本机完成，不走付费视觉 API。</span>
      </p>
    </header>

    <div
      v-if="isStaticMode"
      class="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200"
    >
      当前是在线演示版（纯静态无后端），上传识别需要服务端版；下面是 2026-12-24 服务端版对示例截图的一次真实识别记录。
    </div>

    <section v-if="isStaticMode" class="mb-5 rounded-2xl border border-line bg-surface p-4">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span class="font-medium text-ink-2">在线演示版 · OCR 真实识别示例</span>
        <span>{{ OCR_SAMPLE.chars }} 字 · 置信度 {{ OCR_SAMPLE.confidence }} · {{ (OCR_SAMPLE.durationMs / 1000).toFixed(1) }} 秒</span>
      </div>
      <div class="grid gap-4 md:grid-cols-2">
        <img :src="ocrDemoImage" :alt="OCR_SAMPLE.title" class="w-full rounded-lg border border-line" />
        <div class="min-w-0">
          <p class="text-xs text-muted">tesseract.js 中文模型在本机识别，原文照录（未做人工校对）：</p>
          <pre class="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-ink-2">{{ OCR_SAMPLE.text }}</pre>
        </div>
      </div>
    </section>

    <div
      class="rounded-2xl border border-dashed border-line-2 bg-surface-2/50 p-6 text-center transition hover:border-brand-300"
      :class="isStaticMode ? 'opacity-60' : 'cursor-pointer'"
      @click="!isStaticMode && pick()"
    >
      <input ref="fileInput" type="file" accept="image/*" class="hidden" :disabled="isStaticMode" @change="onFile" />
      <img v-if="previewUrl" :src="previewUrl" alt="待识别截图" class="mx-auto max-h-56 rounded-lg border border-line" />
      <p v-else class="text-sm text-muted">点击选择政策截图（PNG / JPG / WEBP，≤5MB）</p>
      <p v-if="file" class="mt-2 text-xs text-muted">{{ file.name }}</p>
    </div>

    <div class="mt-3 flex flex-wrap gap-2">
      <button
        type="button"
        :disabled="!file || busy || isStaticMode"
        class="rounded-xl bg-brand-600 px-4 py-2 text-sm font-medium text-on-brand transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        @click="recognize"
      >
        {{ busy ? '识别中（首次约 10 秒）…' : '开始识别' }}
      </button>
      <button
        v-if="text"
        type="button"
        class="rounded-xl border border-line bg-surface px-4 py-2 text-sm text-ink-2 transition hover:border-brand-300 hover:text-brand-700"
        @click="askAdvisor"
      >
        用这段文字去问 AI 顾问
      </button>
      <button
        v-if="text"
        type="button"
        class="rounded-xl border border-line bg-surface px-4 py-2 text-sm text-ink-2 transition hover:border-brand-300 hover:text-brand-700"
        @click="copyText"
      >
        {{ copied ? '已复制' : '复制文本' }}
      </button>
    </div>

    <p v-if="error" class="mt-3 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/20 dark:text-rose-300">{{ error }}</p>

    <div v-if="text" class="mt-4 rounded-2xl border border-line bg-surface p-4">
      <div class="mb-2 flex items-center justify-between text-xs text-muted">
        <span>识别结果 · {{ chars }} 字 · 置信度 {{ confidence }}</span>
        <span>识别结果仅供检索，条款以原文为准</span>
      </div>
      <pre class="max-h-80 overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-ink-2">{{ text }}</pre>
    </div>
  </div>
</template>
