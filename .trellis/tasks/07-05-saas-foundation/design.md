# Design

## Scope

This task builds the minimum SaaS foundation for the paid LLM Wiki MVP. It should not implement monitor-account UI, daily sync, archive search, or export generation. Those are separate child tasks.

## Existing Evidence

- The project is a Nuxt 3 SPA with Nitro server APIs and SSR disabled.
- There is no current MySQL, Drizzle, Kysely, or Prisma layer in `package.json`.
- Existing WeChat login state is stored by `server/utils/CookieStore.ts` using Nitro KV keys like `cookie:{authKey}`.
- Existing `CookieStore` is keyed by raw `authKey`, not by app `user_id`.
- Existing WeChat cookie KV values are not encrypted by an app-level secret.
- Existing `AccountCookie.isExpired` is a TODO and always returns false.
- Browser IndexedDB under `store/v2/` remains the local/manual downloader source of truth.

## Architecture

- Add a server-only SaaS foundation under `server/saas/` or an equivalent server-only module namespace.
- Use MySQL as the business database.
- Use Drizzle as the typed schema/migration layer unless implementation evidence blocks it.
- Add server-side session handling for app users without GitHub/Google OAuth.
- Add encrypted WeChat session persistence tied to `user_id`.
- Add quota policy in one server-side module.
- Add local artifact storage helper that maps logical `storage_key` values to files under a configured data directory.

## Environment

Add required server-only environment/config values:

- `DATABASE_URL`: MySQL connection string.
- `SESSION_SECRET`: signs/encrypts app session cookies.
- `SESSION_ENCRYPTION_KEY`: encrypts WeChat cookie/auth payloads at rest.
- `SAAS_ARTIFACT_BASE`: local disk/volume base path, default `.data`.

Do not expose these values through `runtimeConfig.public`.

## Database Entities

Minimum foundation schema:

- `users`
  - `id`
  - `email`
  - `status`
  - `plan`
  - `entitlement_status`
  - `created_at`
  - `updated_at`
- `app_sessions`
  - `id`
  - `user_id`
  - `session_hash`
  - `expires_at`
  - `created_at`
  - `updated_at`
- `wechat_sessions`
  - `id`
  - `user_id`
  - `auth_key_hash`
  - `encrypted_payload`
  - `status`
  - `expires_at`
  - `last_validated_at`
  - `invalid_reason`
  - `created_at`
  - `updated_at`
- `monitored_accounts`
  - `id`
  - `user_id`
  - `fakeid`
  - `nickname`
  - `alias`
  - `service_type`
  - `avatar`
  - `source`
  - `sync_enabled`
  - `last_synced_at`
  - `created_at`
  - `updated_at`
- `sync_jobs`
  - `id`
  - `user_id`
  - `monitored_account_id`
  - `status`
  - `attempts`
  - `new_count`
  - `skipped_count`
  - `failed_count`
  - `failure_reason`
  - `started_at`
  - `finished_at`
  - `created_at`
  - `updated_at`
- `archived_articles`
  - `id`
  - `user_id`
  - `monitored_account_id`
  - `fakeid`
  - `aid`
  - `url`
  - `title`
  - `author`
  - `digest`
  - `cover_url`
  - `publish_at`
  - `content_hash`
  - `archive_status`
  - `failure_reason`
  - `created_at`
  - `updated_at`
- `article_contents`
  - `id`
  - `user_id`
  - `archived_article_id`
  - `raw_html_storage_key`
  - `markdown_storage_key`
  - `normalized_text`
  - `resource_manifest_storage_key`
  - `created_at`
  - `updated_at`
- `article_enrichments`
  - `id`
  - `user_id`
  - `archived_article_id`
  - `comments_storage_key`
  - `metrics_json`
  - `status`
  - `failure_reason`
  - `created_at`
  - `updated_at`
- `knowledge_exports`
  - `id`
  - `user_id`
  - `status`
  - `scope_json`
  - `article_count`
  - `manifest_json`
  - `artifact_storage_key`
  - `failure_reason`
  - `started_at`
  - `finished_at`
  - `created_at`
  - `updated_at`

All user-owned tables must either contain `user_id` directly or have a strict owner chain. Prefer direct `user_id` on MVP tables to simplify query filtering.

## Ownership And Security

- Every SaaS query must filter by current `user_id`.
- WeChat credential payloads must be encrypted before database write.
- Raw WeChat cookies must never be returned by client-facing APIs.
- Decrypt WeChat payloads only in server-side code that needs to call WeChat APIs.
- Store only `auth_key_hash`, not raw auth keys, for lookup/debug where possible.
- If decryption fails, mark the WeChat session invalid and require re-login.

## Session Model

MVP session should be first-party and private-beta oriented:

- No OAuth.
- No self-serve signup requirement in this foundation task.
- A server-side endpoint or seed path can create/invite beta users.
- Browser receives only an app session cookie.
- App session cookie maps to `app_sessions.session_hash` and then to `user_id`.

## Quota Policy

Centralize plan limits in a server-side module:

- `free`: 3 monitored accounts, manual sync or limited daily sync, limited exports.
- `pro`: 30 monitored accounts, daily sync, LLM Wiki export, search.
- `team_candidate`: manually assigned higher limits.

Quota checks must be server-side and reusable by later child tasks.

## Artifact Storage

Add a local storage helper:

- Base path: `SAAS_ARTIFACT_BASE` or `.data`.
- Archive keys: `archives/{user_id}/{article_id}/raw.html`, `archives/{user_id}/{article_id}/article.md`.
- Export keys: `exports/{user_id}/{export_id}/llm-wiki.zip`.
- Helper should validate that resolved paths stay inside base path.
- Do not implement S3/R2/OSS/MinIO in this task.

## Compatibility

- Do not change existing local IndexedDB tables.
- Do not remove Nitro KV cookie behavior until SaaS-owned WeChat session flow is explicitly migrated.
- Public API endpoints remain unchanged.
- Existing local manual downloader/exporter should keep working.

## Risks

- Adding DB dependencies may affect Cloudflare Pages builds. The MVP SaaS path can be Docker/Node first; Cloudflare support can remain non-MVP.
- Cookie/session code touches sensitive auth paths. Keep SaaS auth additions separate from existing WeChat proxy behavior where practical.
- Local disk artifact storage needs backup and single-instance assumptions.
