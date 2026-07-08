import { searchArchivedArticles } from '~/server/saas/archive/search';
import { requireCurrentSaasUser } from '~/server/saas/auth/session';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);
  const query = getQuery(event);

  try {
    return await searchArchivedArticles(user.id, query);
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 400,
      statusMessage: error instanceof Error ? error.message : 'Invalid archive search query',
    });
  }
});
