import { request } from '#shared/utils/request';

export interface LlmWikiExportScope {
  accountId?: string;
  articleIds?: string[];
  tier?: string;
  learningStatus?: string;
  archiveStatus?: string;
  limit?: number;
}

export interface LlmWikiExportJob {
  id: string;
  status: string;
  scope: LlmWikiExportScope | null;
  articleCount: number;
  manifest: unknown;
  artifactStorageKey: string | null;
  failureReason: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  downloadUrl: string | null;
}

export async function listLlmWikiExports() {
  return await request<{ exports: LlmWikiExportJob[] }>('/api/saas/exports');
}

export async function createLlmWikiExport(scope: LlmWikiExportScope) {
  return await request<LlmWikiExportJob>('/api/saas/exports', {
    method: 'POST',
    body: scope,
  });
}
