<script setup lang="ts">
/**
 * AI 政策顾问页。
 *
 * 页面只做三件事：把用户的话送出去、把 Agent 的事件流渲染出来、把判定卡片摆到显眼位置。
 * 所有资格结论都来自后端 matcher.evaluate（VerdictPayload），这里不参与任何判定。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';

import ToolCallCard from '@/components/ToolCallCard.vue';
import { isStaticMode } from '@/lib/api';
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

onMounted(() => {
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
      <div class="min-w-0">
        <h1 class="text-xl font-semibold tracking-tight">AI 政策顾问</h1>
        <p class="mt-1 text-sm text-muted">
          AI 负责听懂你的情况并追问；<span class="font-medium text-ink-2">能不能申，永远由确定性引擎算</span>，每条结论都能回到原文。
        </p>
      </div>
      <button
        v-if="turns.length > 0"
        type="button"
        class="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted transition hover:border-rose-200 hover:text-rose-600"
        @click="clearAll"
      >
        清空对话
      </button>
    </header>

    <div
      v-if="isStaticMode"
      class="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200"
    >
      当前是在线演示版（纯静态、无后端），AI 对话需要服务端版；判定、雷达、日历等确定性功能不受影响。
      <RouterLink to="/policies" class="ml-1 font-medium underline">去政策库 →</RouterLink>
    </div>

    <div
      ref="scroller"
      class="min-h-[24rem] flex-1 space-y-4 overflow-y-auto rounded-2xl border border-line bg-surface-2/50 p-4"
    >
      <div v-if="turns.length === 0" class="py-10 text-center">
        <p class="text-sm text-muted">描述你的情况，或者直接问一份政策。</p>
        <div class="mt-4 flex flex-wrap justify-center gap-2">
          <button
            v-for="example in examples"
            :key="example"
            type="button"
            class="max-w-full rounded-full border border-line bg-surface px-3 py-1.5 text-left text-xs text-ink-2 transition hover:border-brand-300 hover:text-brand-700"
            @click="send(example)"
          >
            {{ example }}
          </button>
        </div>
      </div>

      <template v-for="turn in turns" :key="turn.id">
        <div v-if="turn.role === 'user'" class="flex justify-end">
          <div class="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-brand-600 px-4 py-2.5 text-sm text-on-brand">
            {{ turn.content }}
          </div>
        </div>

        <div v-else class="space-y-2">
          <div v-if="turn.tools.length > 0" class="space-y-1.5">
            <ToolCallCard
              v-for="entry in turn.tools"
              :key="entry.call.id"
              :call="entry.call"
              :result="entry.result"
            />
          </div>

          <div
            v-if="turn.verdict"
            class="rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2.5 text-xs dark:border-brand-900/60 dark:bg-brand-950/20"
          >
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-on-brand">确定性判定</span>
              <span class="font-medium text-ink">{{ turn.verdict.policyTitle }}</span>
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
            class="max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-bl-sm border border-line bg-surface px-4 py-2.5 text-sm leading-relaxed text-ink-2"
          >
            {{ turn.content }}<span
              v-if="turn.streaming"
              class="ml-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-brand-500 align-middle"
            />
            <span v-if="!turn.content && turn.status" class="text-muted">{{ turn.status }}</span>
          </div>

          <p
            v-if="turn.error"
            class="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/20 dark:text-rose-300"
          >
            {{ turn.error }}
          </p>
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
        🎤
      </button>
      <textarea
        v-model="input"
        rows="2"
        :disabled="busy || isStaticMode"
        placeholder="例如：我是大二本科生，家里务农，年收入 3 万，能申请助学金吗？"
        class="min-h-[3rem] flex-1 resize-y rounded-xl border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-brand-400 focus:outline-none disabled:opacity-60"
        @keydown="onKeydown"
      />
      <button v-if="busy" type="button" class="h-10 shrink-0 rounded-xl border border-line bg-surface px-4 text-sm text-ink-2 transition hover:border-rose-200 hover:text-rose-600" @click="stop">
        停止
      </button>
      <button
        v-else
        type="button"
        :disabled="!canSend"
        class="h-10 shrink-0 rounded-xl bg-brand-600 px-4 text-sm font-medium text-on-brand transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        @click="send()"
      >
        发送
      </button>
    </div>
    <p class="mt-2 text-[11px] text-muted">Enter 发送 · Shift+Enter 换行 · 填写内容不保存 · 结论供参考，最终以学校 / 主管部门审核为准</p>
  </div>
</template>
