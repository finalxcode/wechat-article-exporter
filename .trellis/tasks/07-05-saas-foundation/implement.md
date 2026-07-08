# Implementation Plan

## Phase 1: Dependencies And Config

- Add MySQL/Drizzle dependencies:
  - `drizzle-orm`
  - `mysql2`
  - `drizzle-kit` as a dev dependency
- Add scripts for generating/running migrations.
- Add server-only runtime config for `DATABASE_URL`, `SESSION_SECRET`, `SESSION_ENCRYPTION_KEY`, and `SAAS_ARTIFACT_BASE`.
- Update `.env.example` with the new variables.

## Phase 2: Database Layer

- Create a server-only DB module, for example `server/saas/db/`.
- Define Drizzle schema for foundation tables.
- Add migration configuration.
- Add connection helper that is only imported server-side.
- Add basic migration validation command.

## Phase 3: Auth Foundation

- Add user/session helpers:
  - get current SaaS user from app session cookie
  - create beta/manual user
  - create/revoke app session
- Add minimal private-beta API endpoints only if needed to validate the flow.
- Do not implement GitHub/Google OAuth.
- Do not implement Stripe or self-serve billing.

## Phase 4: WeChat Session Security

- Add encryption helper for WeChat payloads.
- Persist encrypted WeChat session records tied to `user_id`.
- Add helper APIs/functions to store, load, decrypt, and invalidate WeChat sessions.
- Keep raw WeChat cookies server-only.
- Avoid broad rewrites of the existing `CookieStore` until monitor/sync tasks need migration.

## Phase 5: Quota Policy

- Add centralized quota module for `free`, `pro`, and `team_candidate`.
- Add functions for account quota, sync quota, export quota, and retention/export availability checks.
- Do not rely on client-side quota checks for enforcement.

## Phase 6: Artifact Storage

- Add local artifact storage helper:
  - resolve `storage_key` under configured base directory
  - write/read/delete files
  - reject path traversal
  - create parent directories as needed
- Keep object storage out of scope.

## Phase 7: Validation

- Run formatter.
- Run type/build check if feasible.
- Verify migration files are generated and schema is internally consistent.
- Verify encryption roundtrip works in a server-side unit/manual check.
- Verify storage helper rejects path traversal and writes under `.data`.

## Validation Checklist

- [x] `yarn` or dependency install succeeds.
- [x] Migration generation succeeds.
- [x] MySQL schema includes required SaaS foundation tables.
- [x] App session helper can resolve a `user_id`.
- [x] WeChat payload encryption/decryption roundtrip works.
- [x] Raw encrypted payload is not plaintext JSON.
- [x] Quota module returns expected limits for `free`, `pro`, and `team_candidate`.
- [x] Storage helper resolves safe keys and rejects unsafe keys.
- [x] Existing local downloader/exporter pages still build.

Validation notes:

- `PUPPETEER_SKIP_DOWNLOAD=1 yarn add ...` was required because Puppeteer's Chrome download failed during dependency install.
- `yarn db:generate` succeeded and generated `server/saas/db/migrations/0000_naive_xavin.sql`.
- `yarn build` succeeded.
- A manual Node/tsx helper check verified encryption roundtrip, no plaintext leakage, quota lookup, artifact write/read/delete, and path traversal rejection.
- `yarn db:migrate` was not run because no live MySQL `DATABASE_URL` was provided in this environment.

## Files Likely To Change

- `package.json`
- `yarn.lock`
- `.env.example`
- `nuxt.config.ts`
- New `drizzle.config.*`
- New `server/saas/db/*`
- New `server/saas/auth/*`
- New `server/saas/security/*`
- New `server/saas/quota/*`
- New `server/saas/storage/*`
- Possibly `server/utils/CookieStore.ts` only if a narrow compatibility hook is needed

## Out Of Scope

- Monitor account UI.
- Daily sync worker.
- Archive search UI.
- LLM Wiki export jobs.
- Stripe/self-serve billing.
- OAuth/social login.
- Object storage.
- Vector or semantic search.
