import { randomUUID } from 'node:crypto';
import { and, count, desc, eq, gte, inArray, type SQL } from 'drizzle-orm';
import JSZip from 'jszip';
import { z } from 'zod';
import { getSaasDb } from '../db/client';
import {
  archivedArticles,
  articleContents,
  articleEnrichments,
  knowledgeExports,
  monitoredAccounts,
  type User,
} from '../db/schema';
import { SAAS_FEATURES } from '../entitlements/features';
import { assertUserCanUseFeature } from '../entitlements/permissions';
import { assertWithinQuota } from '../quota/policy';
import { exportStorageKey, readArtifact, writeArtifact } from '../storage/artifacts';

const exportScopeSchema = z
  .object({
    accountId: z.string().trim().optional(),
    articleIds: z.array(z.string().trim().min(1)).max(500).optional(),
    tier: z.string().trim().optional(),
    learningStatus: z.string().trim().optional(),
    archiveStatus: z.string().trim().default('archived'),
    limit: z.number().int().min(1).max(500).default(100),
  })
  .strict();

export type CreateLlmWikiExportInput = z.input<typeof exportScopeSchema>;

type ExportRow = {
  article: typeof archivedArticles.$inferSelect;
  account: typeof monitoredAccounts.$inferSelect | null;
  content: typeof articleContents.$inferSelect | null;
  enrichment: typeof articleEnrichments.$inferSelect | null;
};

type ExportEntry = {
  title: string;
  accountName: string;
  publishDate: string;
  referencePath: string;
  sourcePath: string;
  tags: string[];
};

function yamlEscape(value: string): string {
  if (
    value.includes('\\') ||
    value.includes('"') ||
    value.includes("'") ||
    value.includes(': ') ||
    value.includes('\n')
  ) {
    return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return value || '""';
}

function buildMarkdownFile(frontmatter: string, body: string): string {
  return `---\n${frontmatter}\n---\n\n${body}`;
}

function safePathSegment(value: string | null | undefined): string {
  const sanitized = (value || 'untitled')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return sanitized && sanitized !== '.' && sanitized !== '..' ? sanitized : 'untitled';
}

function publishDate(value: Date | null): string {
  return (value || new Date()).toISOString().slice(0, 10);
}

function normalizeTag(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\w/-]/g, '');
}

function buildFrontmatter(options: {
  title: string;
  category: string;
  sourceType: string;
  sourceUrl?: string;
  accountName: string;
  author?: string | null;
  publishDate: string;
  tags: string[];
  summary?: string | null;
  sourcePath?: string;
  extra?: Record<string, string | number | boolean | null | undefined>;
}) {
  const lines = [
    `title: ${yamlEscape(options.title)}`,
    `category: ${yamlEscape(options.category)}`,
    `source_type: ${yamlEscape(options.sourceType)}`,
    options.sourceUrl ? `original_url: ${yamlEscape(options.sourceUrl)}` : '',
    `account: ${yamlEscape(options.accountName)}`,
    `date: "${options.publishDate}"`,
    'tags:',
    ...options.tags.map(tag => `  - ${normalizeTag(tag)}`),
  ].filter(Boolean);

  if (options.author) lines.push(`author: ${yamlEscape(options.author)}`);
  if (options.sourcePath) lines.push(`source_path: ${yamlEscape(options.sourcePath)}`);
  if (options.summary) lines.push(`summary: ${yamlEscape(options.summary.slice(0, 200))}`);

  for (const [key, value] of Object.entries(options.extra || {})) {
    if (value == null) continue;
    lines.push(typeof value === 'string' ? `${key}: ${yamlEscape(value)}` : `${key}: ${value}`);
  }

  return lines.join('\n');
}

function exportFilters(userId: string, scope: z.infer<typeof exportScopeSchema>) {
  const filters: SQL[] = [eq(archivedArticles.userId, userId), eq(archivedArticles.archiveStatus, scope.archiveStatus)];

  if (scope.accountId) filters.push(eq(archivedArticles.monitoredAccountId, scope.accountId));
  if (scope.tier) filters.push(eq(archivedArticles.tier, scope.tier));
  if (scope.learningStatus) filters.push(eq(archivedArticles.learningStatus, scope.learningStatus));
  if (scope.articleIds?.length) filters.push(inArray(archivedArticles.id, scope.articleIds));

  return and(...filters);
}

async function countTodayExports(userId: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [row] = await getSaasDb()
    .select({ value: count() })
    .from(knowledgeExports)
    .where(
      and(
        eq(knowledgeExports.userId, userId),
        gte(knowledgeExports.createdAt, today),
        inArray(knowledgeExports.status, ['pending', 'running', 'completed'])
      )
    );
  return row?.value || 0;
}

async function loadExportRows(userId: string, scope: z.infer<typeof exportScopeSchema>) {
  return await getSaasDb()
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
    .where(exportFilters(userId, scope))
    .orderBy(desc(archivedArticles.publishAt), desc(archivedArticles.createdAt))
    .limit(scope.limit);
}

async function readOptionalText(storageKey: string | null | undefined) {
  if (!storageKey) return '';
  try {
    return (await readArtifact(storageKey)).toString('utf8');
  } catch {
    return '';
  }
}

function metadataFor(row: ExportRow) {
  return {
    article: row.article,
    account: row.account,
    enrichment: row.enrichment
      ? {
          status: row.enrichment.status,
          failureReason: row.enrichment.failureReason,
          metrics: row.enrichment.metricsJson,
        }
      : null,
  };
}

async function addArticleToZip(zip: JSZip, row: ExportRow, manifest: Record<string, unknown>, entries: ExportEntry[]) {
  const article = row.article;
  const accountName = row.account?.nickname || article.fakeid || '未知公众号';
  const safeAccountName = safePathSegment(accountName);
  const date = publishDate(article.publishAt);
  const safeTitle = safePathSegment(article.title);
  const articleSlug = `${date}-${safeTitle}`;
  const sourceDir = `sources/wechat/${safeAccountName}/${articleSlug}`;
  const referenceDir = `references/wechat/${safeAccountName}`;
  const sourceMarkdownPath = `${sourceDir}/article.md`;
  const sourceHtmlPath = `${sourceDir}/article.html`;
  const metadataPath = `${sourceDir}/metadata.json`;
  const commentsPath = `${sourceDir}/comments.json`;
  const referencePath = `${referenceDir}/${articleSlug}.md`;
  const entityPath = `entities/${safeAccountName}.md`;
  const normalizedText = row.content?.normalizedText || article.digest || '';
  const sourceHtml = await readOptionalText(row.content?.rawHtmlStorageKey);
  const commentsJson = row.enrichment?.commentsStorageKey
    ? await readOptionalText(row.enrichment.commentsStorageKey)
    : '';

  const sourceFrontmatter = buildFrontmatter({
    title: article.title,
    category: 'sources',
    sourceType: 'wechat_article',
    sourceUrl: article.url,
    accountName,
    author: article.author,
    publishDate: date,
    tags: ['wechat', 'raw-source'],
    summary: article.digest,
    extra: {
      fakeid: article.fakeid,
      aid: article.aid,
      content_role: 'raw_source',
      summary_status: 'not_applicable',
      learning_status: 'source_only',
      lifecycle: 'raw',
      tier: 'source',
      base_confidence: 1,
    },
  });
  zip.file(sourceMarkdownPath, buildMarkdownFile(sourceFrontmatter, normalizedText || ''));
  zip.file(sourceHtmlPath, sourceHtml || `<article><h1>${article.title}</h1><p>${normalizedText}</p></article>`);
  zip.file(metadataPath, JSON.stringify(metadataFor(row), null, 2));
  zip.file(commentsPath, commentsJson || '[]');

  const referenceFrontmatter = buildFrontmatter({
    title: article.title,
    category: 'references',
    sourceType: 'wechat_article',
    sourceUrl: article.url,
    accountName,
    author: article.author,
    publishDate: date,
    tags: ['wechat', 'reference'],
    summary: article.digest,
    sourcePath: sourceMarkdownPath,
    extra: {
      fakeid: article.fakeid,
      aid: article.aid,
      content_role: article.contentRole,
      summary_status: article.summaryStatus,
      learning_status: article.learningStatus,
      lifecycle: article.lifecycle,
      tier: article.tier,
      needs_llm_summary: article.summaryStatus === 'pending',
      base_confidence: 0.55,
    },
  });
  const referenceBody = [
    `# ${article.title}`,
    '',
    '> [!info] 来源',
    `> 公众号：[[entities/${safeAccountName}|${accountName}]]`,
    `> 原文：[微信文章](${article.url})`,
    `> 原始文档：[[${sourceMarkdownPath}|article.md]]`,
    `> 原始 HTML：[[${sourceHtmlPath}|article.html]]`,
    `> 元数据：[[${metadataPath}|metadata.json]]`,
    `> 留言：[[${commentsPath}|comments.json]]`,
    '',
    '## 摘要',
    '',
    article.digest || '待 LLM Wiki 基于正文生成摘要。',
    '',
    '> LLM Wiki: 请将本节改写为 3-5 句学习摘要，保留作者主张、适用场景和关键结论。',
    '',
    '## 核心观点',
    '',
    '- 待 LLM Wiki 从正文提炼。',
    '',
    '## 概念解释',
    '',
    '- 待 LLM Wiki 提取文中重要概念、术语和背景知识。',
    '',
    '## 行动建议',
    '',
    '- 待 LLM Wiki 总结可实践的方法、步骤或判断标准。',
    '',
    '## 复习问题',
    '',
    '- 这篇文章最重要的观点是什么？',
    '- 作者用什么证据或案例支持这个观点？',
    '- 我可以把这篇文章的方法应用到哪个真实场景？',
    '',
    '## 正文',
    '',
    normalizedText,
    '',
    '## Sources',
    '',
    `- [[${sourceMarkdownPath}|原始文章]]`,
  ].join('\n');
  zip.file(referencePath, buildMarkdownFile(referenceFrontmatter, referenceBody));

  const entry = {
    title: article.title,
    accountName,
    publishDate: date,
    referencePath,
    sourcePath: sourceMarkdownPath,
    tags: ['wechat', 'reference'],
  };
  entries.push(entry);

  manifest[sourceHtmlPath] = {
    source_type: 'wechat_article',
    source_id: article.id,
    original_url: article.url,
    title: article.title,
    account: accountName,
    fakeid: article.fakeid,
    aid: article.aid,
    content_hash: article.contentHash,
    ingested_at: new Date().toISOString(),
    summary_status: article.summaryStatus,
    learning_status: article.learningStatus,
    lifecycle: article.lifecycle,
    tier: article.tier,
    pages_created: [sourceMarkdownPath, referencePath, entityPath],
    pages_updated: [],
  };
}

function addEntities(zip: JSZip, entries: ExportEntry[]) {
  const byAccount = new Map<string, ExportEntry[]>();
  for (const entry of entries) {
    byAccount.set(entry.accountName, [...(byAccount.get(entry.accountName) || []), entry]);
  }

  for (const [accountName, accountEntries] of byAccount) {
    const safeAccountName = safePathSegment(accountName);
    const frontmatter = buildFrontmatter({
      title: accountName,
      category: 'entities',
      sourceType: 'wechat_account',
      accountName,
      publishDate: new Date().toISOString().slice(0, 10),
      tags: ['wechat', 'account'],
      summary: `${accountName} 的微信公众号学习主页。`,
      extra: {
        lifecycle: 'draft',
        tier: 'index',
        content_role: 'account_hub',
        summary_status: 'pending',
        learning_status: 'active',
        article_count: accountEntries.length,
      },
    });
    const body = [
      `# ${accountName}`,
      '',
      '> [!info] 公众号学习主页',
      `> 用于跟踪 ${accountName} 的文章、主题和可复习问题。`,
      '',
      '## 学习目标',
      '',
      '- 待 LLM Wiki 根据该公众号的文章主题生成长期学习目标。',
      '',
      '## 文章列表',
      '',
      ...accountEntries
        .sort((a, b) => b.referencePath.localeCompare(a.referencePath))
        .map(entry => `- ${entry.publishDate} [[${entry.referencePath.replace(/\\.md$/, '')}|${entry.title}]]`),
      '',
      '## 主题脉络',
      '',
      '- 待 LLM Wiki 聚合同一公众号文章后提炼主题演进。',
    ].join('\n');
    zip.file(`entities/${safeAccountName}.md`, buildMarkdownFile(frontmatter, body));
  }
}

function addIndex(zip: JSZip, entries: ExportEntry[]) {
  const frontmatter = buildFrontmatter({
    title: 'LLM Wiki Index',
    category: 'indexes',
    sourceType: 'wechat_export',
    accountName: 'wechat-export',
    publishDate: new Date().toISOString().slice(0, 10),
    tags: ['wechat', 'llm-wiki', 'index'],
    summary: '微信公众号文章学习索引。',
    extra: {
      lifecycle: 'draft',
      tier: 'index',
      content_role: 'wiki_index',
      summary_status: 'pending',
      learning_status: 'active',
      article_count: entries.length,
    },
  });
  const lines = [
    '# LLM Wiki Index',
    '',
    '> [!info] 学习入口',
    '> 这里汇总本次导出的公众号文章 reference、公众号主页和后续可由 LLM Wiki 生成的主题综述。',
    '',
    '## WeChat References',
    '',
    ...entries
      .sort((a, b) => b.referencePath.localeCompare(a.referencePath))
      .map(
        entry =>
          `- ${entry.publishDate} [[${entry.referencePath.replace(/\\.md$/, '')}|${entry.title}]] - ${entry.accountName}`
      ),
    '',
    '## Account Hubs',
    '',
    ...[...new Set(entries.map(entry => entry.accountName))]
      .sort((a, b) => a.localeCompare(b))
      .map(
        accountName => `- [[entities/${safePathSegment(accountName)}|${accountName}]] - 微信公众号 (#wechat #account)`
      ),
    '',
    '## Topic Reviews',
    '',
    '- 待 LLM Wiki 根据 references 生成跨文章主题综述。',
    '',
    '## Study Queue',
    '',
    '- 待 LLM Wiki 根据 `learning_status` 和 `summary_status` 生成复习计划。',
  ];

  zip.file('index.md', buildMarkdownFile(frontmatter, lines.join('\n')));
}

function toDto(row: typeof knowledgeExports.$inferSelect) {
  return {
    id: row.id,
    status: row.status,
    scope: row.scopeJson,
    articleCount: row.articleCount,
    manifest: row.manifestJson,
    artifactStorageKey: row.artifactStorageKey,
    failureReason: row.failureReason,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    downloadUrl: row.status === 'completed' && row.artifactStorageKey ? `/api/saas/exports/${row.id}/download` : null,
  };
}

export async function listLlmWikiExports(userId: string) {
  const rows = await getSaasDb()
    .select()
    .from(knowledgeExports)
    .where(eq(knowledgeExports.userId, userId))
    .orderBy(desc(knowledgeExports.createdAt))
    .limit(50);

  return rows.map(toDto);
}

export async function getLlmWikiExport(userId: string, exportId: string) {
  const [row] = await getSaasDb()
    .select()
    .from(knowledgeExports)
    .where(and(eq(knowledgeExports.userId, userId), eq(knowledgeExports.id, exportId)))
    .limit(1);

  if (!row) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Export job not found',
    });
  }

  return row;
}

export async function createLlmWikiExport(user: Pick<User, 'id' | 'plan'>, rawScope: unknown) {
  await assertUserCanUseFeature(user, SAAS_FEATURES.llmWikiExport);

  assertWithinQuota({
    plan: user.plan,
    quota: 'dailyExportJobs',
    current: await countTodayExports(user.id),
  });

  const scope = exportScopeSchema.parse(rawScope || {});
  const db = getSaasDb();
  const exportId = randomUUID();
  const now = new Date();
  const storageKey = exportStorageKey(user.id, exportId);

  await db.insert(knowledgeExports).values({
    id: exportId,
    userId: user.id,
    status: 'running',
    scopeJson: scope,
    startedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  try {
    const rows = await loadExportRows(user.id, scope);
    if (rows.length === 0) {
      throw new Error('No archived articles matched this export scope');
    }

    const zip = new JSZip();
    const manifest: Record<string, unknown> = {};
    const entries: ExportEntry[] = [];

    for (const row of rows) {
      await addArticleToZip(zip, row, manifest, entries);
    }
    addEntities(zip, entries);
    addIndex(zip, entries);
    zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    zip.file(
      'log.md',
      [
        '## Log',
        '',
        `- [${new Date().toISOString()}] INGEST source="saas-wechat-export" pages_created=${entries.length}`,
      ].join('\n')
    );

    const archive = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    await writeArtifact(storageKey, archive);

    await db
      .update(knowledgeExports)
      .set({
        status: 'completed',
        articleCount: entries.length,
        manifestJson: manifest,
        artifactStorageKey: storageKey,
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(knowledgeExports.userId, user.id), eq(knowledgeExports.id, exportId)));
  } catch (error) {
    await db
      .update(knowledgeExports)
      .set({
        status: 'failed',
        failureReason: error instanceof Error ? error.message : 'Unknown export failure',
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(knowledgeExports.userId, user.id), eq(knowledgeExports.id, exportId)));
  }

  const row = await getLlmWikiExport(user.id, exportId);
  return toDto(row);
}
