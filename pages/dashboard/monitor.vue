<script setup lang="ts">
import { format } from 'date-fns';
import {
  createMonitorAccount,
  deleteMonitorAccount,
  getMonitorAccounts,
  importMonitorAccountManifest,
  type MonitorAccount,
  type MonitorUsage,
  updateMonitorAccountSync,
} from '~/apis/saas-monitor';
import GlobalSearchAccountDialog from '~/components/global/SearchAccountDialog.vue';
import { websiteName } from '~/config';
import type { AccountInfo } from '~/types/types';

useHead({
  title: `SaaS 监控 | ${websiteName}`,
});

const toast = useToast();
const searchAccountDialogRef = ref<typeof GlobalSearchAccountDialog | null>(null);
const fileRef = ref<HTMLInputElement | null>(null);
const accounts = ref<MonitorAccount[]>([]);
const usage = ref<MonitorUsage | null>(null);
const loading = ref(false);
const adding = ref(false);
const importing = ref(false);
const unauthenticated = ref(false);
const loginEmail = ref('');
const loggingIn = ref(false);
const loginError = ref('');

async function handleLogin() {
  loginError.value = '';
  if (!loginEmail.value.trim()) {
    loginError.value = '请输入邮箱地址';
    return;
  }
  loggingIn.value = true;
  try {
    await $fetch('/api/saas/auth/login', {
      method: 'POST',
      body: { email: loginEmail.value.trim() },
    });
    await refresh();
  } catch (error: any) {
    loginError.value = error?.statusMessage || error?.message || '登录失败，请重试';
  } finally {
    loggingIn.value = false;
  }
}

async function handleLogout() {
  try {
    await $fetch('/api/saas/auth/logout', { method: 'POST' });
    unauthenticated.value = true;
    accounts.value = [];
    usage.value = null;
  } catch (error: any) {
    toast.add({
      color: 'rose',
      title: '登出失败',
      description: error?.statusMessage || error?.message,
    });
  }
}

const usagePercent = computed(() => {
  if (!usage.value || usage.value.limit <= 0) return 0;
  return Math.min(100, Math.round((usage.value.current / usage.value.limit) * 100));
});

function formatDate(value: string | null) {
  if (!value) return '未同步';
  return format(new Date(value), 'yyyy-MM-dd HH:mm');
}

async function refresh() {
  loading.value = true;
  unauthenticated.value = false;
  try {
    const data = await getMonitorAccounts();
    accounts.value = data.accounts;
    usage.value = data.usage;
  } catch (error: any) {
    if (error?.statusCode === 401 || error?.status === 401) {
      unauthenticated.value = true;
      accounts.value = [];
      usage.value = null;
      return;
    }
    toast.add({
      color: 'rose',
      title: '加载监控账号失败',
      description: error?.statusMessage || error?.message || '请稍后重试',
    });
  } finally {
    loading.value = false;
  }
}

function openSearch() {
  searchAccountDialogRef.value?.open();
}

async function onSelectAccount(account: AccountInfo) {
  adding.value = true;
  try {
    const result = await createMonitorAccount(account);
    await refresh();
    toast.add({
      color: 'green',
      title: result.created ? '已添加监控账号' : '账号已在监控列表',
      description: account.nickname,
    });
  } catch (error: any) {
    toast.add({
      color: 'rose',
      title: '添加监控账号失败',
      description: error?.statusMessage || error?.message || '请检查 SaaS 登录状态和账号额度',
    });
  } finally {
    adding.value = false;
  }
}

function openImport() {
  fileRef.value?.click();
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  importing.value = true;
  try {
    const manifest = JSON.parse(await file.text());
    const result = await importMonitorAccountManifest(manifest);
    accounts.value = result.accounts;
    if (usage.value) {
      usage.value.current = result.accounts.length;
    }
    toast.add({
      color: 'green',
      title: '导入完成',
      description: `新增 ${result.imported} 个，跳过 ${result.skipped} 个已存在账号`,
    });
    await refresh();
  } catch (error: any) {
    toast.add({
      color: 'rose',
      title: '导入监控账号失败',
      description: error?.statusMessage || error?.message || '请使用公众号管理导出的账号 JSON',
    });
  } finally {
    importing.value = false;
  }
}

async function toggleSync(account: MonitorAccount, value: boolean) {
  const previous = account.syncEnabled;
  account.syncEnabled = value;
  try {
    await updateMonitorAccountSync(account.id, value);
  } catch (error: any) {
    account.syncEnabled = previous;
    toast.add({
      color: 'rose',
      title: '更新同步状态失败',
      description: error?.statusMessage || error?.message || '请稍后重试',
    });
  }
}

async function removeAccount(account: MonitorAccount) {
  try {
    await deleteMonitorAccount(account.id);
    await refresh();
    toast.add({
      color: 'green',
      title: '已移除监控账号',
      description: account.nickname,
    });
  } catch (error: any) {
    toast.add({
      color: 'rose',
      title: '移除监控账号失败',
      description: error?.statusMessage || error?.message || '请稍后重试',
    });
  }
}

onMounted(refresh);
</script>

<template>
  <div class="h-full">
    <BasePageHeader title="SaaS 监控" />

    <div class="flex h-full flex-col">
      <header class="flex flex-wrap items-center gap-2 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800/80">
        <UButton icon="i-lucide:user-plus" color="blue" variant="outline" size="sm" :loading="adding" @click="openSearch">
          添加监控
        </UButton>
        <UButton icon="i-lucide:download" color="blue" variant="outline" size="sm" :loading="importing" @click="openImport">
          批量导入
          <input ref="fileRef" type="file" accept=".json" class="hidden" @change="handleFileChange" />
        </UButton>
        <UButton icon="i-lucide:refresh-cw" color="gray" variant="outline" size="sm" :loading="loading" @click="refresh">
          刷新
        </UButton>
        <div class="hidden flex-1 items-center justify-end gap-3 lg:flex">
          <span class="text-xs text-slate-500 dark:text-slate-400">套餐: {{ usage?.plan || '未登录' }}</span>
          <div class="h-2 w-36 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div class="h-full bg-blue-600 transition-all dark:bg-blue-400" :style="{ width: `${usagePercent}%` }" />
          </div>
          <span class="font-mono text-xs text-slate-600 dark:text-slate-300"> {{ usage?.current || 0 }}/{{ usage?.limit || 0 }} </span>
        </div>
      </header>

      <main class="min-h-0 flex-1 overflow-auto">
        <div v-if="unauthenticated" class="border-b border-amber-200 bg-amber-50 px-4 py-4 text-sm dark:border-amber-900 dark:bg-amber-950/40">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="text-amber-800 dark:text-amber-200">
              <p class="font-medium">需要先登录 SaaS 账号后才能使用 hosted 监控。</p>
              <p class="mt-1 text-xs opacity-80">当前页面不会读取本地 IndexedDB 账号数据。</p>
            </div>
            <form class="flex shrink-0 items-center gap-2" @submit.prevent="handleLogin">
              <UInput
                v-model="loginEmail"
                placeholder="your@email.com"
                size="sm"
                class="w-48"
                :ui="{ base: 'grow-0 shrink-0' }"
              />
              <UButton size="sm" :loading="loggingIn" @click="handleLogin">
                登录
              </UButton>
            </form>
          </div>
          <p v-if="loginError" class="mt-2 text-xs text-rose-600 dark:text-rose-400">{{ loginError }}</p>
        </div>

        <div class="grid grid-cols-1 border-b border-slate-200/80 bg-slate-50/70 dark:border-slate-800/80 dark:bg-slate-900/40 sm:grid-cols-3">
          <div class="border-b border-slate-200/80 px-4 py-3 dark:border-slate-800/80 sm:border-b-0 sm:border-r">
            <p class="text-xs text-slate-500 dark:text-slate-400">监控账号</p>
            <p class="mt-1 font-mono text-xl text-slate-900 dark:text-slate-100">{{ usage?.current || accounts.length }}</p>
          </div>
          <div class="border-b border-slate-200/80 px-4 py-3 dark:border-slate-800/80 sm:border-b-0 sm:border-r">
            <p class="text-xs text-slate-500 dark:text-slate-400">账号额度</p>
            <p class="mt-1 font-mono text-xl text-slate-900 dark:text-slate-100">{{ usage?.limit || 0 }}</p>
          </div>
          <div class="px-4 py-3">
            <p class="text-xs text-slate-500 dark:text-slate-400">同步状态</p>
            <p class="mt-1 text-sm text-slate-700 dark:text-slate-300">等待 daily sync worker</p>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
            <thead class="bg-white text-left text-xs uppercase text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th class="px-4 py-3 font-medium">公众号</th>
                <th class="px-4 py-3 font-medium">fakeid</th>
                <th class="px-4 py-3 font-medium">来源</th>
                <th class="px-4 py-3 font-medium">同步</th>
                <th class="px-4 py-3 font-medium">最后同步</th>
                <th class="px-4 py-3 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-950">
              <tr v-if="loading">
                <td colspan="6" class="px-4 py-8 text-center text-slate-500">
                  <UIcon name="i-lucide:loader-circle" class="mr-2 inline-block size-4 animate-spin" />
                  加载中
                </td>
              </tr>
              <tr v-else-if="accounts.length === 0">
                <td colspan="6" class="px-4 py-8 text-center text-slate-500">暂无 hosted 监控账号</td>
              </tr>
              <tr v-for="account in accounts" v-else :key="account.id" class="hover:bg-slate-50 dark:hover:bg-slate-900">
                <td class="px-4 py-3">
                  <div class="flex items-center gap-3">
                    <img v-if="account.avatar" :src="account.avatar" alt="" class="size-9 rounded-full border border-slate-200 object-cover dark:border-slate-700" />
                    <div class="min-w-0">
                      <p class="truncate font-medium text-slate-900 dark:text-slate-100">{{ account.nickname }}</p>
                      <p class="text-xs text-slate-500 dark:text-slate-400">微信号: {{ account.alias || '未设置' }}</p>
                    </div>
                  </div>
                </td>
                <td class="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{{ account.fakeid }}</td>
                <td class="px-4 py-3 text-slate-600 dark:text-slate-300">{{ account.source === 'import' ? '导入' : '搜索' }}</td>
                <td class="px-4 py-3">
                  <UToggle :model-value="account.syncEnabled" @update:model-value="value => toggleSync(account, value)" />
                </td>
                <td class="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{{ formatDate(account.lastSyncedAt) }}</td>
                <td class="px-4 py-3 text-right">
                  <UButton icon="i-lucide:trash-2" color="rose" variant="ghost" size="xs" @click="removeAccount(account)" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </main>
    </div>

    <GlobalSearchAccountDialog ref="searchAccountDialogRef" @select:account="onSelectAccount" />
  </div>
</template>
