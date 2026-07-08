<script setup lang="ts">
import { format } from 'date-fns';
import { createLlmWikiExport, type LlmWikiExportJob, listLlmWikiExports } from '~/apis/saas-exports';
import { getMonitorAccounts, type MonitorAccount } from '~/apis/saas-monitor';
import { websiteName } from '~/config';

useHead({
  title: `SaaS 导出 | ${websiteName}`,
});

const toast = useToast();
const loading = ref(false);
const creating = ref(false);
const unauthenticated = ref(false);
const jobs = ref<LlmWikiExportJob[]>([]);
const accounts = ref<MonitorAccount[]>([]);

const scope = reactive({
  accountId: '',
  tier: '',
  learningStatus: '',
  limit: 100,
});

const accountOptions = computed(() => [
  { label: '全部公众号', value: '' },
  ...accounts.value.map(account => ({
    label: account.nickname,
    value: account.id,
  })),
]);

const tierOptions = [
  { label: '全部层级', value: '' },
  { label: '普通', value: 'standard' },
  { label: '重要', value: 'important' },
  { label: '核心', value: 'core' },
];

const learningStatusOptions = [
  { label: '全部学习状态', value: '' },
  { label: '新文章', value: 'new' },
  { label: '学习中', value: 'reviewing' },
  { label: '已学习', value: 'learned' },
  { label: '忽略', value: 'ignored' },
];

function formatDate(value: string | null) {
  if (!value) return '-';
  return format(new Date(value), 'yyyy-MM-dd HH:mm');
}

function statusColor(status: string) {
  if (status === 'completed') return 'green';
  if (status === 'failed') return 'rose';
  if (status === 'running') return 'blue';
  return 'gray';
}

function cleanScope() {
  return {
    accountId: scope.accountId || undefined,
    tier: scope.tier || undefined,
    learningStatus: scope.learningStatus || undefined,
    archiveStatus: 'archived',
    limit: scope.limit,
  };
}

async function refresh() {
  loading.value = true;
  unauthenticated.value = false;
  try {
    const [exportData, accountData] = await Promise.all([listLlmWikiExports(), getMonitorAccounts()]);
    jobs.value = exportData.exports;
    accounts.value = accountData.accounts;
  } catch (error: any) {
    if (error?.statusCode === 401 || error?.status === 401) {
      unauthenticated.value = true;
      jobs.value = [];
      accounts.value = [];
      return;
    }
    toast.add({
      color: 'rose',
      title: '加载导出任务失败',
      description: error?.statusMessage || error?.message || '请稍后重试',
    });
  } finally {
    loading.value = false;
  }
}

async function createExport() {
  creating.value = true;
  try {
    const job = await createLlmWikiExport(cleanScope());
    await refresh();
    toast.add({
      color: job.status === 'completed' ? 'green' : 'rose',
      title: job.status === 'completed' ? 'LLM Wiki 导出已生成' : 'LLM Wiki 导出失败',
      description:
        job.status === 'completed' ? `已导出 ${job.articleCount} 篇文章` : job.failureReason || '没有可导出的文章',
    });
  } catch (error: any) {
    const permissionDenied = error?.statusCode === 403 || error?.status === 403;
    toast.add({
      color: 'rose',
      title: '创建导出失败',
      description: permissionDenied
        ? error?.statusMessage || error?.message || '当前账号未开通 LLM Wiki 导出权限'
        : error?.statusMessage || error?.message || '请检查套餐额度和归档文章范围',
    });
  } finally {
    creating.value = false;
  }
}

function download(job: LlmWikiExportJob) {
  if (!job.downloadUrl) return;
  window.open(job.downloadUrl, '_blank');
}

onMounted(refresh);
</script>

<template>
  <div class="h-full">
    <BasePageHeader title="SaaS 导出" />

    <div class="flex h-full flex-col">
      <header class="border-b border-slate-200/80 bg-white px-4 py-3 dark:border-slate-800/80 dark:bg-slate-950">
        <div class="grid grid-cols-1 gap-2 lg:grid-cols-[1fr_180px_180px_140px_auto]">
          <USelectMenu v-model="scope.accountId" :options="accountOptions" value-attribute="value" option-attribute="label" size="sm" />
          <USelectMenu v-model="scope.tier" :options="tierOptions" value-attribute="value" option-attribute="label" size="sm" />
          <USelectMenu v-model="scope.learningStatus" :options="learningStatusOptions" value-attribute="value" option-attribute="label" size="sm" />
          <UInput v-model.number="scope.limit" type="number" min="1" max="500" size="sm" />
          <div class="flex gap-2">
            <UButton icon="i-lucide:package-plus" color="blue" size="sm" :loading="creating" @click="createExport">生成</UButton>
            <UButton icon="i-lucide:refresh-cw" color="gray" variant="outline" size="sm" :loading="loading" @click="refresh" />
          </div>
        </div>
      </header>

      <main class="min-h-0 flex-1 overflow-auto">
        <div v-if="unauthenticated" class="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          需要先登录 SaaS 账号后才能生成 hosted LLM Wiki 导出。这里不会读取本地 IndexedDB 导出数据。
        </div>

        <table class="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
          <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            <tr>
              <th class="px-4 py-3 font-medium">任务</th>
              <th class="px-4 py-3 font-medium">状态</th>
              <th class="px-4 py-3 font-medium">文章数</th>
              <th class="px-4 py-3 font-medium">范围</th>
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
            <tr v-else-if="jobs.length === 0">
              <td colspan="6" class="px-4 py-8 text-center text-slate-500">暂无 LLM Wiki 导出任务</td>
            </tr>
            <tr v-for="job in jobs" v-else :key="job.id" class="hover:bg-slate-50 dark:hover:bg-slate-900">
              <td class="px-4 py-3">
                <p class="font-mono text-xs text-slate-900 dark:text-slate-100">{{ job.id }}</p>
                <p v-if="job.failureReason" class="mt-1 text-xs text-rose-600 dark:text-rose-300">{{ job.failureReason }}</p>
              </td>
              <td class="px-4 py-3">
                <UBadge :color="statusColor(job.status)" variant="subtle">{{ job.status }}</UBadge>
              </td>
              <td class="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">{{ job.articleCount }}</td>
              <td class="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                <pre class="max-w-xs overflow-hidden text-ellipsis whitespace-pre-wrap">{{ job.scope }}</pre>
              </td>
              <td class="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                <div>创建: {{ formatDate(job.createdAt) }}</div>
                <div>完成: {{ formatDate(job.finishedAt) }}</div>
              </td>
              <td class="px-4 py-3 text-right">
                <UButton icon="i-lucide:download" color="blue" variant="ghost" size="xs" :disabled="!job.downloadUrl" @click="download(job)" />
              </td>
            </tr>
          </tbody>
        </table>
      </main>
    </div>
  </div>
</template>
