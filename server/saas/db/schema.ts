import { boolean, index, int, json, mysqlTable, text, timestamp, uniqueIndex, varchar } from 'drizzle-orm/mysql-core';

const id = (name = 'id') => varchar(name, { length: 36 });
const userId = () => varchar('user_id', { length: 36 }).notNull();
const timestamps = {
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
};

export const users = mysqlTable(
  'users',
  {
    id: id().primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('active'),
    plan: varchar('plan', { length: 32 }).notNull().default('free'),
    entitlementStatus: varchar('entitlement_status', { length: 32 }).notNull().default('active'),
    ...timestamps,
  },
  table => ({
    emailIdx: uniqueIndex('users_email_idx').on(table.email),
  })
);

export const appSessions = mysqlTable(
  'app_sessions',
  {
    id: id().primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    sessionHash: varchar('session_hash', { length: 128 }).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    ...timestamps,
  },
  table => ({
    sessionHashIdx: uniqueIndex('app_sessions_session_hash_idx').on(table.sessionHash),
    userIdx: index('app_sessions_user_idx').on(table.userId),
  })
);

export const userFeatureEntitlements = mysqlTable(
  'user_feature_entitlements',
  {
    id: id().primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    featureKey: varchar('feature_key', { length: 64 }).notNull(),
    enabled: boolean('enabled').notNull(),
    reason: text('reason'),
    grantedBy: id('granted_by'),
    expiresAt: timestamp('expires_at'),
    ...timestamps,
  },
  table => ({
    userFeatureIdx: uniqueIndex('user_feature_entitlements_user_feature_idx').on(table.userId, table.featureKey),
    featureEnabledIdx: index('user_feature_entitlements_feature_enabled_idx').on(table.featureKey, table.enabled),
  })
);

export const wechatSessions = mysqlTable(
  'wechat_sessions',
  {
    id: id().primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    authKeyHash: varchar('auth_key_hash', { length: 128 }).notNull(),
    encryptedPayload: text('encrypted_payload').notNull(),
    status: varchar('status', { length: 32 }).notNull().default('active'),
    expiresAt: timestamp('expires_at'),
    lastValidatedAt: timestamp('last_validated_at'),
    invalidReason: text('invalid_reason'),
    ...timestamps,
  },
  table => ({
    authKeyHashIdx: uniqueIndex('wechat_sessions_auth_key_hash_idx').on(table.authKeyHash),
    userIdx: index('wechat_sessions_user_idx').on(table.userId),
    statusIdx: index('wechat_sessions_status_idx').on(table.status),
  })
);

export const monitoredAccounts = mysqlTable(
  'monitored_accounts',
  {
    id: id().primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    fakeid: varchar('fakeid', { length: 128 }).notNull(),
    nickname: varchar('nickname', { length: 255 }).notNull(),
    alias: varchar('alias', { length: 255 }),
    serviceType: int('service_type'),
    avatar: text('avatar'),
    source: varchar('source', { length: 32 }).notNull().default('search'),
    syncEnabled: boolean('sync_enabled').notNull().default(true),
    lastSyncedAt: timestamp('last_synced_at'),
    ...timestamps,
  },
  table => ({
    userFakeidIdx: uniqueIndex('monitored_accounts_user_fakeid_idx').on(table.userId, table.fakeid),
    userIdx: index('monitored_accounts_user_idx').on(table.userId),
  })
);

export const syncJobs = mysqlTable(
  'sync_jobs',
  {
    id: id().primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    monitoredAccountId: id('monitored_account_id').references(() => monitoredAccounts.id, { onDelete: 'set null' }),
    status: varchar('status', { length: 32 }).notNull().default('pending'),
    attempts: int('attempts').notNull().default(0),
    newCount: int('new_count').notNull().default(0),
    skippedCount: int('skipped_count').notNull().default(0),
    failedCount: int('failed_count').notNull().default(0),
    failureReason: text('failure_reason'),
    startedAt: timestamp('started_at'),
    finishedAt: timestamp('finished_at'),
    ...timestamps,
  },
  table => ({
    userStatusIdx: index('sync_jobs_user_status_idx').on(table.userId, table.status),
    accountIdx: index('sync_jobs_account_idx').on(table.monitoredAccountId),
  })
);

export const archivedArticles = mysqlTable(
  'archived_articles',
  {
    id: id().primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    monitoredAccountId: id('monitored_account_id').references(() => monitoredAccounts.id, { onDelete: 'set null' }),
    fakeid: varchar('fakeid', { length: 128 }).notNull(),
    aid: varchar('aid', { length: 128 }).notNull(),
    url: text('url').notNull(),
    title: varchar('title', { length: 512 }).notNull(),
    author: varchar('author', { length: 255 }),
    digest: text('digest'),
    coverUrl: text('cover_url'),
    publishAt: timestamp('publish_at'),
    contentHash: varchar('content_hash', { length: 128 }),
    archiveStatus: varchar('archive_status', { length: 32 }).notNull().default('pending'),
    summaryStatus: varchar('summary_status', { length: 32 }).notNull().default('pending'),
    learningStatus: varchar('learning_status', { length: 32 }).notNull().default('new'),
    contentRole: varchar('content_role', { length: 32 }).notNull().default('reference'),
    lifecycle: varchar('lifecycle', { length: 32 }).notNull().default('active'),
    tier: varchar('tier', { length: 32 }).notNull().default('standard'),
    failureReason: text('failure_reason'),
    ...timestamps,
  },
  table => ({
    userAidIdx: uniqueIndex('archived_articles_user_fakeid_aid_idx').on(table.userId, table.fakeid, table.aid),
    userStatusIdx: index('archived_articles_user_status_idx').on(table.userId, table.archiveStatus),
    userPublishIdx: index('archived_articles_user_publish_idx').on(table.userId, table.publishAt),
    userReviewIdx: index('archived_articles_user_review_idx').on(table.userId, table.learningStatus, table.tier),
  })
);

export const articleContents = mysqlTable(
  'article_contents',
  {
    id: id().primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    archivedArticleId: id('archived_article_id')
      .notNull()
      .references(() => archivedArticles.id, { onDelete: 'cascade' }),
    rawHtmlStorageKey: text('raw_html_storage_key'),
    markdownStorageKey: text('markdown_storage_key'),
    normalizedText: text('normalized_text'),
    resourceManifestStorageKey: text('resource_manifest_storage_key'),
    ...timestamps,
  },
  table => ({
    articleIdx: uniqueIndex('article_contents_article_idx').on(table.archivedArticleId),
    userIdx: index('article_contents_user_idx').on(table.userId),
  })
);

export const articleEnrichments = mysqlTable(
  'article_enrichments',
  {
    id: id().primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    archivedArticleId: id('archived_article_id')
      .notNull()
      .references(() => archivedArticles.id, { onDelete: 'cascade' }),
    commentsStorageKey: text('comments_storage_key'),
    metricsJson: json('metrics_json'),
    status: varchar('status', { length: 32 }).notNull().default('pending'),
    failureReason: text('failure_reason'),
    ...timestamps,
  },
  table => ({
    articleIdx: uniqueIndex('article_enrichments_article_idx').on(table.archivedArticleId),
    userIdx: index('article_enrichments_user_idx').on(table.userId),
  })
);

export const knowledgeExports = mysqlTable(
  'knowledge_exports',
  {
    id: id().primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    status: varchar('status', { length: 32 }).notNull().default('pending'),
    scopeJson: json('scope_json'),
    articleCount: int('article_count').notNull().default(0),
    manifestJson: json('manifest_json'),
    artifactStorageKey: text('artifact_storage_key'),
    failureReason: text('failure_reason'),
    startedAt: timestamp('started_at'),
    finishedAt: timestamp('finished_at'),
    ...timestamps,
  },
  table => ({
    userStatusIdx: index('knowledge_exports_user_status_idx').on(table.userId, table.status),
  })
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type AppSession = typeof appSessions.$inferSelect;
export type UserFeatureEntitlement = typeof userFeatureEntitlements.$inferSelect;
export type WechatSession = typeof wechatSessions.$inferSelect;
