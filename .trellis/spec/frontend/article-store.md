# Article Store & Single-Article Export

> IndexedDB article management, fakeid resolution, and single-article export pipeline.

---

## Overview

Articles are stored in Dexie (IndexedDB) with a composite key `${fakeid}:${aid}`. Single-article imports use a placeholder fakeid (`SINGLE_ARTICLE_FAKEID`) that must be resolved before export can succeed.

---

## Key Files

| File | Responsibility |
|------|----------------|
| `store/v2/article.ts` | Article CRUD, fakeid resolution, status helpers |
| `store/v2/html.ts` | HTML cache (keyed by URL) |
| `pages/dashboard/single.vue` | Single-article row hydration, export gating |
| `utils/download/Exporter.ts` | Export pipeline (obsidian/markdown/word/pdf/html/txt) |
| `utils/download/Downloader.ts` | HTML download with fallback proxy pool |

---

## Contract: Article Store

### Composite Key Format

```
key = `${fakeid}:${aid}`
// e.g. "123456:4_7"  or  "SINGLE_ARTICLE_FAKEID:1234567890_1"
```

### getArticleByLink(url: string)

**Signature:**
```typescript
async function getArticleByLink(url: string): Promise<AppMsgExWithFakeID>
```

**Contract:**
1. Queries `db.article.where('link').equals(url).toArray()`
2. **Filters out** records with `fakeid === SINGLE_ARTICLE_FAKEID` first
3. Returns first non-placeholder article, or falls back to `articles[0]`
4. **Throws** `Error(Article(${url}) does not exist)` if no match

> **Gotcha:** If the only record for a URL has `SINGLE_ARTICLE_FAKEID`, this function returns it as fallback. After fakeid resolution, the record is replaced with a new key, so `getArticleByLink` works correctly on subsequent calls.

### updateArticleFakeid(url: string, fakeid: string)

**WRONG — do NOT use `.modify()`:**
```typescript
// ❌ .modify() does NOT update composite keys
await db.article.where('link').equals(url).modify(article => {
  article.fakeid = fakeid;
});
// Record still keyed by "SINGLE_ARTICLE_FAKEID:oldAid"
```

**CORRECT — delete + put:**
```typescript
// ✅ delete old key, put with new key
const articles = await db.article
  .where('link').equals(url)
  .and(a => a.fakeid === SINGLE_ARTICLE_FAKEID)
  .toArray();
for (const article of articles) {
  await db.article.delete(`${SINGLE_ARTICLE_FAKEID}:${article.aid}`);
  await db.article.put({ ...article, fakeid, _single: true }, `${fakeid}:${article.aid}`);
}
```

---

## Contract: Single-Article Hydration Flow

```
User adds URL → createRow() with SINGLE_ARTICLE_FAKEID
  → upsertArticleStub() stores as "SINGLE_ARTICLE_FAKEID:aid"
  → downloadSingleArticleRows() calls hydrateSingleArticleContent()
    → downloadArticleHTMLWithProxyPool() fetches HTML
    → validateHTMLContent() checks status
    → parseCgiDataNew() extracts real bizuin/mid/idx
    → deleteArticleStub() removes placeholder record
    → updateRowFromCgiData() populates real metadata
    → upsertArticleStub() stores with real key "${bizuin}:${aid}"
    → updateHtmlCache() stores HTML keyed by URL
    → updateArticleFakeid() updates DB record
  → contentDownload = true
```

### Critical ordering

1. **HTML cache must be written BEFORE export** — `Exporter.exportObsidianWikiFiles()` calls `getHtmlCache(url)` first. If HTML isn't cached, export silently skips the article.
2. **Article record must be updated BEFORE export** — `Exporter.exportObsidianWikiFiles()` calls `getArticleByLink(url)` which filters out `SINGLE_ARTICLE_FAKEID` records. If the record hasn't been replaced, export skips.
3. **Both must succeed before `ensureSelectedContentDownloaded()` returns `true`** — otherwise `exportContentFile()` is never called.

---

## Contract: Export Pipeline

### Exporter.startExport(type)

For content formats (obsidian/markdown/word/pdf/html/txt):
1. Calls `acquireExportDirectoryHandle()` — opens FS picker dialog
2. Dispatches to type-specific method

### exportObsidianWikiFiles() — Skip Matrix

| Condition | Behavior |
|-----------|----------|
| `getHtmlCache(url)` returns null | `console.warn` + skip (no file written) |
| `getArticleByLink(url)` throws | Caught by `processFileExportQueue` error handler, skip |
| `parseCgiDataNew(html)` returns null | `console.warn` + skip |
| All articles skipped | `throw Error("Obsidian Wiki 导出失败：没有可导出的文章")` |

### Obsidian / LLM Wiki Artifact Contract

The `obsidian` export is the LLM Wiki ingestion format. It must preserve raw
source material and create learning-oriented reference pages without calling an
LLM inside the app.

Required files per exported article:

| Path | Purpose |
|------|---------|
| `sources/wechat/<account>/<slug>/article.md` | Raw source Markdown with `content_role: raw_source` |
| `sources/wechat/<account>/<slug>/article.html` | Original cached HTML |
| `sources/wechat/<account>/<slug>/metadata.json` | Article, metadata, and serializable `cgiDataNew` |
| `sources/wechat/<account>/<slug>/comments.json` | Cached comments, or an empty array |
| `references/wechat/<account>/<slug>.md` | LLM Wiki learning note |
| `entities/<account>.md` | Account learning hub |
| `index.md` | Root LLM Wiki index |
| `manifest.json` | Machine-readable ingest manifest |
| `log.md` | Export log |

Reference pages must include these Markdown sections so downstream LLM Wiki
tools can fill them deterministically:

```
## 摘要
## 核心观点
## 概念解释
## 行动建议
## 复习问题
## 相关主题
## 正文
## Open Questions
## Sources
```

Reference frontmatter must include learning state fields:

```yaml
content_role: llm_reference
summary_status: pending
learning_status: unread
needs_llm_summary: true
lifecycle: draft
tier: learning-note
base_confidence: 0.55
```

Source pages should not pretend that summaries exist. Use:

```yaml
content_role: raw_source
summary_status: not_applicable
learning_status: source_only
lifecycle: raw
tier: source
base_confidence: 1
```

Account hubs and the root index should include frontmatter and learning-oriented
sections instead of being plain lists. They are navigation pages for LLM Wiki,
not source records.

### exportWordFiles() — Same pattern

| Condition | Behavior |
|-----------|----------|
| `getHtmlCache(url)` returns null | `console.warn` + skip |
| `getRenderedHTML(url)` returns empty | skip (no file written) |
| Zero articles written | No explicit error — only `console.warn` messages |

> **Fix applied:** Word export now tracks written/skipped counts and throws when zero articles written, matching Obsidian behavior.

---

## Common Mistakes

### Mistake 1: Using `.modify()` to update fakeid

```typescript
// WRONG — Dexie .modify() cannot change composite key parts
await db.article.where('link').equals(url).modify(article => {
  article.fakeid = newFakeid;
});
// Result: record still indexed under old key. getArticleByLink() won't find it.
```

### Mistake 2: Hydrating HTML cache before updating article record

```typescript
// WRONG ORDER — article record still has SINGLE_ARTICLE_FAKEID
await updateHtmlCache({ fakeid: 'SINGLE_ARTICLE_FAKEID', url, title, file, commentID });
// Later: getArticleByLink(url) returns the placeholder, which is filtered out
```

### Mistake 3: Relying on localStorage for single-article credentials

```typescript
// WRONG — reads legacy localStorage('credentials') which is not part of the settings UI contract
const credentials = JSON.parse(window.localStorage.getItem('credentials')!);
```

**CORRECT** — use the `auto-detect-credentials:credentials` localStorage key (from `useLocalStorage`) and `preferences.privateProxyList` from the settings UI:

```typescript
// ✅ In Downloader.downloadHTMLWithFallback():
const credentials = useLocalStorage<ParsedCredential[]>('auto-detect-credentials:credentials', []);
const targetCredential = credentials.value.find(item => item.biz === fakeid && item.valid);
if (targetCredential) {
  headers.cookie = `pass_ticket=${targetCredential.pass_ticket};wap_sid2=${targetCredential.wap_sid2}`;
}
const privateProxyList = preferences.value.privateProxyList;
```

> **Gotcha:** `utils/proxy-download.ts` and `utils/pool.ts` must NOT read legacy `localStorage('credentials')` or `localStorage('wechat-proxy')`. The `downloadAssetWithProxy()` function accepts headers via `requestHeaders` parameter — the caller is responsible for populating `headers.cookie`. The `pool.downloads()` function accepts `proxyUrls` parameter — the caller must pass `preferences.privateProxyList`.

---

### Convention: Timeout Handling with AbortController

Native `setTimeout` + `AbortController.signal` replaces the `timeout()` helper pattern:

```typescript
// ✅ Preferred
const abortController = new AbortController();
const timeoutId = setTimeout(() => abortController.abort(), this.options.timeout);
try {
  const response = await fetch(url, { signal: abortController.signal });
  clearTimeout(timeoutId);
  // ...
} catch (error) {
  clearTimeout(timeoutId);
  if ((error as Error).name === 'AbortError') {
    throw new Error('operation timeout');
  }
  throw error;
}
```

> **Why:** `Promise.race([fetch(...), timeout(ms)])` loses the actual error — you can't distinguish a timeout from a network error. Using `AbortController` preserves the real error and handles timeouts cleanly.

---

### Convention: ProxyManager Concurrency Control

`ProxyManager` tracks busy proxies via a `busyProxies: Set<string>` to prevent proxy reuse during concurrent downloads:

```typescript
// In getBestProxy():
this.busyProxies.add(bestProxy);
// In recordSuccess() / recordFailure():
this.busyProxies.delete(proxy);
```

> **Why:** Without this, the same proxy can be selected for multiple concurrent requests, causing race conditions and increasing the chance of triggering WeChat's rate limiting.

## Design Decisions

### Why SINGLE_ARTICLE_FAKEID placeholder?

Single-article URLs (especially `mp.weixin.qq.com/s/xxx` short links) don't contain `__biz` (fakeid). The system creates a temporary placeholder record so the URL can be tracked in the grid. Real identity is resolved by fetching the HTML and parsing `cgiDataNew.bizuin`.

### Why filter SINGLE_ARTICLE_FAKEID in getArticleByLink()?

After fakeid resolution, the placeholder record is deleted and replaced. If `getArticleByLink` returned the placeholder, downstream export would use the wrong `fakeid` for resource downloads and file paths. Filtering ensures only resolved records are used.

---

## Validation Matrix

| Scenario | Expected |
|----------|----------|
| URL with `__biz` param | `parseUrlParams` extracts real fakeid directly, no hydration needed |
| Short URL `mp.weixin.qq.com/s/xxx` | Hydration resolves fakeid from HTML, replaces DB record |
| Deleted article | `hydrateSingleArticleContent` returns `false`, row status = "已删除" |
| Failed hydration + fakeid download | Falls back to `download('html', ...)` via Downloader class |
| All articles missing HTML cache | Export throws with skip reasons |
