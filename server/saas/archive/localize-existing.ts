import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { normalizeHtml } from '#shared/utils/html';
import { getMysqlPool, getSaasDb } from '../db/client';
import { archivedArticles, articleContents, wechatSessions } from '../db/schema';
import { decryptJson } from '../security/crypto';
import { readArtifact, writeArtifact } from '../storage/artifacts';
import { fetchArticleHtmlForArchive } from '../wechat/client';
import type { WechatSessionPayload } from '../wechat/session';
import { localizeArchiveResources } from './resources';

function cookieStringFromPayload(payload: { cookies: unknown[] }): string {
  return payload.cookies
    .filter((cookie: any) => cookie?.value && cookie.value !== 'EXPIRED')
    .map((cookie: any) => `${cookie.name}=${cookie.value}`)
    .join('; ');
}

async function loadActiveCookie(userId: string): Promise<string> {
  const [session] = await getSaasDb()
    .select()
    .from(wechatSessions)
    .where(
      and(
        eq(wechatSessions.userId, userId),
        eq(wechatSessions.status, 'active'),
        isNotNull(wechatSessions.encryptedPayload)
      )
    )
    .limit(1);

  if (!session?.encryptedPayload) {
    throw new Error('WECHAT_SESSION_REQUIRED');
  }

  return cookieStringFromPayload(decryptJson<WechatSessionPayload>(session.encryptedPayload));
}

async function readArtifactText(storageKey: string): Promise<string | null> {
  try {
    return (await readArtifact(storageKey)).toString('utf8');
  } catch (error: any) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
}

async function main() {
  if (!process.env.DATABASE_URL && process.env.NODE_ENV !== 'production') {
    console.warn('DATABASE_URL is not set; running archive resource localization in noop validation mode.');
    console.log(JSON.stringify({ processed: 0, localized: 0, skipped: 0, failed: 0 }, null, 2));
    return;
  }

  const db = getSaasDb();
  const rows = await db
    .select({
      article: archivedArticles,
      content: articleContents,
    })
    .from(articleContents)
    .innerJoin(archivedArticles, eq(articleContents.archivedArticleId, archivedArticles.id))
    .where(and(eq(archivedArticles.archiveStatus, 'archived'), isNull(articleContents.resourceManifestStorageKey)));

  let localized = 0;
  let skipped = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      const htmlStorageKey = row.content.markdownStorageKey || row.content.rawHtmlStorageKey;
      if (!htmlStorageKey || !row.content.markdownStorageKey) {
        skipped++;
        continue;
      }

      let sourceHtml = await readArtifactText(htmlStorageKey);
      if (!sourceHtml) {
        const cookie = await loadActiveCookie(row.article.userId);
        const rawHtml = await fetchArticleHtmlForArchive(row.article.url, cookie);
        if (row.content.rawHtmlStorageKey) {
          await writeArtifact(row.content.rawHtmlStorageKey, rawHtml);
        }
        sourceHtml = normalizeHtml(rawHtml, 'html');
      }

      const normalizedHtml = sourceHtml.includes('<!DOCTYPE html') ? sourceHtml : normalizeHtml(sourceHtml, 'html');
      const result = await localizeArchiveResources({
        userId: row.article.userId,
        articleId: row.article.id,
        html: normalizedHtml,
      });

      await writeArtifact(row.content.markdownStorageKey, result.html);
      await db
        .update(articleContents)
        .set({
          resourceManifestStorageKey: result.manifestStorageKey,
          updatedAt: new Date(),
        })
        .where(eq(articleContents.id, row.content.id));

      localized++;
    } catch (error) {
      failed++;
      console.error(`Failed to localize archive resources: ${row.article.id}`, error);
    }
  }

  console.log(
    JSON.stringify(
      {
        processed: rows.length,
        localized,
        skipped,
        failed,
      },
      null,
      2
    )
  );
  await getMysqlPool().end();
}

main().catch(async error => {
  console.error(error);
  await getMysqlPool()
    .end()
    .catch(() => {});
  process.exit(1);
});
