import { createHash, randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { normalizeHtml, validateHTMLContent } from '#shared/utils/html';
import type { AppMsgEx } from '~/types/types';
import { localizeArchiveResources } from '../archive/resources';
import { getSaasDb } from '../db/client';
import { archivedArticles, articleContents } from '../db/schema';
import { articleStorageKey, writeArtifact } from '../storage/artifacts';

export interface ArchiveArticleOptions {
  userId: string;
  monitoredAccountId: string;
  fakeid: string;
  article: AppMsgEx;
  html: string;
  cookie?: string;
}

function hashContent(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

export async function isArticleArchived(userId: string, fakeid: string, aid: string): Promise<boolean> {
  const [existing] = await getSaasDb()
    .select({ id: archivedArticles.id })
    .from(archivedArticles)
    .where(and(eq(archivedArticles.userId, userId), eq(archivedArticles.fakeid, fakeid), eq(archivedArticles.aid, aid)))
    .limit(1);

  return Boolean(existing);
}

export async function archiveArticle(options: ArchiveArticleOptions): Promise<{
  archived: boolean;
  reason?: string;
}> {
  const [status, validationMessage] = validateHTMLContent(options.html);
  const db = getSaasDb();
  const now = new Date();
  const articleId = randomUUID();

  if (status !== 'Success') {
    await db.insert(archivedArticles).values({
      id: articleId,
      userId: options.userId,
      monitoredAccountId: options.monitoredAccountId,
      fakeid: options.fakeid,
      aid: options.article.aid,
      url: options.article.link,
      title: options.article.title,
      author: options.article.author_name || null,
      digest: options.article.digest || null,
      coverUrl: options.article.cover || options.article.cover_img || null,
      publishAt: options.article.create_time ? new Date(options.article.create_time * 1000) : null,
      archiveStatus: status === 'Deleted' ? 'deleted' : 'failed',
      failureReason: validationMessage || status,
      createdAt: now,
      updatedAt: now,
    });
    return { archived: false, reason: validationMessage || status };
  }

  const rawHtmlStorageKey = articleStorageKey(options.userId, articleId, 'raw.html');
  const normalizedHtmlStorageKey = articleStorageKey(options.userId, articleId, 'article.html');
  const normalizedText = normalizeHtml(options.html, 'text');
  let normalizedHtml = normalizeHtml(options.html, 'html');
  const localized = await localizeArchiveResources({
    userId: options.userId,
    articleId,
    html: normalizedHtml,
    cookie: options.cookie,
  });
  normalizedHtml = localized.html;
  const contentHash = hashContent(normalizedText || options.html);

  await writeArtifact(rawHtmlStorageKey, options.html);
  await writeArtifact(normalizedHtmlStorageKey, normalizedHtml);

  await db.insert(archivedArticles).values({
    id: articleId,
    userId: options.userId,
    monitoredAccountId: options.monitoredAccountId,
    fakeid: options.fakeid,
    aid: options.article.aid,
    url: options.article.link,
    title: options.article.title,
    author: options.article.author_name || null,
    digest: options.article.digest || null,
    coverUrl: options.article.cover || options.article.cover_img || null,
    publishAt: options.article.create_time ? new Date(options.article.create_time * 1000) : null,
    contentHash,
    archiveStatus: 'archived',
    createdAt: now,
    updatedAt: now,
  });

  await db.insert(articleContents).values({
    id: randomUUID(),
    userId: options.userId,
    archivedArticleId: articleId,
    rawHtmlStorageKey,
    markdownStorageKey: normalizedHtmlStorageKey,
    normalizedText,
    resourceManifestStorageKey: localized.manifestStorageKey,
    createdAt: now,
    updatedAt: now,
  });

  return { archived: true };
}
