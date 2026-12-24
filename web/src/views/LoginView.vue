<script setup lang="ts">
/**
 * 登录 / 注册页。
 *
 * 演示账号（demo / NengShenMa2026）公开写在这里和 README 里，
 * 老师在任何一台电脑上打开网站都能直接登录查验。
 */
import { computed, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';

import AppIcon from '@/components/AppIcon.vue';
import { login, register } from '@/lib/auth';

const route = useRoute();
const router = useRouter();

const DEMO_ACCOUNT = { username: 'demo', password: 'NengShenMa2026' };

const mode = ref<'login' | 'register'>('login');
const username = ref('');
const password = ref('');
const confirmPassword = ref('');
const displayName = ref('');
const error = ref('');
const submitting = ref(false);

const isRegister = computed(() => mode.value === 'register');
const submitLabel = computed(() => (isRegister.value ? '注册并登录' : '登录'));

function switchMode(next: 'login' | 'register'): void {
  mode.value = next;
  error.value = '';
}

function fillDemo(): void {
  mode.value = 'login';
  username.value = DEMO_ACCOUNT.username;
  password.value = DEMO_ACCOUNT.password;
  error.value = '';
}

async function submit(): Promise<void> {
  if (submitting.value) return;
  error.value = '';
  const name = username.value.trim();
  if (!name || !password.value) {
    error.value = '请填写账号和密码';
    return;
  }
  if (isRegister.value && password.value !== confirmPassword.value) {
    error.value = '两次输入的密码不一致';
    return;
  }
  submitting.value = true;
  try {
    if (isRegister.value) {
      await register({ username: name, password: password.value, displayName: displayName.value.trim() || undefined });
    } else {
      await login(name, password.value);
    }
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/policies';
    await router.replace(redirect);
  } catch (err) {
    error.value = err instanceof Error ? err.message : '操作失败，请重试';
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-5xl px-6 py-12 sm:py-16">
    <div class="grid overflow-hidden rounded-2xl border border-line shadow-paper md:grid-cols-[1.02fr_1fr]">
      <!-- 品牌面板 -->
      <aside class="ink-panel hidden flex-col justify-between !rounded-none !border-0 p-10 md:flex">
        <div>
          <p class="eyebrow-light">能申吗 · 账号</p>
          <h1 class="mt-4 font-serif text-3xl font-semibold leading-tight tracking-tight">
            把每一次判定，<br />都收进你的办理台账。
          </h1>
          <p class="mt-4 max-w-sm text-sm leading-relaxed text-[#f5eedd]/70">
            登录后，判定记录、材料清单与申报节点跟着你走；不登录，也可以先逛政策库、跑一次匹配。
          </p>
        </div>
        <ul class="relative z-10 mt-10 space-y-3 text-sm text-[#f5eedd]/80">
          <li class="flex items-center gap-2.5">
            <AppIcon name="book" :size="15" class="text-gold-300" />
            32 份国家级学生资助政策，原文逐条可查
          </li>
          <li class="flex items-center gap-2.5">
            <AppIcon name="shield" :size="15" class="text-gold-300" />
            判定由确定性引擎给出，AI 只负责查证
          </li>
          <li class="flex items-center gap-2.5">
            <AppIcon name="clipboard" :size="15" class="text-gold-300" />
            材料清单与时间节点，直接进办理台账
          </li>
        </ul>
        <span
          class="pointer-events-none absolute -bottom-10 -right-4 font-serif text-[12rem] leading-none text-gold-600/15"
          style="z-index: 0"
          aria-hidden="true"
          >申</span
        >
      </aside>

      <!-- 表单面板 -->
      <div class="bg-surface p-7 sm:p-9">
        <p class="eyebrow">账号 · 数据与记录</p>
        <h2 class="mt-2 font-serif text-2xl font-semibold tracking-tight text-ink">
          {{ isRegister ? '创建一个账号' : '欢迎回来' }}
        </h2>
        <p class="mt-1.5 text-sm text-muted">
          {{ isRegister ? '注册后即可保存判定记录与办理进度。' : '登录后继续你的判定与办理记录。' }}
        </p>

        <div class="mt-6 flex rounded-xl bg-surface-3 p-1">
          <button
            type="button"
            class="flex-1 rounded-lg px-3 py-1.5 text-sm transition"
            :class="!isRegister ? 'bg-surface font-medium text-ink shadow-sm dark:bg-brand-50 dark:text-brand-700' : 'text-muted'"
            @click="switchMode('login')"
          >
            登录
          </button>
          <button
            type="button"
            class="flex-1 rounded-lg px-3 py-1.5 text-sm transition"
            :class="isRegister ? 'bg-surface font-medium text-ink shadow-sm dark:bg-brand-50 dark:text-brand-700' : 'text-muted'"
            @click="switchMode('register')"
          >
            注册
          </button>
        </div>

        <form class="mt-5 space-y-4" @submit.prevent="submit">
          <label class="block">
            <span class="text-sm font-medium text-ink-2">账号</span>
            <input
              v-model="username"
              type="text"
              autocomplete="username"
              placeholder="3–20 位字母、数字或下划线"
              class="mt-1 w-full rounded-lg border border-line-2 px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </label>

          <label v-if="isRegister" class="block">
            <span class="text-sm font-medium text-ink-2">昵称<span class="ml-1 text-xs font-normal text-faint">可选</span></span>
            <input
              v-model="displayName"
              type="text"
              placeholder="例如：张同学"
              class="mt-1 w-full rounded-lg border border-line-2 px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </label>

          <label class="block">
            <span class="text-sm font-medium text-ink-2">密码</span>
            <input
              v-model="password"
              type="password"
              :autocomplete="isRegister ? 'new-password' : 'current-password'"
              placeholder="至少 6 位"
              class="mt-1 w-full rounded-lg border border-line-2 px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </label>

          <label v-if="isRegister" class="block">
            <span class="text-sm font-medium text-ink-2">确认密码</span>
            <input
              v-model="confirmPassword"
              type="password"
              autocomplete="new-password"
              placeholder="再输入一次"
              class="mt-1 w-full rounded-lg border border-line-2 px-3 py-2 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
            />
          </label>

          <p v-if="error" class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{{ error }}</p>

          <button
            type="submit"
            :disabled="submitting"
            class="btn-primary w-full !py-2.5 disabled:opacity-60"
          >
            {{ submitting ? '处理中…' : submitLabel }}
          </button>
        </form>

        <div class="mt-5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-faint">
          <span>演示账号 <span class="font-mono text-muted">{{ DEMO_ACCOUNT.username }}</span> / <span class="font-mono text-muted">{{ DEMO_ACCOUNT.password }}</span></span>
          <button type="button" class="font-medium text-brand-600 transition hover:underline" @click="fillDemo">一键填入</button>
        </div>

        <p class="mt-4 border-t border-line-sub pt-4 text-center text-xs text-faint">
          <RouterLink to="/policies" class="transition hover:text-brand-600">不登录，先去逛逛政策库 →</RouterLink>
        </p>
      </div>
    </div>
  </div>
</template>