import { getArchivedArticleDetail } from '~/server/saas/archive/search';
import { requireCurrentSaasUser } from '~/server/saas/auth/session';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Article id is required',
    });
  }

  return await getArchivedArticleDetail(user.id, id);
});
