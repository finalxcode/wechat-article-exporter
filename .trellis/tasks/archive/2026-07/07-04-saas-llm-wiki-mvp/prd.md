# SaaS LLM Wiki MVP

## Goal

Plan the first paid SaaS wedge for WeChat Article Exporter: users input a batch of WeChat Official Accounts, the system checks for new articles every day, archives them automatically, and generates a searchable, reviewable, exportable LLM Wiki knowledge base.

## Requirements

- Create a project-level PRD at `PRD.md` that records the 8 strategic SaaS directions in priority order.
- Focus the first MVP on `公众号监控 + 自动归档` plus `LLM Wiki 学习库`.
- Preserve the existing local downloader/exporter value: manual single article, album, batch article, and format exports should keep working.
- Support MVP public-account subscription through WeChat account search/add and batch import from the existing local account JSON/manifest style.
- Store stable account identity such as `fakeid`; do not rely on account name alone.
- Add an independent SaaS dashboard area for monitored accounts, hosted archives, and LLM Wiki export jobs.
- Keep hosted MySQL-backed SaaS state separate from the existing local IndexedDB downloader/exporter pages.
- Split implementation into five child tasks with explicit dependencies:
  - `07-05-saas-foundation`
  - `07-05-saas-monitor-accounts`
  - `07-05-saas-daily-sync-worker`
  - `07-05-saas-archive-search`
  - `07-05-saas-llm-wiki-exports`
- Reuse existing capabilities where possible:
  - WeChat QR login and `CookieStore` for authenticated article list fetching.
  - Existing article list, album, article HTML, metadata, comments, and resource download paths.
  - Existing Obsidian/LLM Wiki export contract for source/reference/entity/index/manifest/log artifacts.
  - Existing IndexedDB tables as the local-client model reference.
- Add a SaaS backend planning layer for persisted users, monitored accounts, sync jobs, archived articles, search index, and export jobs.
- Use MySQL as the MVP main business database; do not use Supabase for the first MVP.
- Keep Nitro KV limited to short-lived WeChat cookie/cache data, not SaaS business state.
- Run daily sync through a Docker/Node cron worker backed by MySQL `sync_jobs`; do not introduce Redis/BullMQ/Cloudflare Cron for MVP.
- Use a minimal first-party account system: MySQL `users`, email/invite/manual beta activation, plan entitlement fields, and server-side session cookie.
- Bind WeChat sessions, monitored accounts, sync jobs, archived articles, article content, and exports to `user_id`.
- Encrypt WeChat session/cookie/auth data at rest with a server-side secret such as `SESSION_ENCRYPTION_KEY`.
- Never return raw WeChat cookies/session credentials to the browser.
- Track WeChat session expiry, validation state, and invalid-session reason for clear re-login UX.
- Store searchable business data in MySQL and large article/export artifacts on local disk/volume through `storage_key` fields.
- Use MySQL basic search for MVP: account, title, publish date, archive status, and keyword search over normalized article text.
- Do not introduce vector search, semantic search, Meilisearch, OpenSearch, or LLM question-answering search in the first MVP.
- Generate LLM Wiki exports on demand through export jobs; daily sync archives new content but does not pre-generate export packages after every sync.
- Store export zip files on local disk/volume and store export status, manifest, article counts, failure reason, timestamps, and `storage_key` in MySQL.
- Treat billing as a manual/private beta gate first, not a full Stripe/self-serve billing build.
- Store `users.plan` and `users.entitlement_status` in MySQL and enforce quotas server-side for monitored account creation, sync job creation, and export job creation.
- Use the PRD as the source of truth for future pricing/entitlement changes before changing quota policy code or adding payment integration.
- MVP must support a user-owned account batch, daily sync, new-article detection, archive generation, search, review-oriented LLM Wiki output, and export.
- MVP daily sync only fetches the latest first page for each monitored account, roughly aligned to the current 20-article page size.
- Daily sync deduplicates by stable article identity such as URL, aid, and content hash.
- Article archive success requires core identity, title/author/digest/publish metadata, raw HTML, normalized text or Markdown, storage keys, and archive status.
- Comments, read counts, like counts, share counts, and credential-sensitive metrics are best-effort optional enrichments and must not block archive success.
- Do not plan fully automated in-app LLM summary generation for MVP; LLM Wiki output can include placeholders and structured fields for downstream LLM processing.
- Do not require comments or engagement metrics for an article to be considered archived.
- Do not plan enterprise private deployment, browser extension, team collaboration, or public API monetization as part of the first MVP.
- Do not plan Supabase/Postgres/vector-search infrastructure, semantic search, or external search engines as part of the first MVP.
- Do not plan GitHub/Google OAuth as part of the first MVP; existing OAuth UI traces are not implementation evidence for a complete auth system.
- Do not require S3/R2/OSS/MinIO object storage for the first MVP; local disk/volume storage is the first implementation.
- Do not regenerate LLM Wiki export packages automatically after every sync in the first MVP.
- Do not store WeChat cookies/session credentials in plaintext or expose them to the client.
- Do not require arbitrary article URL parsing as a public-account subscription path in MVP.
- Do not require full historical backfill, multi-page daily crawling, or per-account crawl depth in MVP.
- Do not mix hosted SaaS archive state into the existing local downloader pages as the primary MVP UI.
- Preserve unrelated dirty worktree changes.

## Acceptance Criteria

- [x] `PRD.md` exists and records all 8 SaaS strategic directions in priority order.
- [x] MVP PRD states the paid wedge and explicitly defines in-scope and out-of-scope work.
- [x] `design.md` defines the high-level SaaS architecture, data model, sync flow, search/export flow, and compatibility with the current SPA/downloader.
- [x] `implement.md` gives an ordered implementation plan that an engineer can execute without deciding the product scope.
- [x] MVP has testable success criteria for account subscription, daily sync, archive, search, and LLM Wiki export.
- [x] Billing is limited to private beta/manual entitlement in the first plan.
- [x] MySQL is recorded as the MVP business database choice, with Supabase/Postgres deferred.
- [x] Docker/Node cron worker is recorded as the MVP daily sync runtime, with distributed queues deferred.
- [x] Minimal first-party user/session model is recorded as the MVP identity choice, with GitHub/Google OAuth deferred.
- [x] All SaaS data ownership requirements include `user_id`.
- [x] Archive storage is recorded as MySQL metadata/search fields plus local disk/volume artifacts connected by `storage_key`.
- [x] MVP search is recorded as MySQL basic search over account/title/date/status and normalized text keywords, with vector/semantic/external search deferred.
- [x] LLM Wiki export is recorded as an on-demand export job, with automatic post-sync export regeneration deferred.
- [x] WeChat session/cookie data is recorded as encrypted-at-rest server data with status/expiry validation and no raw client exposure.
- [x] MVP monetization is recorded as private beta manual entitlement with server-side quota checks and a documented change guide for future pricing strategy changes.
- [x] Public-account input is recorded as search/add plus account manifest import, with URL-only subscription deferred.
- [x] Daily sync scope is recorded as latest first-page monitoring with deduplication, with historical backfill deferred.
- [x] Archive success criteria separate required article content from optional comments/engagement metrics.
- [x] Frontend scope records an independent SaaS dashboard area separate from existing local downloader pages.
- [x] Implementation is split into child tasks with dependencies written in each child `prd.md`.
- [x] Existing manual local download/export behavior remains a compatibility constraint.

## Notes

- User explicitly requested writing the 8 directions into the project PRD and planning the minimum paid version next.
- Existing project has no tracked project-level PRD file. `docs/` is ignored by `.gitignore`, so this task creates root-level `PRD.md`.
- Existing project already has `obsidian` / LLM Wiki export artifacts and a documented artifact contract in `.trellis/spec/frontend/article-store.md`.
- User chose MySQL over Supabase for MVP cost/control reasons.
- User chose Docker/Node cron worker plus MySQL `sync_jobs` for the first daily sync implementation.
- User chose minimal first-party auth over GitHub/Google OAuth for MVP.
- User chose MySQL plus local disk/volume storage keys over MySQL-only BLOB storage or immediate object storage.
- User chose MySQL basic search over vector/semantic search or external search engines for MVP.
- User chose on-demand LLM Wiki export jobs over automatic export regeneration after every sync.
- User chose encrypted-at-rest WeChat session/cookie storage for MVP.
- User chose private beta manual entitlement plus server-side quota enforcement over immediate Stripe/self-serve billing.
- User chose account search/add plus existing account manifest import as MVP subscription input paths, deferring URL-only subscription.
- User chose latest first-page daily sync over full historical backfill or multi-page crawling for MVP.
- User chose core article content as required archive data and comments/engagement metrics as best-effort optional enrichments.
- User chose a new independent SaaS dashboard area over mixing SaaS state into existing local downloader pages.
- User chose to split implementation into five independently verifiable child tasks.
- All five MVP child tasks are completed: foundation, monitor accounts, daily sync worker, archive search, and LLM Wiki exports.
