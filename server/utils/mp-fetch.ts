import { createError } from 'h3';
import { USER_AGENT } from '~/config';

const ALLOWED_MP_HOSTS = new Set(['mp.weixin.qq.com']);

export interface MpFetchOptions {
  cookie?: string;
  timeoutMs?: number;
}

export function normalizeAllowedMpUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw createError({
      statusCode: 400,
      statusMessage: '非法 URL',
    });
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw createError({
      statusCode: 400,
      statusMessage: '仅支持 HTTP/HTTPS URL',
    });
  }

  if (!ALLOWED_MP_HOSTS.has(parsed.hostname)) {
    throw createError({
      statusCode: 400,
      statusMessage: '不允许的 URL：仅支持微信公众平台文章域名',
    });
  }

  parsed.protocol = 'https:';
  return parsed.toString();
}

export async function fetchMpText(rawUrl: string, options: MpFetchOptions = {}): Promise<string> {
  const url = normalizeAllowedMpUrl(rawUrl);
  const headers = new Headers({
    Referer: 'https://mp.weixin.qq.com/',
    Origin: 'https://mp.weixin.qq.com',
    'User-Agent': USER_AGENT,
    'Accept-Encoding': 'identity',
  });

  if (options.cookie) {
    headers.set('Cookie', options.cookie);
  }

  const resp = await fetch(url, {
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(options.timeoutMs || 30_000),
  });

  if (resp.status >= 300 && resp.status < 400) {
    throw createError({
      statusCode: 502,
      statusMessage: `目标 URL 发生重定向 (status=${resp.status})，已拒绝以防止 SSRF`,
    });
  }

  if (!resp.ok) {
    throw createError({
      statusCode: resp.status,
      statusMessage: `微信请求失败: ${resp.status}`,
    });
  }

  return resp.text();
}
