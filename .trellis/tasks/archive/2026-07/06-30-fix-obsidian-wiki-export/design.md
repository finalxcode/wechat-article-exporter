# Design

## Boundaries

- `pages/dashboard/article.vue` and `pages/dashboard/single.vue` own the pre-export gate that downloads missing HTML before content exports.
- `pages/dashboard/single.vue` owns URL-only single-article hydration because pasted article links may not contain stable `__biz/mid/idx` params.
- `composables/useDownloader.ts` owns UI progress and toast behavior for prerequisite HTML downloads.
- `utils/download/Downloader.ts` owns final download status, including fallback success/failure.
- `utils/download/Exporter.ts` owns Obsidian file generation and whether export success is meaningful.

## Data Flow

Selected rows -> `ensureSelectedContentDownloaded()` -> single-article hydration or `download('html')` fallback -> HTML cache + corrected article record -> `exportFile('obsidian')` -> `Exporter.startExport('obsidian')` -> resource extraction/download -> Obsidian wiki writer.

## Approach

- Keep the existing fallback download path but make it deterministic: fallback errors become failed status, not silent ambiguity.
- Align fallback article HTML download with `BaseDownloader`: explicit proxy list, proxy authorization, and fakeid-matched credential are passed into the fallback instead of reading legacy localStorage keys.
- For single-article rows, fetch HTML with the same proxy-pool helper as album download before calling the generic downloader. Validate the HTML, parse `cgiDataNew`, delete the placeholder key, update the row with real `bizuin/mid/idx/title/author/cover/date`, cache the HTML, and upsert the corrected article record.
- Route add-URL auto download, manual `抓取 -> 文章内容`, and pre-export content hydration through the same single-article function so they cannot diverge.
- For Obsidian export, collect skipped article reasons and written entries inside `exportObsidianWikiFiles()`.
- Throw an export error when there are selected URLs but no Obsidian article entries were written.
- Let existing composables catch the thrown error and reset loading state; improve the alert/toast message if needed.

## Compatibility

- No public API changes.
- No IndexedDB schema changes.
- Existing successful HTML, Markdown, Word, PDF, Excel, and JSON exports should keep their behavior.
- Legacy localStorage keys `wechat-proxy` and `credentials` are not part of the current settings UI contract.
