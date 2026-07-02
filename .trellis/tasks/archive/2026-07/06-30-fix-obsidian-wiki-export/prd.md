# Fix Obsidian Wiki export

## Goal

Make `导出 -> Obsidian Wiki` work reliably when selected articles are missing cached content. The UI must not remain stuck at `抓取中 0/1`, and users must get either a valid Obsidian wiki export or a clear failure message.

## Requirements

- Preserve the existing export type and menu entry: `obsidian` / `Obsidian Wiki`.
- Keep content export gated on valid downloaded HTML.
- If prerequisite HTML download fails, finish the download state and show a clear failure instead of leaving the user with ambiguous progress.
- During Obsidian export, track how many selected articles were actually written versus skipped.
- Do not show Obsidian export success when no article files were created.
- Fallback HTML download must use the same proxy list, proxy authorization, and matching credential source as the main downloader.
- Single-article URL downloads must not depend on placeholder IndexedDB article ids. They must first fetch article HTML by URL, parse real `cgiDataNew.bizuin/mid/idx`, then rewrite the local article/cache record before export.
- Manual `抓取 -> 文章内容`, add-URL auto download, and pre-export missing-content download must share the same single-article hydration path.
- Keep the current vault layout: `sources/wechat/...`, `references/wechat/...`, `entities/...`, `index.md`, `.manifest.json`, and `log.md`.
- Preserve unrelated dirty worktree changes.

## Acceptance Criteria

- [ ] Selecting one article without cached content and choosing `Obsidian Wiki` either downloads content then exports, or shows a clear failure toast.
- [ ] A failed prerequisite download returns a final status with failed/deleted counts and resets loading state.
- [ ] Fallback HTML download uses `preferences.privateProxyList` and `auto-detect-credentials:credentials`, not legacy localStorage keys.
- [ ] Single-article downloads with short `mp.weixin.qq.com/s/...` links can hydrate the row from real HTML instead of failing on `SINGLE_ARTICLE_FAKEID`.
- [ ] If all articles are skipped during Obsidian export, the export reports failure instead of success.
- [ ] A successful Obsidian export writes non-empty source/reference files plus index, manifest, log, and entity files.
- [x] `yarn build` passes.

## Notes

- Primary reported failure mode is the screenshot state `抓取中 0/1` / `成功:0, 失败:1`, so prerequisite HTML download success is the priority.
- Root cause narrowed after user retest: album download works because it downloads by URL without first relying on `db.article`; single-article download was creating placeholder records with `SINGLE_ARTICLE_FAKEID` and synthetic `aid`, so downstream content/export lookup could not reliably use the real article identity.
