# Design

## Scope

This task upgrades SaaS archive preview fidelity by localizing article image resources at archive time and serving them back through authenticated SaaS endpoints. It does not add vector search, semantic search, OCR, or full media localization for video/audio/miniprogram cards.

## Existing Evidence

- `server/saas/sync/archive.ts` currently stores:
  - `raw.html`
  - normalized HTML as `article.html`
  - `normalizedText`
  - no resource manifest key.
- `server/saas/db/schema.ts` already has `article_contents.resource_manifest_storage_key`.
- `server/saas/storage/artifacts.ts` already supports safe storage-key resolution under `SAAS_ARTIFACT_BASE`.
- `/dashboard/archive` now uses iframe HTML preview through `/api/saas/archive/:id/html`.
- Existing client export logic in `utils/download/Exporter.ts` already has the model: extract resources, download them, create a URL map, then rewrite HTML image paths.

## Target Data Model

Use existing columns and artifact storage:

- `article_contents.resource_manifest_storage_key`
  - points to a JSON artifact.
- Resource blobs:
  - `archives/{userId}/{articleId}/assets/{hash-or-seq}.{ext}`
- Rewritten preview HTML:
  - either overwrite/save a separate localized HTML artifact, or continue using `article.html` after rewrite.

Recommended manifest shape:

```json
{
  "version": 1,
  "createdAt": "2026-07-06T00:00:00.000Z",
  "resources": [
    {
      "type": "image",
      "originalUrl": "https://mmbiz.qpic.cn/...",
      "storageKey": "archives/user/article/assets/img_001.webp",
      "contentType": "image/webp",
      "size": 12345,
      "sha256": "...",
      "status": "downloaded"
    },
    {
      "type": "image",
      "originalUrl": "https://...",
      "status": "failed",
      "failureReason": "HTTP 403"
    }
  ]
}
```

## Server Flow

### New Archive Flow

1. Fetch article HTML from WeChat.
2. Validate and normalize HTML.
3. Extract image URLs from:
   - `img[src]`
   - `img[data-src]`
   - optionally inline `background-image: url(...)`
4. Download image resources using a WeChat-safe fetch helper:
   - allow `https://mp.weixin.qq.com`
   - allow WeChat image CDN hosts needed by article HTML, such as `mmbiz.qpic.cn` after explicit validation
   - preserve SSRF host allowlisting
   - use timeout and size guard
5. Write image artifacts.
6. Build URL map from original URL to authenticated local resource URL.
7. Rewrite normalized HTML with local resource URLs.
8. Save rewritten HTML and manifest.
9. Insert/update `article_contents.resource_manifest_storage_key`.

### Existing Article Backfill

Add a server-side script or command that:

1. selects archived articles with missing `resource_manifest_storage_key`;
2. reads `rawHtmlStorageKey` or `markdownStorageKey`;
3. localizes resources;
4. updates article content row.

This should be idempotent and safe to rerun.

## API Design

Add an authenticated resource endpoint:

```text
GET /api/saas/archive/:id/resources/:resourceId
```

Endpoint requirements:

- require current SaaS user;
- confirm article belongs to user;
- read manifest;
- map `resourceId` to a manifest entry;
- refuse failed/missing entries;
- return blob with stored `contentType`;
- set private cache headers.

HTML preview should use this endpoint in image `src` values, not raw storage keys.

## Security

- Never accept a storage key directly from the browser.
- Never fetch arbitrary image URLs; keep a host allowlist.
- Keep redirect handling conservative. If redirects are needed for WeChat CDN, only follow same-host or explicitly allowlisted target hosts.
- Add response size limits for image downloads to prevent oversized artifact writes.
- Keep iframe preview sandboxed.

## Compatibility

- Existing archives without manifests continue to display through remote URLs until repaired.
- Existing text search is unchanged because `normalizedText` remains the search source.
- LLM Wiki export can later reuse the resource manifest, but that is not required for this task.

## Rollout

1. Implement server resource localization for new syncs.
2. Add resource serving endpoint.
3. Update HTML preview rewriting.
4. Add backfill command for existing archives.
5. Run backfill on local Docker data.

## Rollback

- Revert preview to the current `/api/saas/archive/:id/html` artifact.
- Keep resource artifacts and manifests harmlessly unused.
- Existing `normalizedText` and metadata remain valid.
