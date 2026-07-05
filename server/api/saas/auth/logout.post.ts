import { defineEventHandler } from 'h3';
import { clearAppSession, requireCurrentSaasUser } from '~/server/saas/auth/session';

export default defineEventHandler(async event => {
  await requireCurrentSaasUser(event);
  await clearAppSession(event);
  return { ok: true };
});
