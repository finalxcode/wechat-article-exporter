# Implementation Plan

## Phase 0: Product Validation

- Publish `PRD.md` as the project-level direction document.
- Define private beta pricing manually before building payment:
  - Free: 3 monitored accounts, manual sync or limited daily sync.
  - Pro: 30 monitored accounts, daily sync, search, LLM Wiki export.
  - Team candidate: custom account quota and report needs.
- Recruit 10 target users from research, consulting, content teams, and personal knowledge workers.

## Child Task Breakdown

Implement this MVP through independently verifiable child tasks instead of one large change:

1. `07-05-saas-foundation`: MySQL/typed schema, users, entitlements, encrypted WeChat sessions, ownership, quota policy, local artifact storage abstraction.
2. `07-05-saas-monitor-accounts`: independent `/dashboard/monitor` SaaS area, search/add, account manifest import, account quota.
3. `07-05-saas-daily-sync-worker`: Docker/Node worker, first-page sync, `sync_jobs`, core archive, optional enrichment.
4. `07-05-saas-archive-search`: independent `/dashboard/archive`, MySQL basic search, article detail/review state.
5. `07-05-saas-llm-wiki-exports`: independent `/dashboard/exports`, on-demand export jobs, zip download.

Dependencies are written in each child task `prd.md`. Do not infer dependencies only from this list or directory ordering.

## Phase 1: SaaS Foundation

- Add MySQL as the main business database for SaaS state.
- Add a typed schema/migration layer, preferably Drizzle unless implementation evidence points elsewhere.
- Add a local disk/volume artifact storage abstraction using `storage_key`.
- Add minimal first-party app identity:
  - MySQL `users`
  - email/invite/manual beta activation
  - manual plan entitlement
  - server-side session cookie
- Persist WeChat session ownership per app user with encrypted cookie/auth payloads, expiry, validation state, and invalid-session handling.
- Add a server-only encryption helper backed by `SESSION_ENCRYPTION_KEY` or an equivalent environment secret.
- Ensure APIs never return raw WeChat cookies/session credentials to the browser.
- Add persistent models for monitored accounts, sync jobs, archived articles, article content, and export jobs.
- Ensure every SaaS table has `user_id` or an owner chain to `user_id`.
- Add quota checks for monitored account count and daily sync volume.
- Add quota checks for export job creation and retention/export availability.
- Centralize MVP quota policy for `free`, `pro`, and `team_candidate` so future pricing changes do not require scattered edits.
- Keep Nitro KV for short-lived WeChat cookie/cache data only.
- Keep IndexedDB as the local manual workflow cache, not the SaaS source of truth.
- Defer GitHub/Google OAuth and treat existing OAuth UI as non-MVP.
- Defer object storage; design storage keys so migration remains possible.

## Phase 2: Account Subscription

- Add a separate SaaS dashboard route/section for monitored accounts, rather than modifying the existing local account management page as the SaaS source of truth.
- Build UI to add public accounts by account search/add.
- Scope MVP UI to account search/add plus batch account manifest import.
- Do not require arbitrary article URL parsing as a subscription path in Phase 1.
- Store monitored accounts with `syncEnabled`, nickname, fakeid, and last sync timestamp.
- Store account alias, service type, avatar, and subscription source when available.
- Validate imported account manifests and reject rows missing stable `fakeid`.
- Show account list with plan quota usage and session health.

## Phase 3: Daily Sync Worker

- Add a Docker/Node cron worker command in the same repository.
- Use MySQL `sync_jobs` as the job ledger and status source.
- For each active user/account, fetch only the latest first page of recent articles using the user's valid WeChat session.
- Decrypt WeChat credentials only inside server-side sync/proxy execution immediately before making WeChat requests.
- Detect new articles by URL/aid/content hash.
- Archive new articles by reusing existing HTML validation and parsing logic.
- Treat core article HTML, normalized text/Markdown, title/author/digest/publish metadata, and storage keys as required archive data.
- Attempt comments and engagement metrics as best-effort enrichments with separate status/failure reason.
- Record sync job counts and failure reasons.
- Do not implement full historical backfill, multi-page daily crawling, or per-account crawl depth in the first MVP.
- Defer Redis/BullMQ/Cloudflare Cron until real concurrency or retry volume requires it.

## Phase 4: Archive Search And Review

- Store searchable title, account, publish date, digest, normalized text content, storage keys, and archive status in MySQL.
- Store raw HTML, Markdown, comments JSON, resources, and export artifacts on local disk/volume.
- Keep optional comment/engagement metric state separate from core archive state.
- Add hosted archive search UI under the independent SaaS area, filtered by account/date/status.
- Add basic keyword search over title, digest, and normalized text content.
- Defer vector search, semantic search, Meilisearch, OpenSearch, and LLM question-answering search.
- Use MySQL Chinese full-text search only if it remains a small implementation enhancement; otherwise keep beta search to indexed filters plus keyword matching.
- Add article detail view with source, text/HTML preview, metadata/comments, and LLM Wiki learning state.

## Phase 5: LLM Wiki Export

- Generate LLM Wiki export jobs on demand from archived articles using the existing artifact contract:
  - source Markdown
  - source HTML
  - metadata JSON
  - comments JSON
  - reference note
  - account hub
  - root index
  - manifest
  - log
- Provide downloadable zip/export artifact.
- Add an independent SaaS export jobs page or section for status and download links.
- Store generated zip under `.data/exports/{user_id}/{export_id}/llm-wiki.zip` or equivalent `storage_key`.
- Record export job status, scope, article count, manifest, failure reason, started/finished timestamps, and `storage_key` in MySQL.
- Keep export jobs independent from daily sync jobs; daily sync should not regenerate export packages automatically.
- Preserve local `obsidian` export behavior.

## Phase 6: Private Beta Monetization

- Add private beta plan labels and quota enforcement.
- Store `users.plan` and `users.entitlement_status` or an equivalent directly owned entitlement record in MySQL.
- Enforce quotas server-side before monitored account creation, sync job creation, and export job creation.
- Add upgrade/contact CTA instead of full payment integration.
- Track requested upgrades and export usage.
- Document any pricing or quota changes in `PRD.md` before changing quota policy code.
- Only integrate Stripe or another payment provider after real willingness-to-pay is validated.

## Validation

- MySQL migrations create all required SaaS foundation tables.
- Account subscription supports search/add and importing existing account manifests.
- Imported account rows without `fakeid` are rejected.
- The cron worker can run once manually and create/update `sync_jobs`.
- Archived article raw HTML and generated export zip are written to local disk/volume and referenced by MySQL `storage_key`.
- Manual or scheduled sync of one monitored account reads the latest first page and archives only new articles.
- Full historical backfill is not required for MVP validation.
- Article archive succeeds even when optional comments or engagement metrics are unavailable.
- Optional comments/engagement metrics store independent success/failure state.
- Daily scheduled sync records success/failure counts.
- Expired WeChat session produces a clear re-login state and does not delete monitored accounts.
- WeChat cookie/auth payloads are encrypted at rest and raw credentials are not exposed through SaaS APIs.
- Missing, undecryptable, or expired WeChat credentials mark the session invalid and request re-login.
- User session ownership prevents one user from reading another user's monitored accounts, sync jobs, archives, or exports.
- Server-side quota checks prevent users from exceeding plan limits for monitored accounts, sync jobs, and export jobs.
- Plan/quota changes have a documented PRD update path before implementation changes.
- Search returns archived articles by title/account/date/status and normalized text keyword matching.
- Exported LLM Wiki zip contains source/reference/entity/index/manifest/log files.
- Triggering export creates or updates a `knowledge_exports` job and stores the generated zip by `storage_key`.
- Daily sync completion does not automatically generate an LLM Wiki zip.
- SaaS monitored accounts, hosted archives, and export jobs are presented in independent dashboard routes/sections separate from existing local IndexedDB downloader pages.
- Existing local article, album, and single-article exports still work.

## Files Likely To Change Later

- Database schema/migration files for MySQL SaaS entities.
- Local artifact storage helper and data directory configuration.
- New worker/cron command for daily sync.
- New app auth/session endpoints for email/invite/manual beta login.
- `server/api/web/login/*` and `server/utils/CookieStore.ts` for user-owned session persistence.
- Server-only encryption helper and environment config for WeChat session/cookie payloads.
- New SaaS account subscription endpoints and import validation for account manifests.
- `server/api/web/mp/*` and `server/api/web/article/html.post.ts` for sync reuse.
- `utils/download/Exporter.ts` or a shared export service for server-side LLM Wiki artifact generation.
- New persistent storage modules for SaaS entities.
- New independent dashboard pages/components for SaaS monitored accounts, sync jobs, archive search, and exports.
