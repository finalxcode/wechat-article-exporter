# Design

## Product Boundary

The MVP is a paid SaaS layer over the current downloader/exporter. It should not replace the local workflow. It adds persistence, scheduled sync, search, and hosted knowledge-base export for users who monitor public accounts continuously.

The SaaS UI should be a distinct dashboard area because hosted SaaS data lives in MySQL/local server storage while the existing manual workflow lives in browser IndexedDB.

## Architecture

- **Client app**: Keep the current Nuxt dashboard as the main shell, but add an independent SaaS area for monitored accounts, sync status, hosted archive search, and LLM Wiki export jobs. Do not blend hosted SaaS records into the existing local downloader pages.
- **SaaS backend**: Add MySQL-backed persistent storage for users, plans, monitored accounts, sync jobs, archived articles, article content metadata, and export jobs.
- **App identity layer**: Use a minimal first-party account system with email/invite/manual beta activation and server-side session cookies. Defer GitHub/Google OAuth.
- **WeChat session layer**: Reuse the current QR login and `CookieStore` idea, but make session ownership explicit per SaaS user. WeChat cookies/auth data must be encrypted at rest, never exposed raw to the browser, and expire into clear re-login states.
- **Sync worker**: A Docker/Node cron worker runs daily for each user/account batch, fetches the latest first page of recent articles, detects new items, archives missing content, and records sync outcomes in MySQL `sync_jobs`.
- **Account subscription layer**: Reuse current account search/add behavior and support batch import from the existing local account JSON/manifest style. Store stable account identity, especially `fakeid`.
- **Archive pipeline**: Reuse current article HTML fetching, validation, normalization, resource handling, and LLM Wiki generation logic where practical. Comments and engagement metrics are optional enrichments.
- **Search layer**: MVP search uses MySQL-backed account/title/publish-date/status filters plus keyword search over normalized article text. Full vector, semantic, and external search can be later upgrades.
- **Export layer**: Generate an LLM Wiki package on demand using the existing Obsidian/LLM Wiki artifact contract and expose it as a downloadable zip/export job.
- **Artifact storage**: Store large archive/export files on local disk/volume for MVP and reference them from MySQL with `storage_key`.

## Delivery Structure

- Parent planning task: `07-04-saas-llm-wiki-mvp`.
- Child implementation tasks:
  - `07-05-saas-foundation`
  - `07-05-saas-monitor-accounts`
  - `07-05-saas-daily-sync-worker`
  - `07-05-saas-archive-search`
  - `07-05-saas-llm-wiki-exports`
- Each child task owns its own `prd.md` with explicit dependencies and acceptance criteria.
- Implementation should proceed through child tasks, not as one large all-at-once change.

## Database Decision

- MVP main business database: **MySQL**.
- Do not use Supabase/Postgres for the first MVP.
- Reason: this stage optimizes for low-cost paid validation and operational control. MySQL is sufficient for users, plans, monitored accounts, sync jobs, archive metadata, and basic search.
- Keep Nitro KV for short-lived WeChat cookie/cache data only.
- Keep IndexedDB for local/manual export mode only.
- Defer Postgres/Supabase/pgvector until the product needs hosted Auth, managed object storage, vector search, or more advanced full-text search.
- Use a typed query/migration layer. Prefer Drizzle for schema ownership and migrations unless implementation evidence points elsewhere.

## Sync Runtime Decision

- MVP daily sync runtime: **Docker/Node cron worker + MySQL `sync_jobs`**.
- Do not use Redis, BullMQ, Cloudflare Cron, or a distributed queue in the first MVP.
- Reason: the project already supports Docker/Node deployment, and early paid validation needs cheap, observable scheduled work more than distributed task infrastructure.
- The worker should be runnable as a command from the same repository, suitable for system cron, container cron, or a simple scheduled process.
- MySQL job rows should carry status, timestamps, attempt count, counts, and failure reason so the UI can show sync history.
- Future scale path: add job locking for multi-instance deployment first; only move to a queue when concurrency and retry volume justify it.

## Identity Decision

- MVP app identity: **MySQL `users` + email/invite/manual beta activation + server-side session cookie**.
- Do not implement GitHub/Google OAuth in the first paid MVP.
- Reason: the first paid MVP needs correct ownership and entitlement more than polished social login. Manual beta activation matches the plan to validate willingness-to-pay before self-serve billing.
- Existing `AuthPopoverPanel.vue` has `useUserSession()` and GitHub/Google UI traces, but repo evidence does not show a complete server-side OAuth/session implementation. Treat it as future UI direction, not MVP foundation.
- Every SaaS-owned record must include `user_id` or a direct owner chain to `user_id`.
- WeChat session storage must bind to app user identity, not just raw `authKey`.

## Data Model

Minimum persistent entities:

- `User`: app identity, email, invite/manual activation state, plan, manual entitlement status, session status, created/updated timestamps.
- `WechatSession`: owner user, auth key/cookie reference, expiry, status, last validation.
- `WechatSession`: owner user, encrypted cookie/auth payload, expiry, status, last validation, invalid reason, created/updated timestamps.
- `MonitoredAccount`: owner user, fakeid, nickname, source, sync enabled, last synced timestamp.
- `MonitoredAccount`: owner user, fakeid, nickname, alias, service type, avatar, source (`search`, `import`), sync enabled, last synced timestamp.
- `SyncJob`: owner user, account, status, started/finished timestamps, counts for new/skipped/failed/deleted articles.
- `ArchivedArticle`: owner user, fakeid, article URL, aid, title, author, digest, publish date, content hash, archive status.
- `ArticleContent`: archived article, raw HTML storage key, normalized text/Markdown storage key or content, resource metadata, archive status.
- `ArticleEnrichment`: optional comments, read/like/share metrics, enrichment status, failure reason, timestamps.
- `KnowledgeExport`: owner user, status, format `llm-wiki`, artifact path, manifest, created timestamp.
- Export jobs should include owner user, status, article/account scope, article count, manifest, failure reason, started/finished timestamps, and artifact `storage_key`.

Storage notes:

- MySQL stores business metadata and normalized searchable text.
- Large raw HTML, Markdown, comments JSON, images/resources, and generated zip artifacts live on local disk/volume for MVP.
- MySQL records `storage_key` fields for these artifacts.
- Example storage keys:
  - `.data/archives/{user_id}/{article_id}/raw.html`
  - `.data/archives/{user_id}/{article_id}/article.md`
  - `.data/archives/{user_id}/{article_id}/comments.json`
  - `.data/exports/{user_id}/{export_id}/llm-wiki.zip`
- Do not store images/resources/export zip files directly in MySQL for MVP.
- Schema should allow future migration to S3/R2/OSS/MinIO without changing business ownership tables.

Session security notes:

- WeChat session/cookie/auth payloads must be encrypted at rest with a server-side `SESSION_ENCRYPTION_KEY` or equivalent secret.
- Raw WeChat cookies must not be returned to client APIs or stored in browser-accessible state.
- Server-side sync and proxy code can decrypt credentials only at the point of making WeChat requests.
- Expired, missing, or undecryptable credentials should mark the session invalid and surface a re-login action.
- Key rotation can be deferred, but the data model should not assume plaintext credentials.

## Daily Sync Flow

1. User logs in with WeChat QR and confirms the session is valid.
2. App user session identifies `user_id`; WeChat session is encrypted and stored under that owner.
3. User adds public accounts by WeChat account search/add or imports a batch from the existing account JSON/manifest style.
4. Docker/Node cron worker creates sync jobs for enabled monitored accounts.
5. Worker fetches the latest first page of the article list with the user's WeChat session, roughly matching the current 20-item article page size.
6. Worker compares article URL/aid/content hash against existing archived records.
7. For new articles, worker fetches HTML, validates content, extracts `cgiDataNew`, stores core article content, and records archive status.
8. Worker attempts optional comments/engagement metric enrichment when credentials allow, but enrichment failures do not fail the article archive.
9. Worker records failures with reason and leaves the account active unless the session is invalid.
10. User can search, review sync results, and export current archive as LLM Wiki.

Daily sync should not regenerate LLM Wiki zip packages automatically. It should only update archive/search state and leave export generation to user-triggered export jobs.

Daily sync is not a full-history crawler in the first MVP. Multi-page historical backfill, account-specific crawl depth, and initial full import are future enhancements.

## Account Input Flow

- Search/add path: user searches public accounts through the existing WeChat account search capability, selects accounts, and the SaaS backend stores `MonitoredAccount` rows after quota checks.
- Import path: user imports an account JSON/manifest generated by the current local account management/export workflow, and the backend validates required fields before creating monitored accounts.
- Required stored account identity includes at least `fakeid` and nickname; account name alone is not sufficient for SaaS monitoring.
- URL-only public-account subscription is deferred. Existing URL parsing helpers can remain available, but arbitrary article URL parsing should not be a required MVP subscription path.

## SaaS UI Boundary

- Add a separate SaaS area under the dashboard shell, for example:
  - `/dashboard/monitor`: monitored public accounts, quota usage, sync health, manual sync action.
  - `/dashboard/archive`: hosted archived article search, filters, detail/review state.
  - `/dashboard/exports`: LLM Wiki export jobs, status, download links.
- Existing pages such as `/dashboard/account`, `/dashboard/article`, `/dashboard/album`, and `/dashboard/single` remain local/manual downloader tools.
- UI copy and navigation should make the source of truth clear: local downloader data comes from IndexedDB; SaaS archive data comes from the hosted MySQL/archive backend.
- Shared components can be reused, but state stores and API contracts should remain separated to avoid confusing local cached articles with hosted archived articles.

## Search And Review Flow

- Search by account, title, publish date, archive status, and basic keyword matching over normalized article text.
- Do not introduce vector search, semantic search, Meilisearch, OpenSearch, or LLM question-answering search in the first MVP.
- MySQL Chinese full-text search is optional only if implementation stays simple; otherwise use indexed filters plus title/digest/content keyword matching for beta validation.
- Article detail should expose source link, stored content, metadata, comments if present, and LLM Wiki reference status.
- Missing comments or engagement metrics should display as unavailable/enrichment failed, not as a failed archive.
- Review state should reuse the LLM Wiki artifact fields: `summary_status`, `learning_status`, `content_role`, `lifecycle`, and `tier`.

## Export Flow

- User triggers an LLM Wiki export from the archive/search view or export page.
- Server creates a `knowledge_exports` row with pending/running/succeeded/failed status.
- Export job reads archived articles for the requested user/scope, generates source/reference/entity/index/manifest/log artifacts, writes a zip to local disk/volume, and stores its `storage_key`.
- Export jobs are independent from daily sync jobs so sync failures and export failures can be retried and displayed separately.
- Do not pre-generate or regenerate export packages after every daily sync in the first MVP.

## Billing Boundary

- MVP should use manual/private beta entitlement: `free`, `pro`, `team_candidate`.
- Store plan and entitlement state in MySQL, likely on `users` or a directly owned entitlement table.
- Enforce simple quotas in app logic:
  - monitored accounts
  - daily sync jobs/articles
  - retention/export availability
- Quota checks must run server-side before creating monitored accounts, sync jobs, and export jobs.
- Client UI can show quota usage, but it must not be trusted for enforcement.
- Do not build full payment provider integration until at least a few users agree to pay.
- Future Stripe/payment integration should map external customer/subscription IDs to internal `user_id` and entitlement records. It should not become the ownership key for archives, WeChat sessions, or exports.

## Pricing Change Guide

- `free`, `pro`, and `team_candidate` are MVP validation labels, not permanent commercial packaging.
- When strategy changes, update the PRD first, then quota policy constants/config, then database migrations or grandfathering rules if existing users are affected.
- Keep quota policy centralized so changing account/sync/export limits does not require editing unrelated business logic.
- Payment automation should be added after manual entitlement proves users will pay for monitored accounts, daily sync, search, and LLM Wiki export.

## Compatibility

- Existing local IndexedDB download/export remains available.
- Existing `obsidian` export artifact contract remains the export target.
- Existing account search/add and account manifest ideas should be reused for SaaS subscription input where practical.
- Existing Public API remains unchanged in MVP planning.
- No browser extension, team workspace, or enterprise deployment in this task.
- Private beta manual entitlement is the first monetization model; Stripe/self-serve billing remains a future option.
- MySQL is the first MVP database choice; Supabase/Postgres/vector search remain future options.
- MySQL basic search is the first MVP search choice; vector/semantic/external search remain future options.
- Docker/Node cron is the first MVP sync runtime; Redis/BullMQ/Cloudflare Cron remain future options.
- Minimal first-party auth is the first MVP identity choice; GitHub/Google OAuth remains a future option.
- Local disk/volume storage is the first artifact storage backend; object storage remains a future option.
- On-demand export jobs are the first LLM Wiki generation mode; automatic post-sync export regeneration remains a future option.
- Independent SaaS dashboard pages are the first frontend model; merging SaaS state into local downloader pages remains out of scope.

## Risks

- WeChat session expiration and risk control can make daily sync unreliable. The UI must expose re-login and failed-sync states clearly.
- Optional comments and engagement metrics may fail more often than article HTML fetching. They must have separate status/failure reasons.
- Server-side scheduled crawling can trigger rate limits. MVP should keep quotas low and conservative.
- First-page-only daily sync can miss very high-frequency accounts that publish more than the page size between runs. This is accepted for MVP and can be addressed later with paid crawl-depth controls or manual backfill.
- Cron-based sync can duplicate work if multiple workers run concurrently. Add simple MySQL job status/locking before supporting multi-instance deployment.
- Export jobs can become expensive if users repeatedly generate large zips. MVP should enforce export quotas or recent-export reuse by plan.
- Local disk storage requires deployment volume backup and makes multi-instance deployment harder. MVP should document backup needs and avoid multi-instance assumptions.
- Storing article HTML and user WeChat session data raises privacy and compliance risk. MVP should be explicit about user-owned archiving and session expiry.
- Failing to bind WeChat sessions and archives to `user_id` creates multi-tenant data leakage risk. Ownership must be enforced in schema and query filters.
- Storing WeChat credentials incorrectly can expose user login state. MVP must encrypt at rest and keep raw cookies server-only even before billing is automated.
- If imported account manifests lack stable `fakeid`, they should be rejected rather than stored as name-only subscriptions.
