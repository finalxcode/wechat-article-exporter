# Fix Single-Article Export to Obsidian/Word/PDF

## Goal

Make single-article export to Obsidian Wiki, Word, and PDF work reliably when the article has cached HTML content. The current flow leaves users with ambiguous failures or silent successes with zero files written.

## Requirements

### 1. PDF Export Must Report Zero-File Failures

`exportPdfFiles()` currently has no check for zero files written. If all articles are skipped (missing HTML cache), the export silently succeeds with no output files.

**Fix:** Track written/skipped counts in `exportPdfFiles()` and throw an error when zero files are written, matching the pattern used in `exportObsidianWikiFiles()` and `exportWordFiles()`.

### 2. ensureSelectedContentDownloaded() Must Refresh Row State After Fallback Downloads

After `download('html', ...)` fallback in `ensureSelectedContentDownloaded()`, the `selectedArticles` reactive state is NOT refreshed. The rows still have `contentDownload: false` even though the HTML was downloaded. This means subsequent export calls will retry the download unnecessarily, and the `contentDownload` column in the grid shows incorrect state.

**Fix:** After `download('html', ...)` completes, refresh each row's `contentDownload` flag and `_status` by reading from the HTML cache.

### 3. Word Export Must Handle MISSING htmlDocx Globally

`exportWordFiles()` calls `window.htmlDocx.asBlob(content)` which will crash if `html-docx-js` library is not loaded. Need a graceful error message.

**Fix:** Wrap the `htmlDocx` call in try/catch and report a clear error if the library is unavailable.

### 4. Single-Article Export Must Update Row State After Hydration

When `hydrateSingleArticleContent()` succeeds, it updates the row and writes to HTML cache. But the `selectedArticles` ref in `ensureSelectedContentDownloaded()` is NOT refreshed, so the grid may not reflect the updated state.

**Fix:** After `downloadSingleArticleRows()` completes, call `refreshGrid()` to update the UI.

## Acceptance Criteria

- [ ] Selecting a single article with cached HTML content and exporting to Obsidian Wiki writes non-empty source/reference files
- [ ] PDF export with zero valid articles throws an error with skip reasons instead of silently succeeding
- [ ] After successful download, the `contentDownload` column shows true and grid reflects updated state
- [ ] Word export handles missing `htmlDocx` library gracefully
- [ ] `yarn build` passes

