# Implementation Plan

## Checklist

1. Add server resource localization helpers.
   - Extract image URLs from normalized HTML.
   - Download allowlisted image URLs with timeout and max-size guard.
   - Write image artifacts and manifest JSON.
   - Rewrite HTML `src`, `data-src`, and simple background URLs.

2. Integrate localization into `archiveArticle()`.
   - Keep article archive successful if only resource downloads fail.
   - Save manifest key to `article_contents.resourceManifestStorageKey`.
   - Save preview HTML with local resource endpoints for downloaded images.

3. Add authenticated resource endpoint.
   - `GET /api/saas/archive/:id/resources/:resourceId`
   - Check SaaS session and article ownership.
   - Resolve `resourceId` through the manifest.
   - Return binary artifact with private cache headers.

4. Add backfill script.
   - `yarn saas:archive:localize-resources` or equivalent.
   - Idempotently localize existing archived articles missing manifests.
   - Print counts: processed, localized, skipped, failed.

5. Update archive preview behavior if needed.
   - Keep iframe preview.
   - Ensure `原文` preview uses localized HTML for articles with manifests.
   - Keep `文本` fallback unchanged.

6. Update Trellis spec.
   - Extend SaaS archive preview scenario with local resource manifest contract.

7. Validate.
   - `yarn format <changed files>`
   - `PUPPETEER_SKIP_DOWNLOAD=1 yarn build`
   - `docker compose --env-file .env.docker.example up --build -d`
   - Run one SaaS sync or backfill.
   - Open `/dashboard/archive` and confirm at least one preview image loads from `/api/saas/archive/.../resources/...`.

## Review Gates

- Do not store images in MySQL.
- Do not expose storage keys in client-generated URLs.
- Do not widen SSRF host allowlist beyond required WeChat article/CDN hosts.
- Do not let image download failures mark otherwise valid articles as failed.

## Rollback Points

- After helper implementation, before archive integration.
- After archive integration, before backfill.
- After endpoint/UI integration, before running backfill on existing data.
