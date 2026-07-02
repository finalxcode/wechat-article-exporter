import { request } from '#shared/utils/request';

export interface ServerArticleHtmlResult {
  status: 'Success' | 'Deleted' | 'Exception' | 'Error';
  html?: string;
  commentID?: string | null;
  resolvedFakeid?: string;
  errorCode?: string;
  errorMessage?: string;
}

export async function downloadArticleHTMLFromServer(
  url: string,
  cookie = '',
  timeoutMs = 30_000
): Promise<ServerArticleHtmlResult> {
  return request<ServerArticleHtmlResult>('/api/web/article/html', {
    method: 'POST',
    body: {
      url,
      cookie,
      timeoutMs,
    },
  });
}
