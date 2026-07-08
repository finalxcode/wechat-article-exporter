import { requireCurrentSaasUser } from '~/server/saas/auth/session';
import { updateMonitorAccount } from '~/server/saas/monitor/accounts';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);
  const id = getRouterParam(event, 'id');
  const body = await readBody<{ syncEnabled?: boolean }>(event);

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Account id is required' });
  }
  if (typeof body?.syncEnabled !== 'boolean') {
    throw createError({ statusCode: 400, statusMessage: 'syncEnabled must be boolean' });
  }

  await updateMonitorAccount(user.id, id, { syncEnabled: body.syncEnabled });
  return { ok: true };
});
