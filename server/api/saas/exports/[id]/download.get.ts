import { requireCurrentSaasUser } from '~/server/saas/auth/session';
import { getLlmWikiExport } from '~/server/saas/exports/llm-wiki';
import { readArtifact } from '~/server/saas/storage/artifacts';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Export id is required',
    });
  }

  const job = await getLlmWikiExport(user.id, id);
  if (job.status !== 'completed' || !job.artifactStorageKey) {
    throw createError({
      statusCode: 409,
      statusMessage: 'Export artifact is not ready',
    });
  }

  const artifact = await readArtifact(job.artifactStorageKey);
  setHeader(event, 'content-type', 'application/zip');
  setHeader(event, 'content-disposition', `attachment; filename="llm-wiki-${job.id}.zip"`);
  return artifact;
});
