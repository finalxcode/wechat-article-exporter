# Design

## Scope

This task adds a manually runnable Docker/Node daily sync worker for hosted SaaS monitoring. It should process enabled monitored accounts, fetch the latest first page of articles, archive new core article content, and record job status in MySQL.

It should not implement archive search UI, LLM Wiki export jobs, historical backfill, distributed queues, or Cloudflare Cron.

## Dependencies

- Requires `07-05-saas-foundation`.
- Requires `07-05-saas-monitor-accounts`.
- Uses foundation modules:
  - MySQL/Drizzle schema.
  - encrypted WeChat sessions.
  - local artifact storage helper.
  - quota policy where needed later.

## Existing Evidence

- Browser/manual article list fetching uses `/api/web/mp/appmsgpublish` and `getArticleList()`.
- `/api/web/mp/appmsgpublish` depends on `CookieStore` and `auth-key` request state.
- SaaS worker must not depend on browser cookies; it should read encrypted `wechat_sessions`, decrypt on the server, and call WeChat directly.
- Article HTML fetch can reuse `fetchMpText()`.
- HTML validation/normalization can reuse `validateHTMLContent()` and `normalizeHtml()` from `shared/utils/html.ts`.
- Current MVP decision: fetch only the latest first page, around 20 articles.

## Worker Runtime

- Add a repository command such as `yarn saas:sync:once`.
- The command should run under Node/Docker and exit after one pass.
- The worker should be suitable for system cron or container cron later.
- No Redis, BullMQ, background daemon, or Cloudflare Cron in this task.

## Data Flow

1. Load enabled monitored accounts from MySQL.
2. For each account, find an active WeChat session for the same `user_id`.
3. Decrypt WeChat session payload only inside server-side worker code.
4. Fetch latest first page from WeChat `appmsgpublish`.
5. Create/update a `sync_jobs` row with status and counts.
6. Parse WeChat publish response into article candidates.
7. Skip articles already archived for `user_id + fakeid + aid`.
8. For new articles, fetch raw HTML, validate it, normalize text/HTML, compute content hash, write artifacts to local storage, and insert `archived_articles` + `article_contents`.
9. Optional comments/metrics enrichment can be represented as pending/skipped, but failure must not fail core archive.
10. Update sync job counts and account `last_synced_at`.

## WeChat Request Contract

For article list:

- endpoint: `https://mp.weixin.qq.com/cgi-bin/appmsgpublish`
- required values:
  - token from decrypted WeChat session payload
  - cookie string from decrypted cookie entities
  - fakeid from monitored account
  - begin `0`
  - count `20`
  - no keyword

The worker should classify missing/invalid/decrypt-failed sessions as session-invalid job failures.

## Archive Contract

Required article archive data:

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
- raw HTML storage key
- Markdown or normalized HTML storage key where available
- `normalized_text`

Storage keys should use the foundation helper, for example:

- `archives/{user_id}/{article_id}/raw.html`
- `archives/{user_id}/{article_id}/article.html`

## Error Handling

- One failed account should not stop the whole worker pass.
- Missing/expired/undecryptable WeChat session should:
  - mark the job failed with a clear reason
  - avoid deleting monitored accounts
  - keep the session invalid state visible for future UI
- Deleted/risk-control/parse-failed articles should be recorded as failed/skipped with failure reason.
- Duplicate articles should increment skipped count, not fail the job.

## Compatibility

- Do not change existing local `/dashboard/account` sync behavior.
- Do not remove or rewrite `CookieStore`.
- Do not require browser IndexedDB for SaaS sync.

## Risks

- `parseCgiDataNew()` may depend on an external eval service on the server. Core archive should not depend on it when article list metadata already has enough fields.
- WeChat rate limits/risk control can affect server-side sync. MVP only fetches first page to keep request volume low.
- Without a live MySQL and valid WeChat session, local verification will be limited to build and pure helper checks.
