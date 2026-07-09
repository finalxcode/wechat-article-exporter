# SaaS Archive Search

## Goal

Implement hosted archive search and review UI for SaaS-archived WeChat articles.

## Requirements

- Parent task: `07-04-saas-llm-wiki-mvp`.
- Depends on: `07-05-saas-foundation`, `07-05-saas-monitor-accounts`, and `07-05-saas-daily-sync-worker`.
- Add a separate SaaS archive route/section, expected as `/dashboard/archive`.
- Search must use MySQL basic search:
  - account filter
  - title keyword
  - publish date range
  - archive status
  - basic keyword matching over normalized article text
- Do not introduce vector search, semantic search, Meilisearch, OpenSearch, or LLM question-answering search.
- MySQL Chinese full-text search is optional only if it stays small; otherwise use indexed filters plus title/digest/content keyword matching.
- Add article detail/review view showing source link, title, account, publish metadata, stored content preview, optional comments/metrics when available, and archive/enrichment status.
- Review state should support LLM Wiki fields such as `summary_status`, `learning_status`, `content_role`, `lifecycle`, and `tier`.
- Hosted archive UI must remain separate from local IndexedDB article pages.

## Acceptance Criteria

- [x] `/dashboard/archive` or equivalent independent SaaS archive area exists.
- [x] Search returns only the current user's archived articles.
- [x] Search supports account/title/date/status and normalized text keyword matching.
- [x] Article detail displays core content even when optional comments/metrics are missing.
- [x] Optional enrichment failures are visible without marking the article archive failed.
- [x] No vector/semantic/external search infrastructure is introduced.
- [x] Existing local `/dashboard/article` and `/dashboard/single` workflows remain unchanged.

## Notes

- This task unlocks user review before LLM Wiki export.
- Implemented with MySQL filters and `LIKE` matching only. No vector, semantic, or external search service was added.
- Added review fields to `archived_articles`: `summary_status`, `learning_status`, `content_role`, `lifecycle`, and `tier`.
