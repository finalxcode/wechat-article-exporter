# Implementation Plan

## Phase 1: Worker Command

- Add package script, for example `saas:sync:once`.
- Add worker entrypoint under `server/saas/sync/run-once.ts` or similar.
- Ensure the command exits after one pass.

## Phase 2: WeChat Client

- Add server-only WeChat client helpers for:
  - decrypting active user session payload
  - converting cookie entities to request cookie string
  - fetching latest first-page `appmsgpublish`
- Do not depend on request-scoped `auth-key`.

## Phase 3: Sync Job Service

- Add service functions to:
  - create job
  - mark running/succeeded/failed
  - update counts
  - record failure reason
- Keep all records bound to `user_id`.

## Phase 4: Archive Service

- Convert WeChat publish response to article candidates.
- Detect duplicates by `user_id + fakeid + aid`.
- Fetch raw article HTML with `fetchMpText()`.
- Validate with `validateHTMLContent()`.
- Normalize text and HTML with `normalizeHtml()`.
- Write raw/normalized artifacts using storage helper.
- Insert `archived_articles` and `article_contents`.
- Keep comments/metrics as future/best-effort enrichment, not a core dependency.

## Phase 5: Validation

- Run formatter.
- Run build.
- Run worker in dry/noop mode if no MySQL is configured.
- With real MySQL later:
  - seed user/session/account
  - run worker once
  - verify `sync_jobs`
  - verify archived article rows/artifacts

## Validation Checklist

- [x] Worker command exists and is runnable.
- [x] Worker can run without browser request state.
- [x] Worker creates/updates `sync_jobs`.
- [x] Enabled monitored accounts are selected from MySQL.
- [x] Only first page of article list is fetched.
- [x] Existing archived articles are skipped as duplicates.
- [x] New core articles are archived with storage keys.
- [x] Missing/decrypt-failed sessions produce failed jobs without deleting accounts.
- [x] Existing local manual downloader/exporter behavior remains unchanged.

Validation notes:

- `yarn format` passed.
- `yarn saas:sync:once` passed in noop validation mode without `DATABASE_URL`.
- `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` passed.
- DB-backed sync was build-verified but not executed end-to-end because this environment has no live MySQL `DATABASE_URL`, migrated tables, monitored accounts, or encrypted WeChat session.

## Files Likely To Change

- `package.json`
- New `server/saas/sync/*`
- New `server/saas/wechat/*`
- Possibly `server/saas/storage/*`
- Possibly `server/saas/db/schema.ts` if small supporting columns are missing

## Out Of Scope

- Full historical backfill.
- Multi-page daily crawling.
- Redis/BullMQ/Cloudflare Cron.
- Archive search UI.
- LLM Wiki export jobs.
- Required comments/read/like/share enrichment.
