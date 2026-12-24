<script setup lang="ts">
/**
 * AI 政策顾问页。
 *
 * 页面只做三件事：把用户的话送出去、把 Agent 的事件流渲染出来、把判定卡片摆到显眼位置。
 * 所有资格结论都来自后端 matcher.evaluate（VerdictPayload），这里不参与任何判定。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import AppIcon from '@/components/AppIcon.vue';
import ToolCallCard from '@/components/ToolCallCard.vue';
import { isStaticMode } from '@/lib/api';
import { ADVISOR_REPLAY } from '@/data/advisor-replay';
import {
  streamAgentChat,
  type AgentTurnMessage,
  type ToolCallRecord,
  type ToolResultRecord,
  type VerdictPayload,
} from '@/lib/agent';

interface ToolEntry {
  call: ToolCallRecord;
  result?: ToolResultRecord;
}

interface Turn {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  tools: ToolEntry[];
  verdict?: VerdictPayload;
  status?: string;
  streaming?: boolean;
  error?: string;
}

const examples = [
  '我是大二本科生，家里务农，家庭年收入 3 万，能申请助学金吗？',
  '我想保研，需要满足哪些条件？',
  '今年还有哪些资助可以申请？什么时候截止？',
];

const route = useRoute();
const turns = ref<Turn[]>([]);
const input = ref('');
const busy = ref(false);
const scroller = ref<HTMLElement | null>(null);
let seq = 0;
let controller: AbortController | null = null;
const replayDate = ADVISOR_REPLAY.recordedAt.slice(0, 10);

// 语音输入：浏览器原生 Web Speech API（Chrome/Edge 支持中文），不引入任何依赖
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}
const supportsVoice = ref(false);
const listening = ref(false);
let recognition: SpeechRecognitionLike | null = null;

/** 静态演示版：把真实录制的 SSE 事件流还原成同一套消息/工具/判定结构 */
function loadReplay(): void {
  seq += 1;
  const userTurn: Turn = { id: seq, role: 'user', content: ADVISOR_REPLAY.question, tools: [] };
  seq += 1;
  const reply: Turn = { id: seq, role: 'assistant', content: '', tools: [] };
  for (const event of ADVISOR_REPLAY.events) {
    if (event.type === 'token') reply.content += event.text;
    else if (event.type === 'tool_call') reply.tools.push({ call: event.call });
    else if (event.type === 'tool_result') {
      const entry = reply.tools.find((item) => item.call.id === event.result.id);
      if (entry) entry.result = event.result;
    } else if (event.type === 'verdict') reply.verdict = event.payload;
  }
  turns.value = [userTurn, reply];
}

onMounted(() => {
  if (isStaticMode) {
    loadReplay();
    return;
  }
  const query = route.query.q;
  if (typeof query === 'string' && query.trim()) input.value = query.trim();
  const globalWindow = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const SpeechRecognitionCtor = globalWindow.SpeechRecognition ?? globalWindow.webkitSpeechRecognition;
  if (!SpeechRecognitionCtor) return;
  supportsVoice.value = true;
  recognition = new SpeechRecognitionCtor();
  recognition.lang = 'zh-CN';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const item = event.results[i]?.[0];
      if (item?.transcript) transcript += item.transcript;
    }
    if (transcript) input.value = transcript;
  };
  recognition.onend = () => { listening.value = false; };
  recognition.onerror = () => { listening.value = false; };
});

function toggleVoice(): void {
  if (!recognition) return;
  if (listening.value) {
    recognition.stop();
    listening.value = false;
    return;
  }
  listening.value = true;
  recognition.start();
}

const canSend = computed(() => input.value.trim().length > 0 && !busy.value && !isStaticMode);

function scrollToBottom(): void {
  void nextTick(() => {
    const el = scroller.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
}

watch(turns, scrollToBottom, { deep: true });

function stop(): void {
  controller?.abort();
  controller = null;
  busy.value = false;
  const last = turns.value[turns.value.length - 1];
  if (last?.streaming) {
    last.streaming = false;
    last.status = undefined;
  }
}

async function send(text?: string): Promise<void> {
  const content = (text ?? input.value).trim();
  if (!content || busy.value || isStaticMode) return;
  const history: AgentTurnMessage[] = turns.value
    .filter((turn) => turn.content.trim().length > 0)
    .map((turn) => ({ role: turn.role, content: turn.content }));

  input.value = '';
  busy.value = true;
  seq += 1;
  const userId = seq;
  seq += 1;
  const replyId = seq;
  turns.value.push({ id: userId, role: 'user', content, tools: [] });
  turns.value.push({ id: replyId, role: 'assistant', content: '', tools: [], streaming: true, status: '正在思考…' });

  // 注意：push 之后要从数组里取回响应式代理，直接改原对象不会触发视图更新
  const reply = turns.value[turns.value.length - 1] as Turn;
  controller = new AbortController();

  try {
    await streamAgentChat({
      messages: [...history, { role: 'user', content }],
      signal: controller.signal,
      onEvent: (event) => {
        switch (event.type) {
          case 'status':
            reply.status = event.text;
            break;
          case 'token':
            reply.content += event.text;
            break;
          case 'tool_call':
            reply.tools.push({ call: event.call });
            break;
          case 'tool_result': {
            const entry = reply.tools.find((item) => item.call.id === event.result.id);
            if (entry) entry.result = event.result;
            break;
          }
          case 'verdict':
            reply.verdict = event.payload;
            break;
          case 'error':
            reply.error = event.message;
            break;
          case 'done':
            reply.status = undefined;
            break;
        }
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes('aborted')) reply.error = message;
  } finally {
    reply.streaming = false;
    reply.status = undefined;
    busy.value = false;
    controller = null;
    scrollToBottom();
  }
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    void send();
  }
}

function clearAll(): void {
  if (busy.value) stop();
  turns.value = [];
}

onBeforeUnmount(stop);
</script>

<template>
  <div class="mx-auto flex max-w-4xl flex-col px-4 py-6 sm:px-6">
    <header class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div class="flex min-w-0 items-start gap-3">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-brand-500 text-on-brand shadow-sm dark:from-brand-500 dark:to-brand-600"
        >
          <AppIcon name="sparkles" :size="18" />
        </span>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-xl font-semibold tracking-tight">AI 政策顾问</h1>
            <span
              v-if="isStaticMode"
              class="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 text-[10px] font-medium text-brand-700 dark:border-brand-900/60 dark:bg-brand-950/30 dark:text-brand-300"
            >
              <AppIcon name="sparkles" :size="10" />
              真实运行回放
            </span>
          </div>
          <p class="mt-1 text-sm text-muted">
            AI 负责听懂你的情况并追问；<span class="font-medium text-ink-2">能不能申，永远由确定性引擎算</span>，每条结论都能回到原文。
          </p>
        </div>
      </div>
      <button
        v-if="turns.length > 0 && !isStaticMode"
        type="button"
        class="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted transition hover:border-rose-200 hover:text-rose-600"
        @click="clearAll"
      >
        清空对话
      </button>
    </header>

    <div
      v-if="isStaticMode"
      class="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200"
    >
      <AppIcon name="info" :size="16" class="mt-0.5 shrink-0" />
      <p>
        <strong class="font-semibold">在线演示版 · 真实运行回放</strong>：以下为 {{ replayDate }} 在服务端版录制的一次真实对话 ——
        本地 RAG 检索 → 读取条件 → 确定性判定 9/9 → 回答。静态版不发起模型调用；想亲手提问，请按仓库 README 在本地启动服务端版。
        <RouterLink to="/policies" class="ml-1 font-medium underline">先看确定性判定</RouterLink>
      </p>
    </div>

    <div
      ref="scroller"
      class="min-h-[24rem] flex-1 space-y-4 overflow-y-auto rounded-2xl border border-line bg-surface-2/50 p-4"
    >
      <div v-if="turns.length === 0" class="py-10 text-center">
        <span
          class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300"
        >
          <AppIcon name="sparkles" :size="22" />
        </span>
        <p class="text-sm font-medium text-ink-2">描述你的情况，或者直接问一份政策。</p>
        <p class="mt-1 text-xs text-muted">AI 会调用政策检索与逐条判定，每条结论都能回到原文</p>
        <div class="mt-5 flex flex-wrap justify-center gap-2">
          <button
            v-for="example in examples"
            :key="example"
            type="button"
            class="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 text-left text-xs text-ink-2 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:text-brand-700 hover:shadow"
            @click="send(example)"
          >
            <AppIcon name="sparkles" :size="12" class="shrink-0 text-brand-500" />
            <span>{{ example }}</span>
          </button>
        </div>
      </div>

      <template v-for="turn in turns" :key="turn.id">
        <div v-if="turn.role === 'user'" class="flex justify-end">
          <div class="anim-pop max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-brand-600 px-4 py-2.5 text-sm text-on-brand shadow-sm">
            {{ turn.content }}
          </div>
        </div>

        <div v-else class="flex items-start gap-2">
          <span
          class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-brand-500 text-on-brand shadow-sm dark:from-brand-500 dark:to-brand-600"
          >
            <AppIcon name="sparkles" :size="13" />
          </span>

          <div class="min-w-0 flex-1 space-y-2">
            <div v-if="turn.tools.length > 0" class="space-y-1.5">
              <p class="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                <AppIcon name="chart" :size="12" class="text-brand-500" />
                调用工具 · 共 {{ turn.tools.length }} 次
              </p>
              <ol class="relative ml-2.5 space-y-1.5 border-l border-line pl-4">
                <li v-for="entry in turn.tools" :key="entry.call.id" class="relative">
                  <span
                    class="absolute top-3.5 -left-[1.2rem] h-2.5 w-2.5 rounded-full ring-2 ring-surface-2"
                    :class="
                      entry.result
                        ? entry.result.ok
                          ? 'bg-emerald-500'
                          : 'bg-rose-500'
                        : 'animate-pulse bg-brand-400'
                    "
                  />
                  <ToolCallCard :call="entry.call" :result="entry.result" />
                </li>
              </ol>
            </div>

          <div
            v-if="turn.verdict"
            class="rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2.5 text-xs dark:border-brand-900/60 dark:bg-brand-950/20"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-on-brand">
                <AppIcon name="shield" :size="10" />
                确定性判定
              </span>
              <span class="font-medium text-ink">{{ turn.verdict.policyTitle }}</span>
              <RouterLink
                :to="`/policies/${turn.verdict.policyId}`"
                class="ml-auto inline-flex items-center gap-0.5 text-[11px] font-medium text-brand-700 hover:underline dark:text-brand-300"
              >
                查看政策详情与原文
                <AppIcon name="arrow-right" :size="11" />
              </RouterLink>
            </div>
            <p class="mt-1.5 text-ink-2">{{ turn.verdict.headline }}</p>
            <p class="mt-1 text-muted">
              通过 {{ turn.verdict.summary.pass }} · 不满足 {{ turn.verdict.summary.fail }} · 待补充 {{ turn.verdict.summary.unknown }}
            </p>
            <p v-if="turn.verdict.missingFields.length > 0" class="mt-1 text-amber-700 dark:text-amber-300">
              还缺：{{ turn.verdict.missingFields.slice(0, 4).join('、') }}
            </p>
          </div>

          <div
            v-if="turn.content || turn.status"
            class="max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-bl-sm border border-line bg-surface px-4 py-2.5 text-sm leading-relaxed text-ink-2 shadow-sm"
          >
            {{ turn.content }}<span
              v-if="turn.streaming"
              class="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-brand-500 align-middle"
            />
            <span v-if="!turn.content && turn.status" class="text-muted">{{ turn.status }}</span>
          </div>

          <p
            v-if="turn.error"
            class="flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/20 dark:text-rose-300"
          >
            <AppIcon name="alert" :size="13" class="mt-0.5 shrink-0" />
            <span>{{ turn.error }}</span>
          </p>
          </div>
        </div>
      </template>
    </div>

    <div class="mt-3 flex items-end gap-2">
      <button
        v-if="supportsVoice && !isStaticMode"
        type="button"
        :title="listening ? '停止语音输入' : '语音输入（普通话）'"
        :aria-label="listening ? '停止语音输入' : '语音输入'"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-base transition"
        :class="
          listening
            ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/30'
            : 'border-line bg-surface text-ink-2 hover:border-brand-300 hover:text-brand-700'
        "
        @click="toggleVoice"
      >
        <AppIcon name="mic" :size="17" />
      </button>
      <textarea
        v-model="input"
        rows="2"
        :disabled="busy || isStaticMode"
        :placeholder="isStaticMode ? '在线演示版为真实回放；交互式提问请本地运行服务端版' : '例如：我是大二本科生，家里务农，年收入 3 万，能申请助学金吗？'"
        class="min-h-[3rem] flex-1 resize-y rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-brand-400 focus:outline-none disabled:opacity-60"
        @keydown="onKeydown"
      />
      <button v-if="busy" type="button" class="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm text-ink-2 transition hover:border-rose-200 hover:text-rose-600" @click="stop">
        <AppIcon name="stop" :size="13" />
        停止
      </button>
      <button
        v-else
        type="button"
        :disabled="!canSend"
        class="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-medium text-on-brand shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        @click="send()"
      >
        <AppIcon name="send" :size="14" />
        发送
      </button>
    </div>
    <p v-if="isStaticMode" class="mt-2 text-[11px] text-muted">回放录制于 {{ replayDate }} · 静态版不访问后端、不调用模型 · 工具输出与判定结果均为真实运行时数据</p>
    <p v-else class="mt-2 text-[11px] text-muted">Enter 发送 · Shift+Enter 换行 · 填写内容不保存 · 结论供参考，最终以学校 / 主管部门审核为准</p>
  </div>
</template>
