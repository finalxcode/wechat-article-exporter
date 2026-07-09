# SaaS Archive Local Resource Preview

## Goal

Make SaaS archive previews durable and visually faithful by storing article image resources locally and rewriting archived HTML to use authenticated local resource URLs instead of relying on WeChat remote image URLs.

## Requirements

- Parent task: `07-04-saas-llm-wiki-mvp`.
- Depends on: `07-05-saas-foundation`, `07-05-saas-daily-sync-worker`, and `07-05-saas-archive-search`.
- Current `/dashboard/archive` HTML preview must remain iframe-based.
- New archives should:
  - extract image resources from normalized article HTML;
  - download supported image resources during SaaS sync;
  - store binary resources under `SAAS_ARTIFACT_BASE`, not in MySQL;
  - write a JSON resource manifest artifact;
  - persist only the manifest storage key and existing metadata in MySQL;
  - rewrite preview HTML so image `src` / relevant lazy-load attributes point at local authenticated resource endpoints.
- Existing archived articles should have a repair path to localize resources without requiring the article to be re-added as a monitored account.
- If an image download fails, the article archive should still succeed when the HTML/text archive succeeded.
- Resource download failures should be visible in the manifest and should fall back to the original remote URL for preview.
- Do not iframe the live WeChat article as the source of truth.
- Do not store image blobs directly in MySQL.
- Do not expose artifact storage keys as arbitrary file paths to the browser.
- All resource reads must enforce SaaS ownership through `requireCurrentSaasUser()`.

## Acceptance Criteria

- [ ] New SaaS sync archives save a resource manifest artifact for articles with images.
- [ ] Downloaded images are stored under article-scoped artifact paths, for example `archives/{userId}/{articleId}/assets/...`.
- [ ] Archived HTML preview uses local resource URLs for successfully downloaded images.
- [ ] The archive detail iframe still renders through an authenticated SaaS endpoint.
- [ ] A new authenticated resource endpoint returns only resources owned by the current SaaS user.
- [ ] Failed image downloads do not fail the whole article archive; manifest records the failure and preview keeps the original URL.
- [ ] Existing articles can be repaired/backfilled from stored `raw.html` or normalized HTML artifacts.
- [ ] Resource localization is covered by focused unit/integration-level checks where practical, plus `PUPPETEER_SKIP_DOWNLOAD=1 yarn build`.
- [ ] Docker Compose runtime still starts successfully after the change.

## Notes

- WeChat remote image URLs may continue to work for some articles, but they are not reliable long-term archive storage.
- Database should store metadata and artifact pointers; durable blobs belong in the mounted app data volume.
