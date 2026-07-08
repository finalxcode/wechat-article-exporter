import dayjs from 'dayjs';
import { request } from '#shared/utils/request';
import { createWechatSaasSession, setAppSessionCookie } from '~/server/saas/auth/session';
import { storeEncryptedWechatSession } from '~/server/saas/wechat/session';
import { cookieStore } from '~/server/utils/CookieStore';
import { getAuthKeyFromRequest } from '~/server/utils/proxy-request';

export default defineEventHandler(async event => {
  const authKey = getAuthKeyFromRequest(event);
  if (!authKey) {
    throw createError({ statusCode: 401, statusMessage: 'WeChat login required' });
  }

  const accountCookie = await cookieStore.getAccountCookie(authKey);
  if (!accountCookie) {
    throw createError({ statusCode: 401, statusMessage: 'WeChat login expired' });
  }

  let userName = '';
  try {
    const info = await request<{ user_name?: string }>('/api/web/mp/info', {
      headers: {
        Cookie: `auth-key=${authKey}`,
      },
    });
    userName = info.user_name || '';
  } catch (error) {
    console.warn('load WeChat account identity for SaaS session failed:', error);
  }

  const { user, token, expiresAt } = await createWechatSaasSession(userName || authKey);
  setAppSessionCookie(event, token, expiresAt);

  try {
    await storeEncryptedWechatSession({
      userId: user.id,
      authKey,
      payload: accountCookie.toJSON(),
      expiresAt: dayjs().add(4, 'days').toDate(),
    });
  } catch (error) {
    console.warn('store SaaS WeChat session failed:', error);
  }

  return { ok: true, userId: user.id };
});
