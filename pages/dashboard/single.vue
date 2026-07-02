<script setup lang="ts">
import {
  type ColDef,
  type FilterChangedEvent,
  type GetRowIdParams,
  type GridApi,
  type GridOptions,
  type GridReadyEvent,
  type ICellRendererParams,
  type SelectionChangedEvent,
  type ValueFormatterParams,
  type ValueGetterParams,
} from 'ag-grid-community';
import { AgGridVue } from 'ag-grid-vue3';
import dayjs from 'dayjs';
import { defu } from 'defu';
import { onMounted } from 'vue';
import { formatTimeStamp } from '#shared/utils/helpers';
import { parseCgiDataNew, validateHTMLContent } from '#shared/utils/html';
import GridArticleActions from '~/components/grid/ArticleActions.vue';
import GridLoading from '~/components/grid/Loading.vue';
import GridNoRows from '~/components/grid/NoRows.vue';
import PreviewArticle from '~/components/preview/Article.vue';
import toastFactory from '~/composables/toast';
import { websiteName } from '~/config';
import { PUBLIC_PROXY_LIST } from '~/config/public-proxy';
import { createSharedGridOptions } from '~/config/shared-grid-options';
import { articleDeleted, SINGLE_ARTICLE_FAKEID, updateArticleFakeid, updateArticleStatus } from '~/store/v2/article';
import { db } from '~/store/v2/db';
import { getHtmlCache, updateHtmlCache } from '~/store/v2/html';
import type { Metadata } from '~/store/v2/metadata';
import type { ParsedCredential } from '~/types/credential';
import type { Preferences } from '~/types/preferences';
import type { AppMsgExWithFakeID } from '~/types/types';
import { downloadArticleHTMLWithProxyPool } from '~/utils/download/article-html-fallback';
import { downloadArticleHTMLFromServer } from '~/utils/download/server-article-fetch';
import type { ArticleMetadata } from '~/utils/download/types';
import { createBooleanColumnFilterDef, createDateColumnFilterParams, createSetColumnFilterDef } from '~/utils/grid';

useHead({
  title: `单篇文章下载 | ${websiteName}`,
});

const runtimeConfig = useRuntimeConfig();
const hasAgGridEnterprise = Boolean(runtimeConfig.public.aggridLicense);
const sharedGridOptions = createSharedGridOptions(hasAgGridEnterprise);

interface SingleArticleRow extends Partial<ArticleMetadata> {
  id: string;
  fakeid: string;
  link: string;
  title: string;
  author_name: string;
  digest: string;
  cover?: string;
  create_time: number;
  update_time: number;
  appmsgid: number;
  itemidx: number;
  aid: string;
  contentDownload: boolean;
  commentDownload: boolean;
  accountName?: string | null;
  _status: string;
  is_deleted: boolean;
}

const preferences = usePreferences();
const credentials = useLocalStorage<ParsedCredential[]>('auto-detect-credentials:credentials', []);

const toast = toastFactory();
const inputUrl = ref('');

const globalRowData = useLocalStorage<SingleArticleRow[]>('single-article:rows', []);
if (!globalRowData.value) {
  globalRowData.value = [];
}

const columnDefs = ref<ColDef[]>([
  {
    headerName: 'fakeid',
    field: 'fakeid',
    cellDataType: 'text',
    filter: 'agTextColumnFilter',
    minWidth: 220,
    initialHide: true,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '标题',
    field: 'title',
    cellDataType: 'text',
    filter: 'agTextColumnFilter',
    flex: 2,
    minWidth: 220,
    tooltipField: 'title',
  },
  {
    headerName: '链接',
    field: 'link',
    cellDataType: 'text',
    filter: 'agTextColumnFilter',
    flex: 3,
    minWidth: 240,
    cellClass: 'font-mono',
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
    headerName: '作者',
    field: 'author_name',
    cellDataType: 'text',
    ...createSetColumnFilterDef(hasAgGridEnterprise),
    flex: 1,
    minWidth: 140,
    cellClass: 'flex justify-center items-center',
  },
  {
    headerName: '发布时间',
    field: 'update_time',
    valueFormatter: (params: ValueFormatterParams) => (params.value ? formatTimeStamp(params.value) : '--'),
    filter: 'agDateColumnFilter',
    filterParams: createDateColumnFilterParams(),
    filterValueGetter: (params: ValueGetterParams) => {
      return new Date(params.getValue('update_time') * 1000);
    },
    flex: 1,
    minWidth: 180,
    cellClass: 'flex justify-center items-center font-mono',
  },
  {
    headerName: '内容已下载',
    field: 'contentDownload',
    cellDataType: 'boolean',
    ...createBooleanColumnFilterDef(hasAgGridEnterprise, '已下载', '未下载'),
    minWidth: 140,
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
    headerName: '操作',
    colId: 'single-action',
    field: 'link',
    sortable: false,
    filter: false,
    cellRenderer: GridArticleActions,
    cellRendererParams: {
      onPreview: (params: ICellRendererParams) => {
        previewRow(params.data as SingleArticleRow);
      },
      onGotoLink: (params: ICellRendererParams) => {
        window.open(params.value as string, '_blank', 'noopener');
      },
    },
    width: 110,
    pinned: 'right',
    cellClass: 'flex justify-center items-center',
  },
]);

// 注意，`defu`函数最左边的参数优先级最高
const gridOptions: GridOptions = defu(
  {
    animateRows: true,
    columnDefs: columnDefs.value,
    getRowId: (params: GetRowIdParams) => params.data.id,
    components: {
      agLoadingOverlay: GridLoading,
      agNoRowsOverlay: GridNoRows,
    },
    overlayLoadingTemplate: '<grid-loading />',
    overlayNoRowsTemplate: '<grid-no-rows />',
  },
  sharedGridOptions
);

const gridApi = shallowRef<GridApi | null>(null);
const previewArticleRef = ref<typeof PreviewArticle | null>(null);

function refreshGrid() {
  gridApi.value?.setGridOption('rowData', globalRowData.value);
}

function onGridReady(event: GridReadyEvent) {
  gridApi.value = event.api;
}

function onFilterChanged(event: FilterChangedEvent) {
  event.api.deselectAll();
}

watch(
  globalRowData,
  () => {
    refreshGrid();
  },
  { deep: true }
);

onMounted(() => {
  globalRowData.value.forEach(row => {
    upsertArticleStub(row);
  });
});

function normalizeUrl(url: string) {
  const trimmed = url.trim();
  if (!trimmed) throw new Error('链接不能为空');
  const hasProtocol = /^https?:\/\//i.test(trimmed);
  const normalized = hasProtocol ? trimmed : `https://${trimmed}`;
  const parsed = new URL(normalized);
  if (parsed.hostname !== 'mp.weixin.qq.com') {
    throw new Error('请输入有效的公众号文章链接!');
  }
  return parsed.toString();
}

function parseUrlParams(url: string) {
  const parsed = new URL(url);
  const params = parsed.searchParams;
  const fakeid = params.get('__biz') || SINGLE_ARTICLE_FAKEID;
  const mid = params.get('mid') || params.get('appmsgid') || `${Date.now()}`;
  const idx = params.get('idx') || params.get('itemidx') || '1';
  return { fakeid, mid: Number(mid), idx: Number(idx) || 1 };
}

function parseNumeric(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    return Number(value);
  }
  return fallback;
}

function parseCgiTime(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string') {
    if (/^\d+$/.test(value)) {
      return Number(value);
    }
    const parsed = dayjs(value);
    if (parsed.isValid()) {
      return parsed.unix();
    }
  }
  return fallback;
}

function createRow(url: string): SingleArticleRow {
  const { fakeid, mid, idx } = parseUrlParams(url);
  const timestamp = dayjs().unix();
  const aid = `${mid}_${idx}`;
  const generatedId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random()}`;
  return {
    id: generatedId,
    fakeid,
    link: url,
    title: '未命名文章',
    author_name: '--',
    digest: '',
    create_time: timestamp,
    update_time: timestamp,
    appmsgid: mid,
    itemidx: idx,
    aid,
    contentDownload: false,
    commentDownload: false,
    accountName: null,
    _status: '',
    is_deleted: false,
  };
}

async function addArticle() {
  try {
    const normalized = normalizeUrl(inputUrl.value);
    if (globalRowData.value.some(row => row.link === normalized)) {
      toast.info('提示', '该链接已存在列表中');
      return;
    }
    const row = createRow(normalized);
    globalRowData.value = [row, ...globalRowData.value];
    await upsertArticleStub(row);
    refreshGrid();
    inputUrl.value = '';
    await downloadRows([row], { silent: true });
  } catch (error: any) {
    toast.error('添加失败', error?.message || '链接格式不正确');
  }
}

function buildVirtualArticle(row: SingleArticleRow): AppMsgExWithFakeID {
  return {
    fakeid: row.fakeid,
    _status: '',
    aid: row.aid,
    album_id: '',
    appmsg_album_infos: [],
    appmsgid: row.appmsgid,
    author_name: row.author_name || '',
    ban_flag: 0,
    checking: 0,
    copyright_stat: 0,
    copyright_type: 0,
    cover: row.cover || '',
    cover_img: row.cover || '',
    cover_img_theme_color: undefined,
    create_time: row.create_time,
    digest: row.digest,
    has_red_packet_cover: 0,
    is_deleted: false,
    is_pay_subscribe: 0,
    wecoin_count: 0,
    item_show_type: 0,
    itemidx: row.itemidx,
    link: row.link,
    media_duration: '0:00',
    mediaapi_publish_status: 0,
    pic_cdn_url_1_1: row.cover || '',
    pic_cdn_url_3_4: row.cover || '',
    pic_cdn_url_16_9: row.cover || '',
    pic_cdn_url_235_1: row.cover || '',
    title: row.title,
    update_time: row.update_time,
    _single: true,
  };
}

function upsertArticleStub(row: SingleArticleRow) {
  return db.article.put(buildVirtualArticle(row), `${row.fakeid}:${row.aid}`);
}

function updateRowFromCgiData(row: SingleArticleRow, cgiData: any) {
  const now = dayjs().unix();
  const fakeid = cgiData?.bizuin || cgiData?.biz || row.fakeid;
  const appmsgid = parseNumeric(cgiData?.mid || cgiData?.appmsgid, row.appmsgid);
  const itemidx = parseNumeric(cgiData?.idx || cgiData?.itemidx, row.itemidx || 1);
  const createTime = parseCgiTime(
    cgiData?.ori_create_time || cgiData?.create_time || cgiData?.ct,
    row.create_time || now
  );
  const updateTime = parseCgiTime(
    cgiData?.update_time || cgiData?.ori_create_time || cgiData?.create_time || cgiData?.ct,
    row.update_time || createTime
  );
  const cover =
    cgiData?.cdn_url ||
    cgiData?.pic_cdn_url_235_1 ||
    cgiData?.pic_cdn_url_16_9 ||
    cgiData?.cover_img ||
    cgiData?.cover ||
    row.cover ||
    '';

  row.fakeid = fakeid;
  row.appmsgid = appmsgid;
  row.itemidx = itemidx;
  row.aid = `${appmsgid}_${itemidx}`;
  row.title = cgiData?.title || row.title;
  row.author_name = cgiData?.author || cgiData?.author_name || row.author_name || '';
  row.accountName = cgiData?.nick_name || row.accountName || null;
  row.digest = cgiData?.desc || cgiData?.digest || row.digest || '';
  row.cover = cover;
  row.create_time = createTime;
  row.update_time = updateTime;
  row.contentDownload = true;
  row._status = '正常';
  row.is_deleted = false;
}

async function hydrateSingleArticleContent(row: SingleArticleRow): Promise<boolean> {
  const privateProxyList = (preferences.value as unknown as Preferences).privateProxyList;
  const parsedUrl = new URL(row.link);
  const urlFakeid = parsedUrl.searchParams.get('__biz');
  const targetCredential = credentials.value.find(item => item.valid && item.biz === (urlFakeid || row.fakeid));
  const headers: Record<string, string> = {};
  if (targetCredential) {
    headers.cookie = `pass_ticket=${targetCredential.pass_ticket};wap_sid2=${targetCredential.wap_sid2}`;
  }
  let result;
  try {
    result = await downloadArticleHTMLFromServer(row.link, headers.cookie || '');
  } catch (error) {
    console.warn(`单篇文章(${row.title})服务端直连下载失败，尝试代理兜底:`, error);
  }

  if (!result || (result.status !== 'Success' && result.status !== 'Deleted')) {
    result = await downloadArticleHTMLWithProxyPool(row.link, row.title, true, {
      proxies: privateProxyList.length > 0 ? privateProxyList : PUBLIC_PROXY_LIST,
      headers,
      authorization: (preferences.value as unknown as Preferences).privateProxyAuthorization || '',
    });
  }

  if (result.status === 'Deleted') {
    row.is_deleted = true;
    row._status = '已删除';
    updateRow(row);
    await updateArticleStatus(row.link, '已删除');
    await articleDeleted(row.link);
    return false;
  }
  if (!result.html) {
    return false;
  }

  const [status, commentID] = validateHTMLContent(result.html);
  if (status !== 'Success') {
    row._status = commentID || '文章内容下载失败';
    updateRow(row);
    await updateArticleStatus(row.link, row._status);
    return false;
  }

  const cgiData = await parseCgiDataNew(result.html);
  if (!cgiData?.bizuin) {
    row._status = '无法解析文章 fakeid';
    updateRow(row);
    await updateArticleStatus(row.link, row._status);
    return false;
  }

  // 在更新 row 之前保存旧的 key，因为 updateRowFromCgiData 会改变 row.aid
  const oldAid = row.aid;
  updateRowFromCgiData(row, cgiData);
  const blob = new Blob([result.html], { type: 'text/html' });

  // 原子替换文章记录：在新旧 key 之间切换，防止中间异常导致记录丢失
  const oldKey = `${SINGLE_ARTICLE_FAKEID}:${oldAid}`;
  const newKey = `${row.fakeid}:${row.aid}`;
  await db.transaction('rw', db.article, async () => {
    // 先插入新记录（新 key），确保旧记录仍在
    await db.article.put(buildVirtualArticle(row), newKey);
    // 再删除旧记录
    await db.article.delete(oldKey);
  });

  // updateArticleFakeid 不再需要：原子事务已完成了旧 key 删除 + 新 key 插入
  await updateHtmlCache({
    fakeid: row.fakeid,
    url: row.link,
    title: row.title,
    file: blob,
    commentID,
  });
  await updateArticleStatus(row.link, '正常');
  await articleDeleted(row.link, false);
  updateRow(row);
  return true;
}

function getSelectedRows(): SingleArticleRow[] {
  if (!gridApi.value) return [];
  return gridApi.value.getSelectedRows() as SingleArticleRow[];
}

function updateRow(article: SingleArticleRow) {
  const rowNode = gridApi.value?.getRowNode(article.id);
  if (rowNode) {
    rowNode.updateData(article);
  }
}

const selectedArticles = shallowRef<SingleArticleRow[]>([]);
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
} = useDownloader({
  onFakeID(url: string, fakeid: string) {
    const article = globalRowData.value.find(article => article.link === url);
    if (article) {
      article.fakeid = fakeid;
      updateRow(article);

      updateArticleFakeid(url, fakeid);
    }
  },
  async onContent(url: string) {
    const article = globalRowData.value.find(article => article.link === url);
    if (article) {
      article.contentDownload = true;
      article._status = '正常';
      await updateRowFromHtml(article);

      await updateArticleStatus(url, '正常');

      // 修复之前代码逻辑错误导致的数据库状态被误设置为【已删除】
      article.is_deleted = false;
      await articleDeleted(url, false);

      updateRow(article);
    } else {
      console.warn(`${url} not found in table data when update contentDownload`);
    }
  },
  onStatusChange(url: string, status: string) {
    const article = globalRowData.value.find(article => article.link === url);
    if (article) {
      article._status = status;
      updateRow(article);

      updateArticleStatus(url, status);
    }
  },
  onDelete(url: string) {
    const article = globalRowData.value.find(article => article.link === url);
    if (article) {
      article.is_deleted = true;
      article._status = '已删除';
      updateRow(article);

      updateArticleStatus(url, '已删除');
      articleDeleted(url);
    }
  },
  onMetadata(url: string, metadata: Metadata) {
    const article = globalRowData.value.find(article => article.link === url);
    if (article) {
      article.readNum = metadata.readNum;
      article.oldLikeNum = metadata.oldLikeNum;
      article.shareNum = metadata.shareNum;
      article.likeNum = metadata.likeNum;
      article.commentNum = metadata.commentNum;

      if ((preferences.value as unknown as Preferences).downloadConfig.metadataOverrideContent) {
        // 如果同步下载文章内容，则更新相关字段
        article.contentDownload = true;
        article._status = '正常';
        updateArticleStatus(url, '正常');

        // 修复之前代码逻辑错误导致的数据库状态被误设置为【已删除】
        article.is_deleted = false;
        articleDeleted(url, false);
      }

      updateRow(article);
    } else {
      console.warn(`${url} not found in table data when update metadata`);
    }
  },
  onComment(url: string) {
    const article = globalRowData.value.find(article => article.link === url);
    if (article) {
      article.commentDownload = true;
      updateRow(article);
    } else {
      console.warn(`${url} not found in table data when update commentDownload`);
    }
  },
});

interface RowDownloadSummary {
  completed: SingleArticleRow[];
  failed: SingleArticleRow[];
  deleted: SingleArticleRow[];
}

async function downloadSingleArticleRows(targetRows: SingleArticleRow[], options: { silent?: boolean } = {}) {
  const { silent = false } = options;
  const summary: RowDownloadSummary = {
    completed: [],
    failed: [],
    deleted: [],
  };

  if (targetRows.length === 0) {
    if (!silent) {
      toast.info('提示', '请先选择至少一篇文章');
    }
    return summary;
  }

  downloadBtnLoading.value = true;
  downloadCompletedCount.value = 0;
  downloadTotalCount.value = targetRows.length;
  const startedAt = Date.now();

  try {
    await Promise.all(
      targetRows.map(async row => {
        updateRow(row);
        await upsertArticleStub(row);
      })
    );

    for (const row of targetRows) {
      try {
        const hydrated = await hydrateSingleArticleContent(row);
        if (hydrated) {
          summary.completed.push(row);
        } else if (row.is_deleted) {
          summary.deleted.push(row);
        } else {
          summary.failed.push(row);
        }
      } catch (error) {
        console.warn(`单篇文章(${row.link})直连抓取失败:`, error);
        row._status = '文章内容下载失败';
        updateRow(row);
        await updateArticleStatus(row.link, row._status);
        summary.failed.push(row);
      } finally {
        downloadCompletedCount.value = summary.completed.length + summary.failed.length + summary.deleted.length;
      }
    }

    if (!silent) {
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      const failedCount = summary.failed.length + summary.deleted.length;
      const notify = failedCount > 0 ? toast.error : toast.success;
      notify(
        failedCount > 0 ? '【文章内容】抓取未完成' : '【文章内容】抓取完成',
        `本次抓取耗时 ${seconds}秒, 成功:${summary.completed.length}, 失败:${summary.failed.length}, 检测到已被删除:${summary.deleted.length}`
      );
    }
  } finally {
    downloadBtnLoading.value = false;
  }

  return summary;
}

async function ensureSelectedContentDownloaded(): Promise<boolean> {
  if (selectedArticleUrls.value.length === 0) {
    toast.warning('提示', '请先选择文章');
    return false;
  }

  const missingContentRows = selectedArticles.value.filter(article => !article.contentDownload);
  if (missingContentRows.length === 0) {
    return true;
  }

  const directDownloadSummary = await downloadSingleArticleRows(missingContentRows, { silent: true });
  if (directDownloadSummary.failed.length === 0 && directDownloadSummary.deleted.length === 0) {
    return true;
  }
  if (directDownloadSummary.failed.length === 0) {
    toast.error('导出已停止', `有 ${directDownloadSummary.deleted.length} 篇文章已被删除，无法导出文章内容。`);
    return false;
  }

  const stillMissingContentRows = directDownloadSummary.failed;
  const missingFakeidRows = stillMissingContentRows.filter(article => article.fakeid === SINGLE_ARTICLE_FAKEID);
  if (missingFakeidRows.length > 0) {
    const fakeidStatus = await download(
      'fakeid',
      missingFakeidRows.map(article => article.link)
    );
    if (!fakeidStatus) {
      return false;
    }

    const failedFakeidCount = fakeidStatus.failed.length + fakeidStatus.deleted.length;
    if (failedFakeidCount > 0) {
      toast.error(
        '导出已停止',
        `有 ${failedFakeidCount} 篇文章无法识别 fakeid，请先点击“修复 fakeid”或换用带 __biz 的原文链接后再导出。`
      );
      return false;
    }

    const unresolvedRows = missingFakeidRows.filter(article => article.fakeid === SINGLE_ARTICLE_FAKEID);
    if (unresolvedRows.length > 0) {
      toast.error('导出已停止', `有 ${unresolvedRows.length} 篇文章 fakeid 仍未修复，无法抓取内容。`);
      return false;
    }

    await Promise.all(missingFakeidRows.map(row => upsertArticleStub(row)));
  }

  const missingContentUrls = stillMissingContentRows.map(article => article.link);
  const status = await download('html', missingContentUrls);
  if (!status) {
    return false;
  }

  const failedCount = status.failed.length + status.deleted.length + directDownloadSummary.deleted.length;
  if (failedCount > 0) {
    toast.error(
      '导出已停止',
      `有 ${failedCount} 篇文章内容抓取失败，请先处理失败文章后再导出。成功:${status.completed.length}, 失败:${status.failed.length}, 已删除:${status.deleted.length + directDownloadSummary.deleted.length}`
    );
    return false;
  }

  // 刷新已成功下载的 row 状态
  for (const url of status.completed) {
    const article = globalRowData.value.find(a => a.link === url);
    if (article && !article.contentDownload) {
      article.contentDownload = true;
      article._status = '正常';
      await updateRowFromHtml(article);
      await updateArticleStatus(url, '正常');
      article.is_deleted = false;
      await articleDeleted(url, false);
      updateRow(article);
    }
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

async function downloadRows(targetRows: SingleArticleRow[], options: { silent?: boolean } = {}) {
  await downloadSingleArticleRows(targetRows, options);
}

async function updateRowFromHtml(row: SingleArticleRow) {
  const cache = await getHtmlCache(row.link);
  if (!cache) return;
  const html = await cache.file.text();
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const title = doc.querySelector('#activity-name')?.textContent?.trim();
  const author =
    doc.querySelector('#js_author_name')?.textContent?.trim() || doc.querySelector('#js_name')?.textContent?.trim();
  const digest = doc.querySelector('#js_content')?.textContent?.trim()?.slice(0, 160) || row.digest;
  const cover =
    doc.querySelector<HTMLImageElement>('#js_cover')?.getAttribute('data-src') ||
    doc.querySelector<HTMLMetaElement>('meta[property="og:image"]')?.getAttribute('content') ||
    row.cover ||
    '';
  const publishText = doc.querySelector('#publish_time')?.textContent?.trim();
  const ctMatch = html.match(/var ct = "(?<ts>\d+)";/);

  if (title) row.title = title;
  if (author) row.author_name = author;
  row.accountName = doc.querySelector('#js_name')?.textContent?.trim() || row.accountName || null;
  row.digest = digest || '';
  row.cover = cover;

  if (ctMatch?.groups?.ts) {
    row.update_time = Number(ctMatch.groups.ts);
  } else if (publishText) {
    const parsed = dayjs(publishText);
    if (parsed.isValid()) {
      row.update_time = parsed.unix();
    }
  }

  await db.article.put(
    {
      ...buildVirtualArticle(row),
      digest: row.digest,
      cover: cover,
      cover_img: cover,
      pic_cdn_url_1_1: cover,
      pic_cdn_url_3_4: cover,
      pic_cdn_url_16_9: cover,
      pic_cdn_url_235_1: cover,
    },
    `${row.fakeid}:${row.aid}`
  );
}

function previewRow(row: SingleArticleRow) {
  if (!row.contentDownload) {
    toast.warning('提示', '请先抓取该文章内容');
    return;
  }
  const article = buildVirtualArticle(row) as AppMsgExWithFakeID;
  previewArticleRef.value?.open(article);
}

const {
  loading: exportBtnLoading,
  phase: exportPhase,
  completed_count: exportCompletedCount,
  total_count: exportTotalCount,
  exportFile,
} = useExporter();

async function deleteRowData(row: SingleArticleRow) {
  const key = `${row.fakeid}:${row.aid}`;
  await db.transaction('rw', ['article', 'html'], async () => {
    await db.article.delete(key);
    await db.html.delete(row.link);
  });
}

async function removeRows() {
  const selectedRows = getSelectedRows();
  if (selectedRows.length === 0) {
    toast.info('提示', '请选择要移除的文章');
    return;
  }
  try {
    await Promise.all(selectedRows.map(row => deleteRowData(row)));
    globalRowData.value = globalRowData.value.filter(row => !selectedRows.some(sel => sel.id === row.id));
    gridApi.value?.deselectAll();
    refreshGrid();
    toast.success('移除成功', `已移除 ${selectedRows.length} 篇文章`);
  } catch (error: any) {
    toast.error('移除失败', error?.message || '删除本地缓存时出错');
  }
}
</script>

<template>
  <div class="h-full">
    <BasePageHeader title="单篇文章下载" />

    <div class="flex h-full flex-col">
      <!-- Toolbar -->
      <header class="flex flex-col gap-3 border-b border-slate-200/80 dark:border-slate-800/80 px-4 py-3">
        <!-- URL input -->
        <div class="flex gap-2">
          <UInput
            v-model="inputUrl"
            placeholder="粘贴公众号文章链接，按回车或点击添加"
            class="flex-1 font-mono text-sm"
            size="sm"
            @keyup.enter="addArticle"
          />
          <UButton color="blue" size="sm" icon="i-lucide:plus" @click="addArticle">添加</UButton>
        </div>

        <!-- Action buttons -->
        <div class="flex flex-wrap items-center gap-2">
          <!-- Download -->
          <div class="flex items-center gap-1.5">
            <UDropdown
              :items="[
                [
                  {
                    label: '修复 fakeid',
                    icon: 'i-lucide:wrench',
                    click: () => download('fakeid', selectedArticleUrls),
                  },
                ],
                [
                  {
                    label: '文章内容',
                    icon: 'i-lucide:file-down',
                    click: () => downloadRows(selectedArticles),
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

          <!-- Export -->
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

          <!-- Remove -->
          <UButton
            color="rose"
            variant="outline"
            size="sm"
            icon="i-lucide:trash-2"
            :disabled="selectedArticleUrls.length === 0"
            @click="removeRows"
          >
            移除
          </UButton>
        </div>
      </header>

      <!-- Table -->
      <div class="flex-1 overflow-hidden">
        <ag-grid-vue
          class="h-full w-full"
          :rowData="globalRowData"
          :columnDefs="columnDefs"
          :gridOptions="gridOptions"
          @grid-ready="onGridReady"
          @filter-changed="onFilterChanged"
          @selection-changed="onSelectionChanged"
        />
      </div>
    </div>

    <PreviewArticle ref="previewArticleRef" />
  </div>
</template>
