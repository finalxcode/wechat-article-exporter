import { readArchiveResourceManifest } from '~/server/saas/archive/resources';
import { getArchivedArticleDetail } from '~/server/saas/archive/search';
import { requireCurrentSaasUser } from '~/server/saas/auth/session';
import { readArtifact } from '~/server/saas/storage/artifacts';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);
  const id = getRouterParam(event, 'id');
  const resourceId = getRouterParam(event, 'resourceId');

  if (!id || !resourceId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Article id and resource id are required',
    });
  }

  const article = await getArchivedArticleDetail(user.id, id);
  if (!article.resourceManifestStorageKey) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Resource manifest not found',
    });
  }

  const manifest = await readArchiveResourceManifest(article.resourceManifestStorageKey);
  const resource = manifest.resources.find(entry => entry.id === resourceId);
  if (!resource || resource.status !== 'downloaded' || !resource.storageKey) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Archive resource not found',
    });
  }

  const data = await readArtifact(resource.storageKey);
  setHeader(event, 'content-type', resource.contentType || 'application/octet-stream');
  setHeader(event, 'cache-control', 'private, max-age=86400');
  return data;
});
