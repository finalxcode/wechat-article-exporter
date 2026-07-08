import { updateArchivedArticleReview } from '~/server/saas/archive/search';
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

  try {
    return await updateArchivedArticleReview(user.id, id, await readBody(event));
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 400,
      statusMessage: error instanceof Error ? error.message : 'Invalid archive review patch',
    });
  }
});
