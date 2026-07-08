import { request } from '#shared/utils/request';

export interface ArchiveSearchParams {
  accountId?: string;
  title?: string;
  keyword?: string;
  status?: string;
  publishFrom?: string;
  publishTo?: string;
  page?: number;
  pageSize?: number;
}

export interface ArchivedArticle {
  id: string;
  monitoredAccountId: string | null;
  accountNickname: string | null;
  accountAlias: string | null;
  fakeid: string;
  aid: string;
  url: string;
  title: string;
  author: string | null;
  digest: string | null;
  coverUrl: string | null;
  publishAt: string | null;
  archiveStatus: string;
  archiveFailureReason: string | null;
  enrichmentStatus: string;
  enrichmentFailureReason: string | null;
  summaryStatus: string;
  learningStatus: string;
  contentRole: string;
  lifecycle: string;
  tier: string;
  hasContent: boolean;
  preview: string;
  createdAt: string;
  updatedAt: string;
}

export interface ArchivedArticleDetail extends ArchivedArticle {
  rawHtmlStorageKey: string | null;
  markdownStorageKey: string | null;
  normalizedText: string;
  resourceManifestStorageKey: string | null;
  metrics: unknown;
  commentsStorageKey: string | null;
}

export interface ArchiveSearchResponse {
  articles: ArchivedArticle[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
}

export interface ArchiveReviewPatch {
  summaryStatus?: string;
  learningStatus?: string;
  contentRole?: string;
  lifecycle?: string;
  tier?: string;
}

export async function searchArchivedArticles(params: ArchiveSearchParams) {
  return await request<ArchiveSearchResponse>('/api/saas/archive', {
    query: params,
  });
}

export async function getArchivedArticleDetail(id: string) {
  return await request<ArchivedArticleDetail>(`/api/saas/archive/${id}`);
}

export async function updateArchivedArticleReview(id: string, patch: ArchiveReviewPatch) {
  return await request<ArchivedArticleDetail>(`/api/saas/archive/${id}`, {
    method: 'PATCH',
    body: patch,
  });
}
