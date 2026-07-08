<script setup lang="ts">
import { format } from 'date-fns';
import {
  type ArchivedArticle,
  type ArchivedArticleDetail,
  getArchivedArticleDetail,
  searchArchivedArticles,
  updateArchivedArticleReview,
} from '~/apis/saas-archive';
import { getMonitorAccounts, type MonitorAccount } from '~/apis/saas-monitor';
import { websiteName } from '~/config';

useHead({
  title: `SaaS 归档 | ${websiteName}`,
});

const toast = useToast();
const loading = ref(false);
const detailLoading = ref(false);
const saving = ref(false);
const unauthenticated = ref(false);
const accounts = ref<MonitorAccount[]>([]);
const articles = ref<ArchivedArticle[]>([]);
const selected = ref<ArchivedArticleDetail | null>(null);
const page = ref(1);
const pageSize = 20;
const total = ref(0);
const previewMode = ref<'html' | 'text'>('html');

const filters = reactive({
  accountId: '',
  title: '',
  keyword: '',
  status: '',
  publishFrom: '',
  publishTo: '',
});

const accountOptions = computed(() => [
  { label: '全部公众号', value: '' },
  ...accounts.value.map(account => ({
    label: account.nickname,
    value: account.id,
  })),
]);

const statusOptions = [
  { label: '全部状态', value: '' },
  { label: '已归档', value: 'archived' },
  { label: '失败', value: 'failed' },
  { label: '已删除', value: 'deleted' },
  { label: '等待中', value: 'pending' },
];

const summaryStatusOptions = [
  { label: '待总结', value: 'pending' },
  { label: '已生成', value: 'generated' },
  { label: '已复核', value: 'reviewed' },
  { label: '跳过', value: 'skipped' },
];

const learningStatusOptions = [
  { label: '新文章', value: 'new' },
  { label: '学习中', value: 'reviewing' },
  { label: '已学习', value: 'learned' },
  { label: '忽略', value: 'ignored' },
];

const contentRoleOptions = [
  { label: '参考', value: 'reference' },
  { label: '概念', value: 'concept' },
  { label: '案例', value: 'case' },
  { label: '教程', value: 'tutorial' },
  { label: '观点', value: 'opinion' },
];

const lifecycleOptions = [
  { label: '有效', value: 'active' },
  { label: '长期有效', value: 'evergreen' },
  { label: '已过时', value: 'outdated' },
  { label: '归档', value: 'archived' },
];

const tierOptions = [
  { label: '普通', value: 'standard' },
  { label: '重要', value: 'important' },
  { label: '核心', value: 'core' },
];

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));
const selectedHtmlPreviewUrl = computed(() =>
  selected.value?.markdownStorageKey ? `/api/saas/archive/${selected.value.id}/html` : ''
);

function formatDate(value: string | null) {
  if (!value) return '未知时间';
  return format(new Date(value), 'yyyy-MM-dd HH:mm');
}

function statusColor(status: string) {
  if (status === 'archived') return 'green';
  if (status === 'failed') return 'rose';
  if (status === 'deleted') return 'amber';
  return 'gray';
}

function cleanFilters() {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => Boolean(value)));
}

async function loadAccounts() {
  try {
    const data = await getMonitorAccounts();
    accounts.value = data.accounts;
  } catch (error: any) {
    if (error?.statusCode === 401 || error?.status === 401) {
      unauthenticated.value = true;
      return;
    }
    toast.add({
      color: 'rose',
      title: '加载监控账号失败',
      description: error?.statusMessage || error?.message || '请稍后重试',
    });
  }
}

async function search(resetPage = false) {
  if (resetPage) page.value = 1;
  loading.value = true;
  unauthenticated.value = false;
  try {
    const result = await searchArchivedArticles({
      ...cleanFilters(),
      page: page.value,
      pageSize,
    });
    articles.value = result.articles;
    total.value = result.pagination.total;
    if (selected.value && !articles.value.some(article => article.id === selected.value?.id)) {
      selected.value = null;
    }
  } catch (error: any) {
    if (error?.statusCode === 401 || error?.status === 401) {
      unauthenticated.value = true;
      articles.value = [];
      selected.value = null;
      total.value = 0;
      return;
    }
    toast.add({
      color: 'rose',
      title: '搜索归档失败',
      description: error?.statusMessage || error?.message || '请稍后重试',
    });
  } finally {
    loading.value = false;
  }
}

async function openDetail(article: ArchivedArticle) {
  detailLoading.value = true;
  try {
    selected.value = await getArchivedArticleDetail(article.id);
  } catch (error: any) {
    toast.add({
      color: 'rose',
      title: '加载文章详情失败',
      description: error?.statusMessage || error?.message || '请稍后重试',
    });
  } finally {
    detailLoading.value = false;
  }
}

async function saveReview() {
  if (!selected.value) return;
  saving.value = true;
  try {
    selected.value = await updateArchivedArticleReview(selected.value.id, {
      summaryStatus: selected.value.summaryStatus,
      learningStatus: selected.value.learningStatus,
      contentRole: selected.value.contentRole,
      lifecycle: selected.value.lifecycle,
      tier: selected.value.tier,
    });
    await search(false);
    toast.add({
      color: 'green',
      title: '复习状态已保存',
      description: selected.value.title,
    });
  } catch (error: any) {
    toast.add({
      color: 'rose',
      title: '保存复习状态失败',
      description: error?.statusMessage || error?.message || '请稍后重试',
    });
  } finally {
    saving.value = false;
  }
}

function resetFilters() {
  filters.accountId = '';
  filters.title = '';
  filters.keyword = '';
  filters.status = '';
  filters.publishFrom = '';
  filters.publishTo = '';
  search(true);
}

function previousPage() {
  if (page.value <= 1) return;
  page.value -= 1;
  search(false);
}

function nextPage() {
  if (page.value >= totalPages.value) return;
  page.value += 1;
  search(false);
}

onMounted(async () => {
  await loadAccounts();
  await search();
});
</script>

<template>
  <div class="h-full">
    <BasePageHeader title="SaaS 归档" />

    <div class="flex h-full flex-col">
      <header class="border-b border-slate-200/80 bg-white px-4 py-3 dark:border-slate-800/80 dark:bg-slate-950">
        <div class="grid grid-cols-1 gap-2 lg:grid-cols-6">
          <USelectMenu v-model="filters.accountId" :options="accountOptions" value-attribute="value" option-attribute="label" size="sm" />
          <UInput v-model="filters.title" icon="i-lucide:heading-1" placeholder="标题关键词" size="sm" />
          <UInput v-model="filters.keyword" icon="i-lucide:search" placeholder="正文关键词" size="sm" />
          <USelectMenu v-model="filters.status" :options="statusOptions" value-attribute="value" option-attribute="label" size="sm" />
          <UInput v-model="filters.publishFrom" type="date" size="sm" />
          <UInput v-model="filters.publishTo" type="date" size="sm" />
        </div>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <UButton icon="i-lucide:search" color="blue" variant="outline" size="sm" :loading="loading" @click="search(true)">搜索</UButton>
          <UButton icon="i-lucide:rotate-ccw" color="gray" variant="ghost" size="sm" @click="resetFilters">重置</UButton>
          <span class="ml-auto font-mono text-xs text-slate-500 dark:text-slate-400">共 {{ total }} 篇</span>
        </div>
      </header>

      <main class="grid min-h-0 flex-1 grid-cols-1 overflow-hidden xl:grid-cols-[minmax(0,1fr)_460px]">
        <section class="min-h-0 overflow-auto border-r border-slate-200/80 dark:border-slate-800/80">
          <div v-if="unauthenticated" class="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            需要先登录 SaaS 账号后才能查看 hosted 归档。这里不会读取本地 IndexedDB 文章。
          </div>

          <table class="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-800">
            <thead class="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th class="px-4 py-3 font-medium">文章</th>
                <th class="px-4 py-3 font-medium">公众号</th>
                <th class="px-4 py-3 font-medium">状态</th>
                <th class="px-4 py-3 font-medium">复习</th>
                <th class="px-4 py-3 font-medium">发布时间</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-950">
              <tr v-if="loading">
                <td colspan="5" class="px-4 py-8 text-center text-slate-500">
                  <UIcon name="i-lucide:loader-circle" class="mr-2 inline-block size-4 animate-spin" />
                  加载中
                </td>
              </tr>
              <tr v-else-if="articles.length === 0">
                <td colspan="5" class="px-4 py-8 text-center text-slate-500">暂无 hosted 归档文章</td>
              </tr>
              <tr
                v-for="article in articles"
                v-else
                :key="article.id"
                class="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900"
                :class="{ 'bg-blue-50/70 dark:bg-blue-950/20': selected?.id === article.id }"
                @click="openDetail(article)"
              >
                <td class="max-w-xl px-4 py-3">
                  <div class="min-w-0">
                    <p class="truncate font-medium text-slate-900 dark:text-slate-100">{{ article.title }}</p>
                    <p class="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{{ article.preview || article.digest || '无预览内容' }}</p>
                  </div>
                </td>
                <td class="px-4 py-3 text-slate-600 dark:text-slate-300">{{ article.accountNickname || article.fakeid }}</td>
                <td class="px-4 py-3">
                  <UBadge :color="statusColor(article.archiveStatus)" variant="subtle">{{ article.archiveStatus }}</UBadge>
                  <p v-if="article.enrichmentStatus !== 'none' && article.enrichmentStatus !== 'completed'" class="mt-1 text-xs text-amber-600 dark:text-amber-300">
                    enrichment: {{ article.enrichmentStatus }}
                  </p>
                </td>
                <td class="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                  <div>{{ article.learningStatus }}</div>
                  <div class="mt-1">{{ article.tier }}</div>
                </td>
                <td class="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{{ formatDate(article.publishAt) }}</td>
              </tr>
            </tbody>
          </table>

          <footer class="flex items-center justify-end gap-2 border-t border-slate-200/80 px-4 py-3 dark:border-slate-800/80">
            <UButton icon="i-lucide:chevron-left" color="gray" variant="ghost" size="xs" :disabled="page <= 1" @click="previousPage" />
            <span class="font-mono text-xs text-slate-500 dark:text-slate-400">{{ page }} / {{ totalPages }}</span>
            <UButton icon="i-lucide:chevron-right" color="gray" variant="ghost" size="xs" :disabled="page >= totalPages" @click="nextPage" />
          </footer>
        </section>

        <aside class="min-h-0 overflow-auto bg-slate-50/70 dark:bg-slate-900/30">
          <div v-if="detailLoading" class="px-4 py-8 text-center text-slate-500">
            <UIcon name="i-lucide:loader-circle" class="mr-2 inline-block size-4 animate-spin" />
            加载详情
          </div>
          <div v-else-if="!selected" class="px-4 py-8 text-center text-sm text-slate-500">选择一篇归档文章查看详情</div>
          <div v-else class="space-y-4 p-4">
            <div>
              <div class="flex items-start justify-between gap-3">
                <h2 class="text-base font-semibold leading-6 text-slate-900 dark:text-slate-100">{{ selected.title }}</h2>
                <UButton icon="i-lucide:external-link" color="gray" variant="ghost" size="xs" :to="selected.url" target="_blank" />
              </div>
              <p class="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {{ selected.accountNickname || selected.fakeid }} · {{ selected.author || '未知作者' }} · {{ formatDate(selected.publishAt) }}
              </p>
            </div>

            <div v-if="selected.archiveFailureReason || selected.enrichmentFailureReason" class="border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <p v-if="selected.archiveFailureReason">归档: {{ selected.archiveFailureReason }}</p>
              <p v-if="selected.enrichmentFailureReason">增强: {{ selected.enrichmentFailureReason }}</p>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <UFormGroup label="总结">
                <USelect v-model="selected.summaryStatus" :options="summaryStatusOptions" size="sm" />
              </UFormGroup>
              <UFormGroup label="学习">
                <USelect v-model="selected.learningStatus" :options="learningStatusOptions" size="sm" />
              </UFormGroup>
              <UFormGroup label="角色">
                <USelect v-model="selected.contentRole" :options="contentRoleOptions" size="sm" />
              </UFormGroup>
              <UFormGroup label="周期">
                <USelect v-model="selected.lifecycle" :options="lifecycleOptions" size="sm" />
              </UFormGroup>
              <UFormGroup label="层级">
                <USelect v-model="selected.tier" :options="tierOptions" size="sm" />
              </UFormGroup>
              <div class="flex items-end">
                <UButton icon="i-lucide:save" color="blue" size="sm" block :loading="saving" @click="saveReview">保存</UButton>
              </div>
            </div>

            <div class="border-t border-slate-200/80 pt-4 dark:border-slate-800/80">
              <div class="flex items-center justify-between gap-3">
                <h3 class="text-sm font-medium text-slate-900 dark:text-slate-100">内容预览</h3>
                <UButtonGroup size="xs" orientation="horizontal">
                  <UButton :color="previewMode === 'html' ? 'blue' : 'gray'" :variant="previewMode === 'html' ? 'solid' : 'outline'" :disabled="!selectedHtmlPreviewUrl" @click="previewMode = 'html'">原文</UButton>
                  <UButton :color="previewMode === 'text' ? 'blue' : 'gray'" :variant="previewMode === 'text' ? 'solid' : 'outline'" @click="previewMode = 'text'">文本</UButton>
                </UButtonGroup>
              </div>
              <iframe v-if="previewMode === 'html' && selectedHtmlPreviewUrl" :key="selected.id" :src="selectedHtmlPreviewUrl" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" class="mt-3 h-[70vh] w-full border-0 bg-white dark:bg-white" />
              <p v-else class="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-300">
                {{ selected.normalizedText || selected.digest || '没有可预览的正文内容' }}
              </p>
            </div>
          </div>
        </aside>
      </main>
    </div>
  </div>
</template>
