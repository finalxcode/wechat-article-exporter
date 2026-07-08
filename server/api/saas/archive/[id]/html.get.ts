import { getArchivedArticleDetail } from '~/server/saas/archive/search';
import { requireCurrentSaasUser } from '~/server/saas/auth/session';
import { readArtifact } from '~/server/saas/storage/artifacts';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Article id is required',
    });
  }

  const article = await getArchivedArticleDetail(user.id, id);

  if (!article.markdownStorageKey) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Archived HTML preview not found',
    });
  }

  const html = await readArtifact(article.markdownStorageKey);
  setHeader(event, 'content-type', 'text/html; charset=utf-8');
  setHeader(event, 'cache-control', 'private, max-age=300');
  return html.toString('utf8');
});
