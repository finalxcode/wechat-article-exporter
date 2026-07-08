<script setup lang="ts">
import { format } from 'date-fns';
import {
  type FeaturePermissionSource,
  listSaasUsers,
  type SaasAdminUser,
  updateUserFeatureEntitlement,
} from '~/apis/saas-admin';
import { websiteName } from '~/config';
import { formatSaasPlanLabel } from '~/utils/saas-plan';

useHead({
  title: `权限管理 | ${websiteName}`,
});

const toast = useToast();
const loading = ref(false);
const forbidden = ref(false);
const unauthenticated = ref(false);
const updating = ref<Record<string, boolean>>({});
const users = ref<SaasAdminUser[]>([]);

function formatDate(value: string | null) {
  if (!value) return '-';
  return format(new Date(value), 'yyyy-MM-dd HH:mm');
}

function permissionColor(permission: SaasAdminUser['llmWikiExport']) {
  if (!permission.allowed) return 'rose';
  if (permission.source === 'plan') return 'blue';
  return 'green';
}

function sourceLabel(source: FeaturePermissionSource) {
  const labels: Record<FeaturePermissionSource, string> = {
    explicit_allow: '单独开通',
    explicit_deny: '单独关闭',
    expired: '授权过期',
    plan: '套餐',
  };
  return labels[source];
}

async function refresh() {
  loading.value = true;
  forbidden.value = false;
  unauthenticated.value = false;
  try {
    const data = await listSaasUsers();
    users.value = data.users;
  } catch (error: any) {
    users.value = [];
    if (error?.statusCode === 401 || error?.status === 401) {
      unauthenticated.value = true;
      return;
    }
    if (error?.statusCode === 403 || error?.status === 403) {
      forbidden.value = true;
      return;
    }
    toast.add({
      color: 'rose',
      title: '加载用户权限失败',
      description: error?.statusMessage || error?.message || '请稍后重试',
    });
  } finally {
    loading.value = false;
  }
}

async function toggleLlmWikiExport(user: SaasAdminUser, enabled: boolean) {
  const previous = user.llmWikiExport;
  updating.value[user.id] = true;
  user.llmWikiExport = {
    ...previous,
    allowed: enabled,
    source: enabled ? 'explicit_allow' : 'explicit_deny',
    explicitEnabled: enabled,
  };

  try {
    const result = await updateUserFeatureEntitlement(user.id, {
      featureKey: 'llm_wiki_export',
      enabled,
      reason: enabled ? 'Admin enabled LLM Wiki export' : 'Admin disabled LLM Wiki export',
    });
    user.llmWikiExport = result.llmWikiExport;
    toast.add({
      color: 'green',
      title: enabled ? '已开通 LLM Wiki 导出' : '已关闭 LLM Wiki 导出',
      description: user.email,
    });
  } catch (error: any) {
    user.llmWikiExport = previous;
    toast.add({
      color: 'rose',
      title: '更新用户权限失败',
      description: error?.statusMessage || error?.message || '请稍后重试',
    });
  } finally {
    updating.value[user.id] = false;
  }
}

onMounted(refresh);
</script>

<template>
  <div class="h-full">
    <BasePageHeader title="权限管理" />

    <div class="flex h-full flex-col">
      <header class="border-b border-slate-200/80 bg-white px-4 py-3 dark:border-slate-800/80 dark:bg-slate-950">
        <div class="flex flex-wrap items-center gap-2">
          <UButton icon="i-lucide:refresh-cw" color="gray" variant="outline" size="sm" :loading="loading" @click="refresh">
            刷新
          </UButton>
          <span class="ml-auto font-mono text-xs text-slate-500 dark:text-slate-400">共 {{ users.length }} 个用户</span>
        </div>
      </header>

      <main class="min-h-0 flex-1 overflow-auto">
        <div v-if="unauthenticated" class="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          需要先登录 SaaS 账号后才能管理用户权限。
        </div>
        <div v-else-if="forbidden" class="border-b border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          当前账号不在管理员名单中，无法管理用户权限。
        </div>

        <table class="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            <tr>
              <th class="px-4 py-3 font-medium">用户</th>
              <th class="px-4 py-3 font-medium">状态</th>
              <th class="px-4 py-3 font-medium">LLM Wiki 导出</th>
              <th class="px-4 py-3 font-medium">用量</th>
              <th class="px-4 py-3 font-medium">时间</th>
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
            <tr v-else-if="users.length === 0">
              <td colspan="6" class="px-4 py-8 text-center text-slate-500">暂无用户</td>
            </tr>
            <tr v-for="user in users" v-else :key="user.id" class="hover:bg-slate-50 dark:hover:bg-slate-900">
              <td class="px-4 py-3">
                <p class="font-medium text-slate-900 dark:text-slate-100">{{ user.email }}</p>
                <p class="mt-1 font-mono text-xs text-slate-500">{{ user.id }}</p>
              </td>
              <td class="px-4 py-3">
                <div class="flex flex-wrap gap-1.5">
                  <UBadge color="gray" variant="subtle">{{ user.status }}</UBadge>
                  <UBadge :color="user.plan === 'free' ? 'gray' : 'fuchsia'" variant="subtle">{{ formatSaasPlanLabel(user.plan) }}</UBadge>
                  <UBadge color="blue" variant="subtle">{{ user.entitlementStatus }}</UBadge>
                </div>
              </td>
              <td class="px-4 py-3">
                <div class="flex flex-col gap-1">
                  <div class="flex items-center gap-2">
                    <UBadge :color="permissionColor(user.llmWikiExport)" variant="subtle">
                      {{ user.llmWikiExport.allowed ? '可用' : '不可用' }}
                    </UBadge>
                    <span class="text-xs text-slate-500 dark:text-slate-400">
                      {{ sourceLabel(user.llmWikiExport.source) }}
                    </span>
                  </div>
                  <p v-if="user.llmWikiExport.expiresAt" class="text-xs text-slate-500">
                    到期: {{ formatDate(user.llmWikiExport.expiresAt) }}
                  </p>
                </div>
              </td>
              <td class="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                <div>监控: {{ user.usage.monitoredAccounts }}</div>
                <div>归档: {{ user.usage.archivedArticles }}</div>
                <div>导出: {{ user.usage.exports }}</div>
              </td>
              <td class="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                <div>创建: {{ formatDate(user.createdAt) }}</div>
                <div>更新: {{ formatDate(user.updatedAt) }}</div>
              </td>
              <td class="px-4 py-3 text-right">
                <div class="inline-flex items-center gap-2">
                  <UToggle
                    :model-value="user.llmWikiExport.allowed"
                    :loading="updating[user.id]"
                    @update:model-value="value => toggleLlmWikiExport(user, value)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </main>
    </div>
  </div>
</template>
