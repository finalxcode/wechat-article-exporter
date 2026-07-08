import { requireSaasAdmin } from '~/server/saas/auth/admin';
import { listSaasUsersForAdmin } from '~/server/saas/entitlements/permissions';

export default defineEventHandler(async event => {
  await requireSaasAdmin(event);

  return {
    users: await listSaasUsersForAdmin(),
  };
});
