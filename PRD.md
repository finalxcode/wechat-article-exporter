# WeChat Article Exporter Product PRD

## Product Direction

This project is moving from a local WeChat article downloader/exporter into a paid SaaS for monitoring public-account content, archiving new articles, and turning them into an LLM Wiki learning knowledge base.

The near-term paid wedge is:

> Users input a batch of WeChat Official Accounts. The system checks for new articles every day, archives them automatically, and generates a searchable, reviewable, exportable LLM Wiki knowledge base.

## Strategic Directions

1. **公众号监控 + 自动归档**
   - Users subscribe to public accounts and the system automatically checks for new articles, downloads content, deduplicates, and archives them.
   - Monetization: account quota, daily fetch quota, retention window, export quota.
   - Best target users: researchers, investors, consultants, content teams, industry analysts.

2. **LLM Wiki 学习库**
   - Convert downloaded public-account articles into structured learning notes, author/account hubs, review questions, topic maps, and exportable LLM Wiki packages.
   - Monetization: article count, AI processing quota, knowledge-base count, advanced export.
   - Best target users: individuals or teams learning from specific authors, industries, or professional domains.

3. **行业情报日报 / 周报**
   - Users choose accounts or topics and receive recurring briefs summarizing key updates, notable articles, author disagreements, and trend changes.
   - Monetization: report frequency, monitored sources, team seats, premium report templates.
   - Best target users: investment research, consulting, PR, brand, marketing, e-commerce teams.

4. **内容团队素材库**
   - Help content teams collect competitor articles, titles, covers, timing, engagement metrics, comments, and topic patterns.
   - Monetization: team workspace, analytics, batch export, collaboration.
   - Best target users: MCNs, company marketing teams, public-account operators, agencies.

5. **公众号数据 API**
   - Commercialize public API access for account search, article list retrieval, article download, Markdown/JSON conversion, and metadata access.
   - Monetization: API keys, monthly calls, concurrency, SLA, enterprise plans.
   - Best target users: developers, data vendors, media monitoring tools, knowledge-base products.

6. **企业私有部署版**
   - Offer Docker/private deployment for teams that cannot put WeChat login state, article archives, or research material on a third-party SaaS.
   - Monetization: annual license, deployment service, support, custom integrations.
   - Best target users: consultancies, law firms, investment research teams, enterprise strategy teams.

7. **作者跟学订阅产品**
   - Users follow one or more public-account authors and receive a structured learning timeline, author viewpoint map, recommended reading order, and review queue.
   - Monetization: per-author library subscription, personal Pro plan.
   - Best target users: professionals who want to systematically learn from specific authors.

8. **浏览器一键收藏到知识库**
   - Browser extension or bookmarklet lets users save a WeChat article into their knowledge base, then auto-cleans, summarizes, and links it into LLM Wiki.
   - Monetization: personal Pro, sync, AI quota, export.
   - Best target users: individual knowledge workers and researchers.

## Near-Term MVP

The first paid MVP should combine Direction 1 and Direction 2:

- Batch input public accounts.
- MVP public-account input supports account search/add and batch import from the existing account JSON/manifest style used by current local account management.
- Add an independent SaaS dashboard area for monitored accounts, hosted archives, and LLM Wiki export jobs instead of mixing hosted SaaS state into the existing local downloader pages.
- Daily automatic check for new articles.
- MVP daily sync fetches only the latest first page of each monitored account, aligned with the current article page size of about 20 items.
- Automatic archive of new article HTML, normalized text/Markdown, core metadata, and resource references.
- Comments, read counts, like counts, share counts, and other credential-sensitive metrics are best-effort optional enrichments and must not block article archive success.
- LLM Wiki generation using the existing Obsidian/LLM Wiki export contract.
- Search across archived articles and learning notes.
- Export LLM Wiki package on demand through an export job.

## Technical Direction For The First MVP

- Use **MySQL** as the main SaaS business database for users, plans, monitored accounts, sync jobs, archived articles, article content metadata, and export jobs.
- Do **not** use Supabase for the first MVP. The first goal is low-cost willingness-to-pay validation, not buying a full backend-as-a-service stack.
- Keep Nitro KV for short-lived WeChat cookie/cache data only. It must not become the source of truth for SaaS users, article archives, plans, or sync jobs.
- Keep browser IndexedDB for the existing local/manual downloader workflow. It is not the source of truth for hosted SaaS archives.
- Use a typed database layer such as Drizzle or Kysely. Prefer Drizzle unless implementation evidence later shows a better local fit.
- Store large export artifacts and article resource files outside MySQL when practical. MySQL can store metadata and small normalized text, but the schema should leave room for object storage via `storage_key` fields.
- For MVP archive storage, use **MySQL + local disk/volume storage keys**: MySQL stores business data and searchable fields, while raw HTML, Markdown, comments JSON, resources, and export zip files live under a mounted data directory.
- Design storage paths around `storage_key` so the local disk backend can migrate to S3/R2/OSS/MinIO later without changing business tables.
- Run the first daily sync implementation as a **Docker/Node cron worker** that reads and writes MySQL `sync_jobs`. Do not introduce Redis, BullMQ, Cloudflare Cron, or a distributed queue for the first MVP.
- Use a minimal first-party account system for MVP: MySQL `users`, email/invite/manual beta activation, plan entitlement fields, and a server-side session cookie.
- Do not implement GitHub/Google OAuth for the first paid MVP. Existing OAuth UI traces should not become a Phase 1 dependency.
- Bind every WeChat session, monitored account, sync job, archive, and export to `user_id`.
- Encrypt WeChat session/cookie/auth data at rest with a server-side `SESSION_ENCRYPTION_KEY` or equivalent secret. Raw WeChat cookies must never be returned to the client.
- Store WeChat session status, expiry, last validation time, and invalid-session reason so users can re-login when WeChat credentials expire or fail validation.
- Use **MySQL basic search** for the first MVP: account, title, publish date, archive status, and keyword search over `normalized_text`.
- Do not introduce vector search, semantic search, Meilisearch, OpenSearch, or LLM question-answering search in the first MVP.
- MySQL Chinese full-text search can be an implementation enhancement only if it stays simple; otherwise use indexed filters plus title/digest/content keyword matching for beta validation.
- Generate LLM Wiki exports **on demand** as `knowledge_exports` jobs. Daily sync should archive new content and update searchable records, but it should not regenerate export packages automatically after every sync.
- Store generated export zips under local disk/volume `storage_key` paths and keep status, manifest, article counts, failure reason, and timestamps in MySQL.
- Use **private beta manual entitlement** for MVP monetization. Store `users.plan` and `users.entitlement_status` in MySQL and enforce quotas on the server when users add monitored accounts, create sync jobs, or create export jobs.
- Do not integrate Stripe or self-serve billing in the first MVP. Pricing/plan changes should be made by updating entitlement records and quota policy first, then adding payment automation after willingness-to-pay is proven.
- Public-account subscription must store stable account identity such as `fakeid`, nickname, alias, service type, avatar, and source. Do not store only the account name.
- Do not make arbitrary article URL parsing into the main MVP subscription path. URL-based account discovery can remain a later enhancement after search/import subscription is stable.
- Daily sync is a forward-looking new-article monitor, not a full-history crawler. It should deduplicate by stable article identity such as URL, aid, and content hash.
- Full historical backfill, multi-page initial import, or per-account custom crawl depth are future enhancements, not required for the first paid MVP.
- An archived article is considered successful when core article identity, title/author/digest/publish metadata, raw HTML, normalized text or Markdown, and archive status are stored. Optional comments/metrics can fail independently.
- Keep hosted SaaS data visually and technically separate from the existing local IndexedDB downloader workflow.
- Defer vector search, pgvector, hosted Auth, external search engines, and Supabase/Postgres until after the first paid MVP proves demand.

## MVP Success Criteria

- A user can subscribe to a batch of public accounts.
- Existing users can migrate local account lists through a batch account manifest import.
- The user can manage monitored accounts, hosted archive search, and LLM Wiki export jobs in a separate SaaS dashboard area.
- The system can run a daily sync over the latest first page of each monitored account and identify new articles.
- New articles are archived without the user manually clicking download.
- A generated LLM Wiki package includes source pages, reference notes, account hubs, index, manifest, and log.
- The user can search archived content by title, account, date, archive status, and basic content keyword matching.
- The user can trigger an export job and download the current knowledge base as a local LLM Wiki/Obsidian zip.
- A small paid plan can be sold around account quota, daily sync quota, retention, and export.

## Explicit Non-Goals For The First Paid MVP

- Full self-serve billing system.
- Team permissions and collaboration.
- Browser extension.
- Enterprise private deployment.
- Commercial API billing.
- Fully automated LLM-generated summaries inside the app.
- Treating comments, read counts, like counts, share counts, or other credential-sensitive metrics as required archive fields.
- Unlimited scale crawling.
- Supabase/Postgres migration, vector search infrastructure, semantic search, or external search engines.
- GitHub/Google OAuth or social login.
- Object storage integration as a required MVP dependency.
- Automatic LLM Wiki package regeneration after every daily sync.
- Plaintext storage or client exposure of WeChat cookies/session credentials.
- URL-only public-account subscription as a required MVP input path.
- Full historical backfill or multi-page daily crawling as a required MVP behavior.
- Mixing hosted SaaS archive state into the existing local downloader pages as the primary MVP UI.

## Pricing Hypothesis

- **Free**: 3 monitored public accounts, manual sync, limited retention/export.
- **Pro**: 30 monitored public accounts, daily sync, LLM Wiki export, search, longer retention.
- **Team**: shared workspace, more accounts, report generation, collaboration, private deployment discussion.

Validate pricing manually before building a full billing system.

## Pricing And Entitlement Change Guide

- Treat the MVP plan table as product policy, not hard business truth.
- Keep quota enforcement server-side so plan changes cannot be bypassed from the client.
- When changing pricing or quotas, update this PRD first, then the quota policy code, then migration/backfill notes if existing users need grandfathering.
- Add Stripe or another payment provider only after manual paid users validate the `pro` or `team_candidate` offer.
- Do not couple article archive ownership, WeChat sessions, or export artifacts to payment-provider customer IDs; keep `user_id` as the stable internal owner.
