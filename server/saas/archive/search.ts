import { and, count, desc, eq, gte, like, lte, or, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { getSaasDb } from '../db/client';
import { archivedArticles, articleContents, articleEnrichments, monitoredAccounts } from '../db/schema';

const searchQuerySchema = z.object({
  accountId: z.string().trim().optional(),
  title: z.string().trim().optional(),
  keyword: z.string().trim().optional(),
  status: z.string().trim().optional(),
  publishFrom: z.string().trim().optional(),
  publishTo: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const reviewPatchSchema = z
  .object({
    summaryStatus: z.enum(['pending', 'generated', 'reviewed', 'skipped']).optional(),
    learningStatus: z.enum(['new', 'reviewing', 'learned', 'ignored']).optional(),
    contentRole: z.enum(['reference', 'concept', 'case', 'tutorial', 'opinion']).optional(),
    lifecycle: z.enum(['active', 'evergreen', 'outdated', 'archived']).optional(),
    tier: z.enum(['standard', 'important', 'core']).optional(),
  })
  .strict();

export type ArchiveSearchQuery = z.input<typeof searchQuerySchema>;
export type ArchiveReviewPatch = z.infer<typeof reviewPatchSchema>;

function toDate(value?: string) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function contains(value: string) {
  return `%${value.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`;
}

function buildFilters(userId: string, query: z.infer<typeof searchQuerySchema>) {
  const filters: SQL[] = [eq(archivedArticles.userId, userId)];
  const from = toDate(query.publishFrom);
  const to = toDate(query.publishTo);

  if (query.accountId) {
    filters.push(eq(archivedArticles.monitoredAccountId, query.accountId));
  }
  if (query.status) {
    filters.push(eq(archivedArticles.archiveStatus, query.status));
  }
  if (query.title) {
    filters.push(like(archivedArticles.title, contains(query.title)));
  }
  if (from) {
    filters.push(gte(archivedArticles.publishAt, from));
  }
  if (to) {
    filters.push(lte(archivedArticles.publishAt, to));
  }
  if (query.keyword) {
    const pattern = contains(query.keyword);
    filters.push(
      or(
        like(archivedArticles.title, pattern),
        like(archivedArticles.digest, pattern),
        like(articleContents.normalizedText, pattern)
      )!
    );
  }

  return and(...filters);
}

function toListItem(row: {
  article: typeof archivedArticles.$inferSelect;
  account: typeof monitoredAccounts.$inferSelect | null;
  content: typeof articleContents.$inferSelect | null;
  enrichment: typeof articleEnrichments.$inferSelect | null;
}) {
  return {
    id: row.article.id,
    monitoredAccountId: row.article.monitoredAccountId,
    accountNickname: row.account?.nickname || null,
    accountAlias: row.account?.alias || null,
    fakeid: row.article.fakeid,
    aid: row.article.aid,
    url: row.article.url,
    title: row.article.title,
    author: row.article.author,
    digest: row.article.digest,
    coverUrl: row.article.coverUrl,
    publishAt: row.article.publishAt,
    archiveStatus: row.article.archiveStatus,
    archiveFailureReason: row.article.failureReason,
    enrichmentStatus: row.enrichment?.status || 'none',
    enrichmentFailureReason: row.enrichment?.failureReason || null,
    summaryStatus: row.article.summaryStatus,
    learningStatus: row.article.learningStatus,
    contentRole: row.article.contentRole,
    lifecycle: row.article.lifecycle,
    tier: row.article.tier,
    hasContent: Boolean(row.content?.normalizedText),
    preview: row.content?.normalizedText?.slice(0, 240) || row.article.digest || '',
    createdAt: row.article.createdAt,
    updatedAt: row.article.updatedAt,
  };
}

export async function searchArchivedArticles(userId: string, rawQuery: ArchiveSearchQuery) {
  const query = searchQuerySchema.parse(rawQuery);
  const offset = (query.page - 1) * query.pageSize;
  const where = buildFilters(userId, query);
  const db = getSaasDb();

  const [rows, totalRows] = await Promise.all([
    db
      .select({
        article: archivedArticles,
        account: monitoredAccounts,
        content: articleContents,
        enrichment: articleEnrichments,
      })
      .from(archivedArticles)
      .leftJoin(monitoredAccounts, eq(archivedArticles.monitoredAccountId, monitoredAccounts.id))
      .leftJoin(articleContents, eq(archivedArticles.id, articleContents.archivedArticleId))
      .leftJoin(articleEnrichments, eq(archivedArticles.id, articleEnrichments.archivedArticleId))
      .where(where)
      .orderBy(desc(archivedArticles.publishAt), desc(archivedArticles.createdAt))
      .limit(query.pageSize)
      .offset(offset),
    db
      .select({ value: count() })
      .from(archivedArticles)
      .leftJoin(articleContents, eq(archivedArticles.id, articleContents.archivedArticleId))
      .where(where),
  ]);

  return {
    articles: rows.map(toListItem),
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      total: totalRows[0]?.value || 0,
    },
  };
}

export async function getArchivedArticleDetail(userId: string, articleId: string) {
  const [row] = await getSaasDb()
    .select({
      article: archivedArticles,
      account: monitoredAccounts,
      content: articleContents,
      enrichment: articleEnrichments,
    })
    .from(archivedArticles)
    .leftJoin(monitoredAccounts, eq(archivedArticles.monitoredAccountId, monitoredAccounts.id))
    .leftJoin(articleContents, eq(archivedArticles.id, articleContents.archivedArticleId))
    .leftJoin(articleEnrichments, eq(archivedArticles.id, articleEnrichments.archivedArticleId))
    .where(and(eq(archivedArticles.userId, userId), eq(archivedArticles.id, articleId)))
    .limit(1);

  if (!row) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Archived article not found',
    });
  }

  return {
    ...toListItem(row),
    rawHtmlStorageKey: row.content?.rawHtmlStorageKey || null,
    markdownStorageKey: row.content?.markdownStorageKey || null,
    normalizedText: row.content?.normalizedText || '',
    resourceManifestStorageKey: row.content?.resourceManifestStorageKey || null,
    metrics: row.enrichment?.metricsJson || null,
    commentsStorageKey: row.enrichment?.commentsStorageKey || null,
  };
}

export async function updateArchivedArticleReview(userId: string, articleId: string, rawPatch: unknown) {
  const patch = reviewPatchSchema.parse(rawPatch);
  const values = {
    ...patch,
    updatedAt: new Date(),
  };

  await getSaasDb()
    .update(archivedArticles)
    .set(values)
    .where(and(eq(archivedArticles.userId, userId), eq(archivedArticles.id, articleId)));

  return await getArchivedArticleDetail(userId, articleId);
}
