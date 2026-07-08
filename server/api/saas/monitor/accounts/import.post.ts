import { requireCurrentSaasUser } from '~/server/saas/auth/session';
import { importMonitorAccounts } from '~/server/saas/monitor/accounts';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);
  const body = await readBody(event);

  try {
    return await importMonitorAccounts(user, body);
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 400,
      statusMessage: error instanceof Error ? error.message : 'Invalid account manifest',
    });
  }
});
