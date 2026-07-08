import { requireSaasAdmin } from '~/server/saas/auth/admin';
import { parseFeatureEntitlementPatch, setUserFeatureEntitlement } from '~/server/saas/entitlements/permissions';

export default defineEventHandler(async event => {
  const admin = await requireSaasAdmin(event);
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'User id is required',
    });
  }

  try {
    return await setUserFeatureEntitlement(id, parseFeatureEntitlementPatch(await readBody(event)), admin.id);
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 400,
      statusMessage: error instanceof Error ? error.message : 'Invalid feature entitlement patch',
    });
  }
});
