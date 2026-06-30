# Fix export content prerequisites

## Goal

Restore usable export behavior for content-dependent article formats from the article download page.

Users should be able to select articles and export HTML, TXT, Markdown, Word, PDF, or Obsidian Wiki without manually discovering hidden prerequisites. When selected articles are missing cached article content, the app should either fetch the missing content first or clearly report which fetch failed.

## Requirements

- Content-dependent export formats (`html`, `text`, `markdown`, `word`, `pdf`, `obsidian`) must not dead-end at a generic "尚未抓取内容" prompt when the app can attempt the required article-content fetch.
- Obsidian Wiki export must not silently continue after automatic article-content fetching fails.
- Single-article Obsidian export must handle article links that do not include `__biz` by repairing the placeholder fakeid before attempting article-content fetch.
- Download/export calls from the toolbar must receive real selected URL arrays, not Vue template-unwrapped `undefined` values.
- Existing behavior for Excel and JSON export should remain unchanged because those formats can export metadata without cached article HTML.
- Existing warning behavior is acceptable only after an automatic fetch attempt fails or when no articles are selected.
- Keep cookie/proxy isolation and existing downloader/exporter boundaries intact.

## Acceptance Criteria

- [x] Selecting one or more articles and clicking HTML/TXT/Markdown/Word/PDF attempts to fetch missing article content before export instead of immediately showing "尚未抓取内容".
- [x] If automatic content fetching succeeds, the selected content-dependent export continues with the requested format.
- [x] If automatic content fetching fails, export stops and the user sees a clear failure warning/error rather than a misleading success path.
- [x] Obsidian Wiki follows the same fetch-then-export behavior and does not report only "抓取完成 成功:0, 失败:1" without stopping the export flow.
- [x] Single-article Obsidian export repairs `SINGLE_ARTICLE_FAKEID` rows before content fetch, matching the reason album batch downloads work with known fakeids.
- [x] Article-list export content fetch falls back to the same proxy-pool HTML strategy used by album batch download when the normal downloader path fails.
- [x] Downloader runtime defaults include a real timeout and retry count so article content tasks do not skip the retry loop and fail in 0 seconds.
- [x] WeChat exception pages during article-content fetch are treated as retryable proxy failures before falling back, rather than immediately marking the article failed.
- [x] A browser e2e covers normal downloader failure followed by proxy-pool fallback success and verifies the HTML cache is written.
- [x] Excel and JSON still export selected articles without requiring cached article content.
- [x] `yarn build` passes.

## Notes

- User-reported symptoms:
  - HTML/TXT/Markdown/Word/PDF currently show "尚未抓取内容".
  - Obsidian Wiki triggers automatic "文章内容" fetch, then reports success count 0 and failure count 1 with elapsed time 0s.
  - A later Obsidian Wiki screenshot showed the article-list page still failing after fakeid/menu fixes; album batch download succeeded because it used a different proxy-pool HTML download implementation.
  - Root cause found during e2e work: `DEFAULT_OPTIONS` was missing `TIMEOUT` and `MAX_RETRIES`, so `downloadHTMLTask()` could skip its retry loop and fail immediately.
  - Additional root cause: `downloadHTMLTask()` returned failed immediately for WeChat exception pages with a message, preventing retry/fallback from trying a different proxy.
