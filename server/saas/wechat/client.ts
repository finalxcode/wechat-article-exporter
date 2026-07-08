import { USER_AGENT } from '~/config';
import type { CookieEntity } from '~/server/utils/CookieStore';
import { fetchMpText } from '~/server/utils/mp-fetch';
import type { AppMsgPublishResponse } from '~/types/types';
import { loadEncryptedWechatSession, type WechatSessionPayload } from './session';

function stringifyCookie(cookies: unknown[]): string {
  return (cookies as CookieEntity[])
    .filter(cookie => cookie.value && cookie.value !== 'EXPIRED')
    .map(cookie => `${cookie.name}=${cookie.value}`)
    .join('; ');
}

export async function loadWechatRequestCredential(authKey: string): Promise<{
  token: string;
  cookie: string;
  payload: WechatSessionPayload;
} | null> {
  const payload = await loadEncryptedWechatSession(authKey);
  if (!payload) {
    return null;
  }

  return {
    token: payload.token,
    cookie: stringifyCookie(payload.cookies),
    payload,
  };
}

export async function fetchLatestPublishPage(options: {
  fakeid: string;
  token: string;
  cookie: string;
  count?: number;
}): Promise<AppMsgPublishResponse> {
  const params = new URLSearchParams({
    sub: 'list',
    search_field: 'null',
    begin: '0',
    count: String(options.count || 20),
    query: '',
    fakeid: options.fakeid,
    type: '101_1',
    free_publish_type: '1',
    sub_action: 'list_ex',
    token: options.token,
    lang: 'zh_CN',
    f: 'json',
    ajax: '1',
  });

  const response = await fetch(`https://mp.weixin.qq.com/cgi-bin/appmsgpublish?${params.toString()}`, {
    headers: {
      Cookie: options.cookie,
      Referer: 'https://mp.weixin.qq.com/',
      Origin: 'https://mp.weixin.qq.com',
      'User-Agent': USER_AGENT,
      'Accept-Encoding': 'identity',
    },
    signal: AbortSignal.timeout(30_000),
  });

  if (!response.ok) {
    throw new Error(`WeChat appmsgpublish failed: ${response.status}`);
  }

  return (await response.json()) as AppMsgPublishResponse;
}

export async function fetchArticleHtmlForArchive(url: string, cookie: string): Promise<string> {
  return await fetchMpText(url, {
    cookie,
    timeoutMs: 30_000,
  });
}
