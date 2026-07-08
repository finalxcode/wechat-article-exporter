# Quality Guidelines

> Code quality standards for frontend development.

---

## Overview

<!--
Document your project's quality standards here.

Questions to answer:
- What patterns are forbidden?
- What linting rules do you enforce?
- What are your testing requirements?
- What code review standards apply?
-->

(To be filled by the team)

---

## Forbidden Patterns

<!-- Patterns that should never be used and why -->

### Don't Use `.value` for Top-Level Refs in Vue Templates

**Problem**:

```vue
<script setup lang="ts">
const selectedArticleUrls = computed(() => selectedArticles.value.map(article => article.link));
</script>

<template>
  <UDropdown
    :items="[
      [{ label: 'HTML', click: () => exportFile('html', selectedArticleUrls.value) }],
    ]"
  />
</template>
```

Vue templates automatically unwrap top-level refs and computed refs. In the example above, `selectedArticleUrls` is already the array inside the template expression, so `selectedArticleUrls.value` becomes `undefined`.

**Instead**:

```vue
<template>
  <UDropdown
    :items="[
      [{ label: 'HTML', click: () => exportFile('html', selectedArticleUrls) }],
    ]"
  />
</template>
```

Use `.value` in `<script setup>` code, but omit it for top-level refs/computed refs inside template expressions, including inline event handlers and dropdown item callbacks.

### Don't Nest Hidden File Inputs Inside Their Trigger Button

**Problem**:

```vue
<UButton @click="fileRef?.click()">
  批量导入
  <input ref="fileRef" type="file" class="hidden" @change="handleFileChange" />
</UButton>
```

Calling `input.click()` dispatches a click event on the file input. If the input is
inside the same button, that click bubbles back to the button and re-runs the
button handler, recursively calling `input.click()`. Browsers then spam warnings
such as `File chooser dialog can only be shown with a user activation`.

**Instead**:

```vue
<UButton @click="fileRef?.click()">
  批量导入
</UButton>
<input ref="fileRef" type="file" class="hidden" @change="handleFileChange" />
```

Keep hidden file inputs as siblings of the triggering button, not descendants.

---

## Required Patterns

<!-- Patterns that must always be used -->

### Downloader Runtime Defaults Must Be Concrete

`BaseDownloader` reads `DEFAULT_OPTIONS.TIMEOUT`, `DEFAULT_OPTIONS.MAX_RETRIES`,
`DEFAULT_OPTIONS.COOLDOWN_PERIOD`, and `DEFAULT_OPTIONS.MAX_FAILURES` at runtime.
All of these keys must exist as concrete numbers in `utils/download/constants.ts`.

If `MAX_RETRIES` is missing, loops such as `attempt < this.options.maxRetries`
never execute and article content downloads fail immediately with `成功:0, 失败:1`
instead of attempting fetch/retry/fallback.

When changing downloader defaults, run a browser-level regression that asserts:

- a normal HTML download request is attempted;
- a retryable WeChat exception page does not immediately mark the article failed;
- fallback can write the article HTML into IndexedDB `html`;
- final `DownloaderStatus` reports `completed: 1`, `failed: 0`, `deleted: 0` for the happy fallback case.

### Article HTML Exceptions Are Retryable Before Fallback

For content export formats, a WeChat exception page from one proxy is not a final
article failure unless all retry/fallback strategies fail. In
`Downloader.downloadHTMLTask()`, non-deleted `Exception` HTML should be treated
like a retryable proxy failure first, then the album-style proxy-pool fallback
should get a chance to fetch a page containing `#js_content`.

Do not return early from `downloadHTMLTask()` on a non-deleted exception page
unless the export flow has no remaining retry/fallback option.

---

### Content-Dependent Export Formats Must Fetch Missing Article Content Before Export

When exporting content-dependent formats (html, txt, markdown, obsidian, word, pdf), the export flow must:

1. Check if selected articles have cached HTML content (`contentDownload` flag)
2. If any articles are missing content, automatically attempt to fetch it before export
3. If the fetch succeeds, continue with the requested export format
4. If the fetch fails, stop the export and show a clear error message with success/failure counts
5. For Obsidian Wiki exports, do not silently continue after automatic fetching fails

The `ensureSelectedContentDownloaded()` function in `pages/dashboard/article.vue` implements this pattern. It returns `false` when content fetch fails, preventing the export from proceeding.

Export toolbar buttons should call `exportContentFile(type)` which wraps this logic, passing `0` as `contentNotDownloadedCount` to bypass the old static warning and trigger the dynamic fetch-then-export flow.

Excel and JSON exports remain unchanged — they do not require cached article content.

---

### Obsidian Wiki Export Requires FakeID Repair for Single-Article Mode

When exporting a single article to Obsidian Wiki, the article link may not include `__biz`. Before attempting article-content fetch, the app must repair the placeholder fakeid (matching the reason album batch downloads work with known fakeids).

The `SINGLE_ARTICLE_FAKEID` rows should be repaired before content fetch, similar to how album batch downloads handle known fakeids.

---

### Article List Export Falls Back to Proxy-Pool HTML Strategy

When the normal downloader path fails for article-list content fetch, fall back to the same proxy-pool HTML strategy used by album batch download. The `downloadArticleHTMLWithProxyPool()` function in `utils/download/article-html-fallback.ts` implements this fallback.

This ensures that even when the primary downloader fails due to proxy issues, the article HTML can still be fetched and cached for export.

---

## Testing Requirements

<!-- What level of testing is expected -->

(To be filled by the team)

---

## Code Review Checklist

<!-- What reviewers should check -->

(To be filled by the team)
