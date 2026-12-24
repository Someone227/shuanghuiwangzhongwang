<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import AppIcon from '@/components/AppIcon.vue';
import { isStaticMode } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import { currentUser, isLoggedIn, logout, restoreSession } from '@/lib/auth';

type Status = 'checking' | 'ok' | 'down';

const apiStatus = ref<Status>('checking');

const statusText: Record<Status, string> = {
  checking: '检查中…',
  ok: '后端已连接',
  down: '后端未连接',
};

const statusDot: Record<Status, string> = {
  checking: 'bg-line-2',
  ok: 'bg-emerald-500',
  down: 'bg-red-400',
};

const { mode: themeMode, toggleTheme } = useTheme();

const initial = computed(() => (currentUser.value?.displayName || currentUser.value?.username || '?').slice(0, 1).toUpperCase());

const route = useRoute();
const router = useRouter();

// 首页不显示返回键；其余页面左上角常驻
const showBack = computed(() => route.path !== '/');

function goBack(): void {
  const state = window.history.state as { back?: string | null } | null;
  if (!state || typeof state.back !== 'string') {
    // 没有站内上一页（如直接从外部链接打开），回首页而不是退出站点
    void router.push('/');
    return;
  }
  router.back();
}

async function handleLogout(): Promise<void> {
  await logout();
}

onMounted(async () => {
  // 静态演示版没有后端，健康检查直接算通过
  if (isStaticMode) {
    apiStatus.value = 'ok';
    return;
  }
  // 用本地令牌确认登录态，避免刷新后顶栏闪一下「未登录」
  void restoreSession();
  try {
    const res = await fetch('/api/health');
    apiStatus.value = res.ok ? 'ok' : 'down';
  } catch {
    apiStatus.value = 'down';
  }
});
</script>

<template>
  <div class="app-shell min-h-full flex flex-col">
    <header class="sticky top-0 z-10 border-b border-line bg-surface/85 backdrop-blur">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3">
        <div class="flex items-center gap-3">
          <button
            v-if="showBack"
            type="button"
            title="返回上一页"
            aria-label="返回上一页"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-muted transition hover:border-line-2 hover:bg-surface-2 hover:text-ink"
            @click="goBack"
          >
            <AppIcon name="arrow-left" :size="16" />
          </button>

          <RouterLink to="/" class="flex items-center gap-3">
            <span class="brand-seal flex h-9 w-9 items-center justify-center text-lg font-bold">申</span>
            <span class="leading-tight">
              <span class="block font-serif text-base font-semibold tracking-tight">能申吗</span>
              <span class="block text-xs text-muted">政策资格匹配器</span>
            </span>
          </RouterLink>
        </div>

        <div class="flex items-center gap-2">
          <div
            class="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-ink-2 min-[440px]:flex"
          >
            <span class="h-1.5 w-1.5 rounded-full" :class="isStaticMode ? 'bg-emerald-500' : statusDot[apiStatus]" />
            {{ isStaticMode ? '在线演示版' : statusText[apiStatus] }}
          </div>

          <RouterLink
            to="/advisor"
            class="hidden items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium transition sm:inline-flex"
            :class="
              route.path.startsWith('/advisor')
                ? 'border-brand-300 bg-brand-50 text-brand-700'
                : 'border-line bg-surface text-ink-2 hover:border-brand-300 hover:text-brand-700'
            "
          >
            <AppIcon name="sparkles" :size="13" />
            AI 顾问
            <span
              v-if="isStaticMode"
              class="rounded-full bg-brand-100 px-1.5 py-0.5 text-[10px] leading-none text-brand-700"
            >
              回放
            </span>
          </RouterLink>

          <RouterLink
            to="/radar"
            class="hidden items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium transition sm:inline-flex"
            :class="
              route.path.startsWith('/radar')
                ? 'border-brand-300 bg-brand-50 text-brand-700'
                : 'border-line bg-surface text-ink-2 hover:border-brand-300 hover:text-brand-700'
            "
          >
            <AppIcon name="radar" :size="13" />
            政策雷达
          </RouterLink>

          <RouterLink
            to="/calendar"
            class="hidden items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium transition lg:inline-flex"
            :class="
              route.path.startsWith('/calendar')
                ? 'border-brand-300 bg-brand-50 text-brand-700'
                : 'border-line bg-surface text-ink-2 hover:border-brand-300 hover:text-brand-700'
            "
          >
            <AppIcon name="calendar" :size="13" />
            申报日历
          </RouterLink>

          <RouterLink
            to="/applications"
            class="hidden items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium transition lg:inline-flex"
            :class="
              route.path.startsWith('/applications')
                ? 'border-brand-300 bg-brand-50 text-brand-700'
                : 'border-line bg-surface text-ink-2 hover:border-brand-300 hover:text-brand-700'
            "
          >
            <AppIcon name="clipboard" :size="13" />
            我的申请
          </RouterLink>

          <RouterLink
            to="/policies"
            class="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-4 py-1.5 text-xs font-medium text-on-brand transition hover:bg-brand-700"
          >
            <AppIcon name="search" :size="13" />
            开始匹配
          </RouterLink>

          <template v-if="isLoggedIn && currentUser">
            <RouterLink
              to="/account"
              class="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 text-xs text-ink-2 transition hover:border-brand-300 hover:text-brand-700"
            >
              <span class="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-on-brand">
                {{ initial }}
              </span>
              <span class="max-w-[7rem] truncate">{{ currentUser.displayName }}</span>
            </RouterLink>
            <button
              type="button"
              class="rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted transition hover:border-rose-200 hover:text-rose-600"
              @click="handleLogout"
            >
              退出
            </button>
          </template>
          <RouterLink
            v-else-if="!isStaticMode"
            to="/login"
            class="inline-flex items-center gap-1.5 rounded-full bg-invert dark:bg-surface-3 px-4 py-1.5 text-xs font-medium text-on-brand dark:text-ink transition hover:bg-brand-600"
          >
            <AppIcon name="user" :size="13" />
            登录 / 注册
          </RouterLink>

          <button
            type="button"
            :title="themeMode === 'dark' ? '切换到浅色模式' : '切换到深色模式'"
            :aria-label="themeMode === 'dark' ? '切换到浅色模式' : '切换到深色模式'"
            class="flex h-8 w-8 items-center justify-center rounded-full border border-line-2 bg-surface text-muted transition hover:border-brand-300 hover:bg-surface-2 hover:text-brand-700"
            @click="toggleTheme"
          >
            <AppIcon v-if="themeMode === 'dark'" name="sun" :size="16" />
            <AppIcon v-else name="moon" :size="16" />
          </button>
        </div>
      </div>
    </header>

    <main class="flex-1">
      <RouterView v-slot="{ Component, route: current }">
        <Transition name="page" mode="out-in">
          <component :is="Component" :key="current.path" />
        </Transition>
      </RouterView>
    </main>

    <footer class="border-t border-line bg-surface">
      <div
        class="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-6 py-4 text-xs text-muted sm:flex-row"
      >
        <span>能申吗 · 第九届传智杯 AI-WEB 赛道参赛作品</span>
        <span>Vue 3 · Vite · Tailwind · Express · DeepSeek</span>
      </div>
    </footer>
  </div>
</template>
