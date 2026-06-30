<script setup lang="ts">
import type {
  ColDef,
  FilterChangedEvent,
  GetRowIdParams,
  GridApi,
  GridOptions,
  GridReadyEvent,
  ICellRendererParams,
  SelectionChangedEvent,
  ValueFormatterParams,
  ValueGetterParams,
} from 'ag-grid-community';
import { AgGridVue } from 'ag-grid-vue3';
import { defu } from 'defu';
import type { PreviewArticle } from '#components';
import { durationToSeconds, formatItemShowType, formatTimeStamp, sleep } from '#shared/utils/helpers';
import { validateHTMLContent } from '#shared/utils/html';
import GridAlbum from '~/components/grid/Album.vue';
import GridArticleActions from '~/components/grid/ArticleActions.vue';
import GridCoverTooltip from '~/components/grid/CoverTooltip.vue';
import GridStatusBar from '~/components/grid/StatusBar.vue';
import AccountSelectorForArticle from '~/components/selector/AccountSelectorForArticle.vue';
import toastFactory from '~/composables/toast';
import { isDev, websiteName } from '~/config';
import { createSharedGridOptions } from '~/config/shared-grid-options';
import { articleDeleted, getArticleCache, updateArticleStatus } from '~/store/v2/article';
import { getCommentCache } from '~/store/v2/comment';
import { getDebugCache } from '~/store/v2/debug';
import { getHtmlCache } from '~/store/v2/html';
import { type MpAccount } from '~/store/v2/info';
import { getMetadataCache, type Metadata } from '~/store/v2/metadata';
import type { Preferences } from '~/types/preferences';
import type { AppMsgExWithFakeID } from '~/types/types';
import type { ArticleMetadata } from '~/utils/download/types';
import { createBooleanColumnFilterDef, createDateColumnFilterParams, createSetColumnFilterDef } from '~/utils/grid';

useHead({
  title: `文章下载 | ${websiteName}`,
});

const runtimeConfig = useRuntimeConfig();
const hasAgGridEnterprise = Boolean(runtimeConfig.public.aggridLicense);
const sharedGridOptions = createSharedGridOptions(hasAgGridEnterprise);

interface Article extends AppMsgExWithFakeID, Partial<ArticleMetadata> {
  contentDownload: boolean;
  commentDownload: boolean;
}

let globalRowData: Article[] = [];

const columnDefs = ref<ColDef[]>([
  {
    headerName: 'ID',
    field: 'aid',
    cellDataType: 'text',
    filter: 'agTextColumnFilter',
    minWidth: 150,
    initialHide: true,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '链接',
    field: 'link',
    cellDataType: 'text',
    filter: 'agTextColumnFilter',
    minWidth: 150,
    initialHide: true,
    cellClass: 'font-mono',
  },
  {
    headerName: '标题',
    field: 'title',
    cellDataType: 'text',
    filter: 'agTextColumnFilter',
    tooltipField: 'title',
    minWidth: 200,
  },
  {
    headerName: '封面',
    field: 'cover',
    sortable: false,
    filter: false,
    cellRenderer: (params: ICellRendererParams) => {
      return `<img alt="" src="${params.value}" style="height: 40px; width: 40px; object-fit: cover;" />`;
    },
    tooltipField: 'cover',
    tooltipComponent: GridCoverTooltip,
    minWidth: 80,
    hide: true,
    cellClass: 'flex justify-center items-center',
  },
  {
    headerName: '摘要',
    field: 'digest',
    cellDataType: 'text',
    filter: 'agTextColumnFilter',
    tooltipField: 'digest',
    minWidth: 200,
    initialHide: true,
  },
  {
    headerName: '创建时间',
    field: 'create_time',
    valueFormatter: p => formatTimeStamp(p.value),
    filter: 'agDateColumnFilter',
    filterParams: createDateColumnFilterParams(),
    filterValueGetter: (params: ValueGetterParams) => {
      return new Date(params.getValue('create_time') * 1000);
    },
    minWidth: 180,
    initialHide: true,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '发布时间',
    field: 'update_time',
    valueFormatter: p => formatTimeStamp(p.value),
    filter: 'agDateColumnFilter',
    filterParams: createDateColumnFilterParams(),
    filterValueGetter: (params: ValueGetterParams) => {
      return new Date(params.getValue('update_time') * 1000);
    },
    minWidth: 180,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '是否已删除',
    field: 'is_deleted',
    cellDataType: 'boolean',
    ...createBooleanColumnFilterDef(hasAgGridEnterprise, '已删除', '未删除'),
    minWidth: 150,
    initialHide: true,
    cellClass: 'flex justify-center items-center',
  },
  {
    headerName: '文章状态',
    field: '_status',
    valueFormatter: p => p.value,
    ...createSetColumnFilterDef(hasAgGridEnterprise),
    minWidth: 150,
    initialHide: true,
    cellClass: 'flex justify-center items-center',
  },
  {
    headerName: '内容已下载',
    field: 'contentDownload',
    cellDataType: 'boolean',
    ...createBooleanColumnFilterDef(hasAgGridEnterprise, '已下载', '未下载'),
    minWidth: 150,
    cellClass: 'flex justify-center items-center',
  },
  {
    field: 'commentDownload',
    headerName: '留言已下载',
    cellDataType: 'boolean',
    ...createBooleanColumnFilterDef(hasAgGridEnterprise, '已下载', '未下载'),
    minWidth: 150,
    cellClass: 'flex justify-center items-center',
  },
  {
    headerName: '阅读',
    field: 'readNum',
    cellDataType: 'number',
    filter: 'agNumberColumnFilter',
    minWidth: 100,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '点赞',
    field: 'oldLikeNum',
    cellDataType: 'number',
    filter: 'agNumberColumnFilter',
    minWidth: 100,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '分享',
    field: 'shareNum',
    cellDataType: 'number',
    filter: 'agNumberColumnFilter',
    minWidth: 100,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '喜欢',
    field: 'likeNum',
    cellDataType: 'number',
    filter: 'agNumberColumnFilter',
    minWidth: 100,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '留言',
    field: 'commentNum',
    cellDataType: 'number',
    filter: 'agNumberColumnFilter',
    minWidth: 100,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    field: 'author_name',
    headerName: '作者',
    cellDataType: 'text',
    ...createSetColumnFilterDef(hasAgGridEnterprise),
    minWidth: 150,
    cellClass: 'flex justify-center items-center',
  },
  {
    headerName: '是否原创',
    valueGetter: p => p.data && p.data.copyright_stat === 1 && p.data.copyright_type === 1,
    cellDataType: 'boolean',
    ...createBooleanColumnFilterDef(hasAgGridEnterprise, '原创', '非原创'),
    minWidth: 150,
    cellClass: 'flex justify-center items-center',
  },
  {
    headerName: '是否付费',
    field: 'is_pay_subscribe',
    valueGetter: p => p.data && p.data.is_pay_subscribe === 1,
    cellDataType: 'boolean',
    ...createBooleanColumnFilterDef(hasAgGridEnterprise, '付费', '免费'),
    minWidth: 150,
    initialHide: true,
    cellClass: 'flex justify-center items-center',
  },
  {
    headerName: '付费金额',
    field: 'wecoin_count',
    valueFormatter: p => (p.value ? `${p.value} 微币` : ''),
    cellDataType: 'number',
    filter: 'agNumberColumnFilter',
    minWidth: 120,
    initialHide: true,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '文章类型',
    field: 'item_show_type',
    valueFormatter: p => formatItemShowType(p.value),
    ...createSetColumnFilterDef(hasAgGridEnterprise),
    minWidth: 150,
    initialHide: true,
    cellClass: 'flex justify-center items-center',
  },
  {
    headerName: '媒体时长',
    field: 'media_duration',
    valueGetter: params => durationToSeconds(params.data.media_duration),
    valueFormatter: params => params.data.media_duration,
    filter: 'agNumberColumnFilter',
    comparator: (a, b) => a - b,
    minWidth: 150,
    initialHide: true,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '所属合集',
    field: 'appmsg_album_infos',
    cellRenderer: GridAlbum,
    sortable: false,
    filter: false,
    valueFormatter: p => p.value.map((album: any) => album.title).join(','),
    minWidth: 150,
    initialHide: true,
  },
  {
    headerName: '操作',
    field: 'link',
    sortable: false,
    filter: false,
    cellRenderer: GridArticleActions,
    cellRendererParams: {
      onPreview: (params: ICellRendererParams) => {
        preview(params.data);
      },
      onGotoLink: (params: ICellRendererParams) => {
        window.open(params.value, '_blank');
      },
    },
    maxWidth: 100,
    pinned: 'right',
    cellClass: 'flex justify-center items-center',
  },
]);

const gridOptions: GridOptions = defu(
  {
    getRowId: (params: GetRowIdParams) => `${params.data.fakeid}:${params.data.aid}`,
    ...(hasAgGridEnterprise
      ? {
          statusBar: {
            statusPanels: [
              {
                statusPanel: GridStatusBar,
                align: 'left',
              },
            ],
          },
        }
      : {}),
  },
  sharedGridOptions
);

const gridApi = shallowRef<GridApi | null>(null);
function onGridReady(params: GridReadyEvent) {
  gridApi.value = params.api;
  restoreColumnState();
}

function onColumnStateChange() {
  if (gridApi.value) {
    saveColumnState();
  }
}
function saveColumnState() {
  const state = gridApi.value?.getColumnState();
  localStorage.setItem('agGridColumnState', JSON.stringify(state));
}

function restoreColumnState() {
  const stateStr = localStorage.getItem('agGridColumnState');
  if (stateStr) {
    const state = JSON.parse(stateStr);
    gridApi.value?.applyColumnState({
      state,
      applyOrder: true,
    });
  }
}

function onFilterChanged(event: FilterChangedEvent) {
  event.api.deselectAll();
}

const preferences = usePreferences();
const toast = toastFactory();
const hideDeleted = computed(() => (preferences.value as unknown as Preferences).hideDeleted);

const previewArticleRef = ref<typeof PreviewArticle | null>(null);

function preview(article: Article) {
  previewArticleRef.value!.open(article);
}

const loading = ref(false);

const selectedAccount = ref<MpAccount | undefined>();

watch(selectedAccount, newVal => {
  switchTableData(newVal!.fakeid).catch(() => {});
});

async function switchTableData(fakeid: string) {
  loading.value = true;
  const articles: Article[] = [];
  const data = await getArticleCache(fakeid, Math.floor(Date.now() / 1000));
  for (const article of data) {
    const contentDownload = (await getHtmlCache(article.link)) !== undefined;
    const commentDownload = (await getCommentCache(article.link)) !== undefined;
    const metadata = await getMetadataCache(article.link);
    if (metadata) {
      articles.push({
        ...metadata,
        ...article,
        contentDownload: contentDownload,
        commentDownload: commentDownload,
      });
    } else {
      articles.push({
        ...article,
        contentDownload: contentDownload,
        commentDownload: commentDownload,
      });
    }
  }
  await sleep(200);
  globalRowData = articles.filter(article => (hideDeleted.value ? !article.is_deleted : true));
  gridApi.value?.setGridOption('rowData', globalRowData);
  loading.value = false;
}

function updateRow(article: Article) {
  const rowNode = gridApi.value?.getRowNode(`${article.fakeid}:${article.aid}`);
  if (rowNode) {
    rowNode.updateData(article);
  }
}

const selectedArticles = shallowRef<Article[]>([]);
function onSelectionChanged(event: SelectionChangedEvent) {
  selectedArticles.value = (event.selectedNodes || []).map(node => node.data);
}
const selectedArticleUrls = computed(() => {
  return selectedArticles.value.map(article => article.link);
});
const contentNotDownloadedCount = computed(() => {
  return selectedArticles.value.filter(article => !article.contentDownload).length;
});
type ContentExportType = 'html' | 'text' | 'markdown' | 'obsidian' | 'word' | 'pdf';

const {
  loading: downloadBtnLoading,
  completed_count: downloadCompletedCount,
  total_count: downloadTotalCount,
  download,
  stop: stopDownload,
} = useDownloader({
  onContent(url: string) {
    const article = globalRowData.find(article => article.link === url);
    if (article) {
      article.contentDownload = true;
      article._status = '正常';
      updateRow(article);
      updateArticleStatus(url, '正常');
      article.is_deleted = false;
      articleDeleted(url, false);
    }
  },
  onStatusChange(url: string, status: string) {
    const article = globalRowData.find(article => article.link === url);
    if (article) {
      article._status = status;
      updateRow(article);
      updateArticleStatus(url, status);
    }
  },
  onDelete(url: string) {
    const article = globalRowData.find(article => article.link === url);
    if (article) {
      article.is_deleted = true;
      article._status = '已删除';
      updateRow(article);
      updateArticleStatus(url, '已删除');
      articleDeleted(url);
    }
  },
  onMetadata(url: string, metadata: Metadata) {
    const article = globalRowData.find(article => article.link === url);
    if (article) {
      article.readNum = metadata.readNum;
      article.oldLikeNum = metadata.oldLikeNum;
      article.shareNum = metadata.shareNum;
      article.likeNum = metadata.likeNum;
      article.commentNum = metadata.commentNum;

      if ((preferences.value as unknown as Preferences).downloadConfig.metadataOverrideContent) {
        article.contentDownload = true;
        article._status = '正常';
        updateArticleStatus(url, '正常');
        article.is_deleted = false;
        articleDeleted(url, false);
      }

      updateRow(article);
    }
  },
  onComment(url: string) {
    const article = globalRowData.find(article => article.link === url);
    if (article) {
      article.commentDownload = true;
      updateRow(article);
    }
  },
});

async function ensureSelectedContentDownloaded(): Promise<boolean> {
  if (selectedArticleUrls.value.length === 0) {
    toast.warning('提示', '请先选择文章');
    return false;
  }

  const missingContentUrls = selectedArticles.value
    .filter(article => !article.contentDownload)
    .map(article => article.link);
  if (missingContentUrls.length === 0) {
    return true;
  }

  const status = await download('html', missingContentUrls);
  if (!status) {
    return false;
  }

  const failedCount = status.failed.length + status.deleted.length;
  if (failedCount > 0) {
    toast.error(
      '导出已停止',
      `有 ${failedCount} 篇文章内容抓取失败，请先处理失败文章后再导出。成功:${status.completed.length}, 失败:${status.failed.length}, 已删除:${status.deleted.length}`
    );
    return false;
  }

  return true;
}

async function exportContentFile(type: ContentExportType) {
  const ready = await ensureSelectedContentDownloaded();
  if (!ready) {
    return;
  }

  return exportFile(type, selectedArticleUrls.value, 0);
}

const {
  loading: exportBtnLoading,
  phase: exportPhase,
  completed_count: exportCompletedCount,
  total_count: exportTotalCount,
  exportFile,
} = useExporter();

async function debug() {
  const cache = await getDebugCache('https://mp.weixin.qq.com/s/0IEaqpJIBGykHFKqj-7xqw');
  if (cache) {
    const html = await cache.file.text();
    console.log(html);
    const result = validateHTMLContent(html);
    console.log(result);
  }
}

const copied = ref(false);
function copyWechatLink() {
  const link = `https://mp.weixin.qq.com/mp/profile_ext?action=home&__biz=${selectedAccount.value?.fakeid}&scene=124#wechat_redirect`;
  navigator.clipboard.writeText(link);
  copied.value = true;
  setTimeout(() => {
    copied.value = false;
  }, 1000);
}
</script>

<template>
  <div class="h-full">
    <BasePageHeader title="文章下载" />

    <div class="flex h-full flex-col">
      <!-- Toolbar -->
      <header class="flex flex-col gap-3 border-b border-slate-200/80 dark:border-slate-800/80 px-4 py-3">
        <!-- Row 1: Account selector -->
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <AccountSelectorForArticle v-model="selectedAccount" class="w-full sm:w-80" />
        </div>

        <!-- Row 2: Actions -->
        <div class="flex flex-wrap items-center gap-2">
          <!-- Download Group -->
          <div class="flex items-center gap-1.5">
            <UButton v-if="downloadBtnLoading" color="gray" variant="outline" size="sm" @click="stopDownload">
              <UIcon name="i-lucide:square" class="size-3.5" />
              停止
            </UButton>
            <UDropdown
              :items="[
                [
                  {
                    label: '文章内容',
                    icon: 'i-lucide:file-down',
                    click: () => download('html', selectedArticleUrls),
                  },
                ],
                [
                  {
                    label: '阅读量 (需要Credential)',
                    icon: 'i-lucide:bar-chart-3',
                    click: () => download('metadata', selectedArticleUrls),
                  },
                ],
                [
                  {
                    label: '留言内容 (需要Credential)',
                    icon: 'i-lucide:message-square',
                    click: () => download('comment', selectedArticleUrls),
                  },
                ],
              ]"
              :ui="{ width: 'w-56' }"
              :popper="{ placement: 'bottom-start' }"
            >
              <UButton
                :loading="downloadBtnLoading"
                :disabled="selectedArticleUrls.length === 0"
                color="blue"
                variant="outline"
                size="sm"
                icon="i-lucide:download"
                :label="downloadBtnLoading ? `抓取中 ${downloadCompletedCount}/${downloadTotalCount}` : '抓取'"
                trailing-icon="i-lucide:chevron-down"
              />
            </UDropdown>
          </div>

          <!-- Divider -->
          <div class="divider h-5 mx-1" />

          <!-- Export Group -->
          <UDropdown
            :items="[
              [{ label: 'Excel', icon: 'i-lucide:table', click: () => exportFile('excel', selectedArticleUrls) }],
              [{ label: 'JSON', icon: 'i-lucide:file-json', click: () => exportFile('json', selectedArticleUrls) }],
              [
                {
                  label: 'HTML',
                  icon: 'i-lucide:code',
                  click: () => exportContentFile('html'),
                },
              ],
              [
                {
                  label: 'TXT',
                  icon: 'i-lucide:file-text',
                  click: () => exportContentFile('text'),
                },
              ],
              [
                {
                  label: 'Markdown',
                  icon: 'i-lucide:file-code',
                  click: () => exportContentFile('markdown'),
                },
              ],
              [
                {
                  label: 'Obsidian Wiki',
                  icon: 'i-lucide:network',
                  click: () => exportContentFile('obsidian'),
                },
              ],
              [
                {
                  label: 'Word (内测)',
                  icon: 'i-lucide:file',
                  click: () => exportContentFile('word'),
                },
              ],
              [
                {
                  label: 'PDF (内测)',
                  icon: 'i-lucide:file-spreadsheet',
                  click: () => exportContentFile('pdf'),
                },
              ],
            ]"
            :ui="{ width: 'w-56' }"
            :popper="{ placement: 'bottom-start' }"
          >
            <UButton
              :loading="exportBtnLoading"
              :disabled="selectedArticleUrls.length === 0"
              color="gray"
              variant="outline"
              size="sm"
              icon="i-lucide:export"
              :label="exportBtnLoading ? `${exportPhase} ${exportCompletedCount}/${exportTotalCount}` : '导出'"
              trailing-icon="i-lucide:chevron-down"
            />
          </UDropdown>

          <!-- Copy Link -->
          <UButton
            :disabled="!selectedAccount"
            :icon="copied ? 'i-lucide:check' : 'i-lucide:link'"
            color="blue"
            variant="outline"
            size="sm"
            @click="copyWechatLink"
          >
            {{ copied ? '已复制' : '复制链接' }}
          </UButton>

          <!-- Debug -->
          <UButton v-if="isDev" color="gray" variant="ghost" size="sm" icon="i-lucide:bug" @click="debug" />
        </div>
      </header>

      <!-- Table -->
      <div class="flex-1 overflow-hidden">
        <ag-grid-vue
          class="h-full w-full"
          :loading="loading"
          :rowData="globalRowData"
          :columnDefs="columnDefs"
          :gridOptions="gridOptions"
          @grid-ready="onGridReady"
          @filter-changed="onFilterChanged"
          @column-moved="onColumnStateChange"
          @column-visible="onColumnStateChange"
          @column-pinned="onColumnStateChange"
          @column-resized="onColumnStateChange"
          @selection-changed="onSelectionChanged"
        ></ag-grid-vue>
      </div>
    </div>

    <PreviewArticle ref="previewArticleRef" />
  </div>
</template>
