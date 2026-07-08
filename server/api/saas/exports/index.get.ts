import { requireCurrentSaasUser } from '~/server/saas/auth/session';
import { listLlmWikiExports } from '~/server/saas/exports/llm-wiki';

export default defineEventHandler(async event => {
  const user = await requireCurrentSaasUser(event);
  return {
    exports: await listLlmWikiExports(user.id),
  };
});
