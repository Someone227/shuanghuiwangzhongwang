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
  ok: '服务正常',
  down: '服务离线',
};

const statusDot: Record<Status, string> = {
  checking: 'bg-line-2',
  ok: 'bg-emerald-500',
  down: 'bg-red-400',
};

const roleDot = computed(() => (isStaticMode ? 'bg-emerald-500' : statusDot[apiStatus.value]));
const roleText = computed(() => (isStaticMode ? '在线演示' : statusText[apiStatus.value]));

const { mode: themeMode, toggleTheme } = useTheme();

const initial = computed(() => (currentUser.value?.displayName || currentUser.value?.username || '?').slice(0, 1).toUpperCase());

const route = useRoute();
const router = useRouter();

const navItems = [
  { to: '/advisor', label: 'AI 顾问', icon: 'sparkles', badge: '回放' },
  { to: '/radar', label: '政策雷达', icon: 'radar' },
  { to: '/calendar', label: '申报日历', icon: 'calendar' },
  { to: '/applications', label: '我的申请', icon: 'clipboard' },
] as const;

const mobileNavItems = [
  ...navItems,
  { to: '/policies', label: '开始匹配', icon: 'search' },
] as const;

function isActive(to: string): boolean {
  return route.path.startsWith(to);
}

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
  <div class="app-shell flex min-h-full flex-col">
    <header class="site-header sticky top-0 z-30">
      <div class="site-topline" aria-hidden="true" />
      <div class="mx-auto flex h-[4.25rem] max-w-6xl items-center justify-between gap-4 px-5 sm:px-6">
        <div class="flex min-w-0 items-center gap-2.5">
          <button
            v-if="showBack"
            type="button"
            title="返回上一页"
            aria-label="返回上一页"
            class="icon-button shrink-0"
            @click="goBack"
          >
            <AppIcon name="arrow-left" :size="16" />
          </button>

          <RouterLink to="/" class="flex shrink-0 items-center gap-3">
            <span class="brand-seal flex h-9 w-9 items-center justify-center rounded-lg text-lg font-bold">申</span>
            <span class="leading-tight">
              <span class="block font-serif text-[1.05rem] font-bold tracking-[0.08em] text-ink">能申吗</span>
              <span class="mt-0.5 block text-[10px] tracking-[0.18em] text-faint">政策资格匹配器</span>
            </span>
          </RouterLink>
        </div>

        <nav class="nav-rail hidden xl:flex" aria-label="主导航">
          <RouterLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            class="nav-link"
            :class="{ 'nav-link-active': isActive(item.to) }"
          >
            <AppIcon :name="item.icon" :size="14" />
            {{ item.label }}
            <span v-if="'badge' in item && isStaticMode" class="nav-badge">{{ item.badge }}</span>
          </RouterLink>
        </nav>

        <div class="flex shrink-0 items-center gap-2">
          <div
            class="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[11px] text-ink-2 min-[1380px]:flex"
          >
            <span class="h-1.5 w-1.5 rounded-full" :class="roleDot" />
            {{ roleText }}
          </div>

          <RouterLink to="/policies" class="btn-primary hidden px-4 py-2 text-xs sm:inline-flex">
            <AppIcon name="search" :size="13" />
            开始匹配
          </RouterLink>

          <template v-if="isLoggedIn && currentUser">
            <RouterLink
              to="/account"
              class="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-1 text-xs text-ink-2 transition hover:border-brand-300 hover:text-brand-700 sm:pr-3"
            >
              <span class="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-on-brand">
                {{ initial }}
              </span>
              <span class="hidden max-w-[7rem] truncate sm:inline">{{ currentUser.displayName }}</span>
            </RouterLink>
            <button
              type="button"
              class="hidden rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted transition hover:border-rose-200 hover:text-rose-600 sm:inline-flex"
              @click="handleLogout"
            >
              退出
            </button>
          </template>
          <RouterLink
            v-else-if="!isStaticMode"
            to="/login"
            class="btn-secondary px-3 py-2 text-xs sm:px-4"
          >
            <AppIcon name="user" :size="13" />
            <span class="hidden sm:inline">登录 / 注册</span>
          </RouterLink>

          <button
            type="button"
            :title="themeMode === 'dark' ? '切换到浅色模式' : '切换到深色模式'"
            :aria-label="themeMode === 'dark' ? '切换到浅色模式' : '切换到深色模式'"
            class="icon-button"
            @click="toggleTheme"
          >
            <AppIcon v-if="themeMode === 'dark'" name="sun" :size="16" />
            <AppIcon v-else name="moon" :size="16" />
          </button>
        </div>
      </div>

      <nav class="mobile-nav xl:hidden" aria-label="移动端导航">
        <RouterLink
          v-for="item in mobileNavItems"
          :key="item.to"
          :to="item.to"
          class="mobile-nav-link"
          :class="{ 'mobile-nav-link-active': isActive(item.to) }"
        >
          <AppIcon :name="item.icon" :size="13" />
          {{ item.label }}
          <span v-if="'badge' in item && isStaticMode" class="nav-badge">{{ item.badge }}</span>
        </RouterLink>
      </nav>
    </header>

    <main class="flex-1">
      <RouterView v-slot="{ Component, route: current }">
        <Transition name="page" mode="out-in">
          <component :is="Component" :key="current.path" />
        </Transition>
      </RouterView>
    </main>

    <footer class="site-footer">
      <div class="mx-auto grid max-w-6xl gap-10 px-6 py-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
        <div>
          <div class="flex items-center gap-3">
            <span class="brand-seal flex h-9 w-9 items-center justify-center rounded-lg text-lg font-bold">申</span>
            <span class="leading-tight">
              <span class="block font-serif text-[1.05rem] font-bold tracking-[0.08em] text-white">能申吗</span>
              <span class="mt-0.5 block text-[10px] tracking-[0.18em] text-white/45">政策资格匹配器</span>
            </span>
          </div>
          <p class="mt-4 max-w-sm text-sm leading-relaxed text-white/55">
            把国家级学生资助政策拆成可判定的条件，让每个学生知道自己能申什么、还差什么、什么时候申。
          </p>
          <p class="mt-4 font-serif text-[11px] tracking-[0.18em] text-gold-300/65">第九届传智杯 · AI-WEB 赛道</p>
        </div>
        <div>
          <p class="footer-title">探索</p>
          <ul class="mt-4 space-y-2.5">
            <li><RouterLink class="footer-link" to="/advisor">AI 顾问</RouterLink></li>
            <li><RouterLink class="footer-link" to="/policies">政策库 · 开始匹配</RouterLink></li>
            <li><RouterLink class="footer-link" to="/radar">政策雷达</RouterLink></li>
            <li><RouterLink class="footer-link" to="/calendar">申报日历</RouterLink></li>
            <li><RouterLink class="footer-link" to="/applications">我的申请</RouterLink></li>
          </ul>
        </div>
        <div>
          <p class="footer-title">技术底座</p>
          <p class="mt-4 text-sm leading-relaxed text-white/55">
            Vue 3 · Vite · Tailwind v4 · Express<br />
            DeepSeek Agent · 本地 RAG · tesseract OCR · MCP
          </p>
          <p class="mt-4 text-xs leading-relaxed text-white/40">判定结果仅供参考，最终以学校与主管部门审核为准。</p>
        </div>
      </div>
      <div class="border-t border-white/10">
        <div class="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-4 text-[11px] text-white/40 sm:flex-row sm:items-center sm:justify-between">
          <span>能申吗 · 政策资格匹配器</span>
          <span class="inline-flex items-center gap-2">
            <span class="h-1.5 w-1.5 rounded-full" :class="roleDot" />
            {{ roleText }} · 本地规则引擎，结果可复现
          </span>
        </div>
      </div>
    </footer>
  </div>
</template>
