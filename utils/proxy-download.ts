import { request } from '#shared/utils/request';

/**
 * 使用代理下载资源。
 * 这个 helper 保持和合集下载一致的请求形态，供文章内容抓取兜底复用。
 */
export async function downloadAssetWithProxy<T extends Blob | string>(
  url: string,
  proxy: string | undefined,
  _withCredential = false,
  timeout = 30,
  requestHeaders: Record<string, string> = {},
  authorization = ''
) {
  // Caller must provide headers (including cookie from auto-detect-credentials).
  // We deliberately avoid reading legacy localStorage('credentials') here.
  const headers: Record<string, string> = { ...requestHeaders };

  let targetURL = proxy
    ? `${proxy}?url=${encodeURIComponent(url)}&headers=${encodeURIComponent(JSON.stringify(headers))}&authorization=${authorization}`
    : url;
  targetURL = targetURL.replace(/^http:\/\//, 'https://');

  return await request<T>(targetURL, {
    timeout: timeout * 1000,
    referrerPolicy: 'unsafe-url',
  });
}
