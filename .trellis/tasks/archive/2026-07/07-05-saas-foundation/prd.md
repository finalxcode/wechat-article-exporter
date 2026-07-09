# SaaS Foundation

## Goal

Build the minimum hosted SaaS foundation required before monitor accounts, daily sync, archive search, or LLM Wiki exports can be implemented.

## Requirements

- Parent task: `07-04-saas-llm-wiki-mvp`.
- Depends on: none. This is the first implementation child task.
- Add MySQL as the SaaS business database.
- Add a typed schema and migration layer, preferably Drizzle unless implementation evidence points elsewhere.
- Add core SaaS entities:
  - `users`
  - plan/entitlement fields or a directly owned entitlement table
  - encrypted WeChat sessions
  - monitored accounts
  - sync jobs
  - archived articles
  - article content/enrichment records
  - knowledge exports
- Ensure every SaaS-owned table includes `user_id` or has a direct owner chain to `user_id`.
- Add minimal first-party identity for private beta: email/invite/manual activation, server-side session cookie, `users.plan`, and `users.entitlement_status`.
- Add server-side quota policy for `free`, `pro`, and `team_candidate`.
- Add a server-only encryption helper backed by `SESSION_ENCRYPTION_KEY` or equivalent for WeChat cookie/auth payloads.
- Raw WeChat cookies/session credentials must never be returned to browser APIs.
- Add local disk/volume artifact storage abstraction using `storage_key`.
- Keep Nitro KV limited to short-lived cookie/cache data only.
- Keep browser IndexedDB as local/manual workflow storage only.
- Do not add GitHub/Google OAuth, Stripe, Supabase/Postgres, object storage, vector search, or distributed queues in this task.

## Acceptance Criteria

- [x] MySQL connection, schema, and migration flow exist for SaaS tables.
- [x] Minimal user/session model can identify a SaaS `user_id` server-side.
- [x] Plan/entitlement state and centralized quota policy exist.
- [x] WeChat session payloads are encrypted at rest and cannot be read through client APIs.
- [x] Storage helper can map archive/export `storage_key` values to local disk/volume paths.
- [x] Ownership constraints are explicit for all SaaS tables.
- [x] Existing local downloader/exporter IndexedDB workflow remains untouched.

## Notes

- This task unlocks all other SaaS MVP child tasks.
- Future pricing changes must update `PRD.md` before quota policy changes.
- `yarn db:generate` succeeded and generated the initial MySQL migration. Running `yarn db:migrate` requires a real `DATABASE_URL`.
