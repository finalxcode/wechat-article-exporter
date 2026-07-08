# SaaS Daily Sync Worker

## Goal

Implement the hosted daily sync worker that checks monitored accounts and archives newly published articles.

## Requirements

- Parent task: `07-04-saas-llm-wiki-mvp`.
- Depends on: `07-05-saas-foundation` and `07-05-saas-monitor-accounts`.
- Add a Docker/Node runnable worker command in the same repository.
- Use MySQL `sync_jobs` as the job ledger and UI-visible status source.
- For each enabled monitored account, fetch only the latest first page of articles, roughly the current 20-item page size.
- Decrypt WeChat credentials only server-side immediately before making WeChat requests.
- Detect new articles by stable identity such as URL, aid, and content hash.
- Archive required core article data:
  - fakeid/account identity
  - URL/aid
  - title, author, digest, publish time, cover when available
  - raw HTML storage key
  - normalized text or Markdown storage key/content
  - archive status and failure reason
- Attempt comments, read counts, like counts, share counts, and similar metrics as best-effort optional enrichments with separate status/failure reason.
- Do not fail article archive success when optional enrichment fails.
- Do not implement full historical backfill, multi-page daily crawling, per-account crawl depth, Redis/BullMQ, or Cloudflare Cron in this task.

## Acceptance Criteria

- [x] Worker can be run manually from the repository.
- [x] Worker creates and updates `sync_jobs` with status, counts, timestamps, attempts, and failure reason.
- [x] Worker processes enabled monitored accounts owned by users.
- [x] Worker fetches only latest first-page article lists.
- [x] New articles are archived once and duplicates are skipped.
- [x] Core article archive succeeds without comments/engagement metrics.
- [x] Missing, expired, or undecryptable WeChat credentials mark the relevant session/job invalid and request re-login.
- [x] Existing local manual download/export behavior remains unchanged.

## Notes

- This task produces archived content for archive search and LLM Wiki export.
- `yarn saas:sync:once` runs in noop validation mode when `DATABASE_URL` is not configured outside production.
- Full end-to-end sync requires a live MySQL `DATABASE_URL`, migrated SaaS tables, monitored accounts, and a valid encrypted WeChat session.
