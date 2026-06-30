# Implementation Plan

1. Activate this Trellis task.
2. Patch `Downloader` fallback handling so failed HTML fallback reliably results in `failed` status and progress/finish events.
3. Patch `Exporter` Obsidian generation to count written/skipped articles and fail clearly when zero articles are exported.
4. Patch fallback HTML download to consume the same proxy and credential source as the main downloader.
5. Patch `pages/dashboard/single.vue` so single-article rows hydrate by URL first, parse real `cgiDataNew.bizuin/mid/idx`, rewrite the placeholder article key, cache HTML, and update row state.
6. Route add-URL auto download, manual `抓取 -> 文章内容`, and export prerequisite downloads through the same single-article hydration path.
7. Patch UI/composable error messages only if current catch paths do not present the new failures clearly.
8. Build with `yarn build`.
9. Run a focused diff review and avoid touching unrelated dirty files.

## Verification

- `git diff --check`
- `yarn build`
