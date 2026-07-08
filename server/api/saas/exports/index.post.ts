import { requireCurrentSaasUser } from '~/server/saas/auth/session';
import { createLlmWikiExport } from '~/server/saas/exports/llm-wiki';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);

  try {
    return await createLlmWikiExport(user, await readBody(event));
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 400,
      statusMessage: error instanceof Error ? error.message : 'Invalid export request',
    });
  }
});
