import { requireCurrentSaasUser } from '~/server/saas/auth/session';
import { getMonitorAccountUsage, listMonitorAccounts } from '~/server/saas/monitor/accounts';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);
  const [accounts, usage] = await Promise.all([listMonitorAccounts(user.id), getMonitorAccountUsage(user)]);

  return {
    accounts,
    usage,
  };
});
