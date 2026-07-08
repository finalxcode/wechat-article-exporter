import { requireCurrentSaasUser } from '~/server/saas/auth/session';
import { deleteMonitorAccount } from '~/server/saas/monitor/accounts';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Account id is required' });
  }

  await deleteMonitorAccount(user.id, id);
  return { ok: true };
});
