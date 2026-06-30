import { request } from '#shared/utils/request';

/**
 * 使用代理下载资源。
 * 这个 helper 保持和合集下载一致的请求形态，供文章内容抓取兜底复用。
 */
export async function downloadAssetWithProxy<T extends Blob | string>(
  url: string,
  proxy: string | undefined,
  withCredential = false,
  timeout = 30,
  requestHeaders: Record<string, string> = {},
  authorization = ''
) {
  const headers: Record<string, string> = { ...requestHeaders };
  if (withCredential) {
    try {
      const credentials = JSON.parse(window.localStorage.getItem('credentials')!);
      if (!headers.cookie) {
        headers.cookie = `pass_ticket=${credentials.pass_ticket};wap_sid2=${credentials.wap_sid2}`;
      }
    } catch (e) {}
  }

  let targetURL = proxy
    ? `${proxy}?url=${encodeURIComponent(url)}&headers=${encodeURIComponent(JSON.stringify(headers))}&authorization=${authorization}`
    : url;
  targetURL = targetURL.replace(/^http:\/\//, 'https://');

  return await request<T>(targetURL, {
    timeout: timeout * 1000,
    referrerPolicy: 'unsafe-url',
  });
}
