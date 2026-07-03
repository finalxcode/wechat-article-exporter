# Research Report: Obsidian-Compatible Markdown Export for WeChat Articles

**Task**: 批量下载哥飞公众号文章，导出为 Obsidian 兼容格式，构建 LLM Wiki 知识库
**Date**: 2026-06-21
**Phase**: Research (Dual Engine)

---

## Engine 1: Local Code Analysis

### Current Markdown Export Pipeline

**File**: `utils/download/Exporter.ts`, lines 407-425

```typescript
private async exportMarkdownFiles() {
  const turndownService = new TurndownService();  // default config, no customization
  await this.processFileExportQueue(this.urls, async url => {
    const filename = await this.exportDirName(url);
    const content = await this.getRenderedHTML(url);  // full HTML document
    const markdown = turndownService.turndown(content);  // brute-force conversion
    const blob = new Blob([markdown], { type: 'text/markdown' });
    await this.writeFile(filename + '.md', blob);
  });
}
```

**Input**: `getRenderedHTML(url)` → full HTML document (including `<html>`, `<head>`, `<body>`)
**Process**: TurndownService with **zero customization**
**Output**: Basic Markdown with remote image URLs, no metadata

### Critical Gap vs HTML Export

The HTML export pipeline (`exportHtmlFiles()`) has a complete 3-phase process:
1. `extractResources()` — discovers all images/CSS/background URLs
2. `processExportQueue()` — downloads resources with concurrency control + caching
3. `normalizeHtml()` — rewrites all URLs to local paths, cleans DOM

**Markdown export skips ALL THREE phases.** It is the simplest export format.

### Available Data Sources (Currently Unused by Markdown Export)

| Source | File | Data Available |
|--------|------|----------------|
| Article metadata | `store/v2/article.ts` | title, author, cover, digest, create_time, update_time, copyright_stat, appmsg_album_infos, is_pay_subscribe, fakeid |
| Engagement stats | `store/v2/metadata.ts` | readNum, oldLikeNum, likeNum, shareNum, commentNum |
| Account info | `store/v2/info.ts` | nickname, round_head_img |
| Comments | `store/v2/comment.ts` | elected_comment[], with nick_name, content, create_time, like_num |
| Resource map | `store/v2/resource-map.ts` | list of all resource URLs per article |
| Cached resources | `store/v2/resource.ts` | downloaded image blobs with MIME types |

### cgiDataNew Structure (from `shared/utils/html.ts`)

Extracted from `<script type="text/javascript" h5only>` containing `window.cgiDataNew = {...}`:

- `title`, `link`, `author`, `nick_name`, `create_time`, `ip_wording`
- `item_show_type` (0=图文, 8=图片分享, 10=文本分享)
- `content_noencode` (plain text body)
- `is_pay_subscribe`, `pay_subscribe_info`
- `picture_page_info_list` (for image-share articles)
- `text_page_info` (for text-share articles)

### renderTextFromCgiDataNew (`shared/utils/renderer.ts`, line 372)

Outputs: `title\n\n{plain_text_body}`
- Uses Cheerio to parse `content_noencode`
- Handles different `item_show_type` values
- **Used by TXT/Excel/JSON export, NOT by Markdown export**

---

## Engine 2: Obsidian Best Practices

### Recommended YAML Front Matter

```yaml
---
title: "文章标题"
date: 2025-06-15          # ISO 8601, required for Dataview parsing
updated: 2025-06-20
type: article
source: "https://mp.weixin.qq.com/s/xxxxx"
author: "作者名"
nickname: "公众号名"
fakeid: "xxx"
tags:
  - wechat
  - original              # if copyright_stat == 1
  - ai                    # from appmsg_album_infos or manual
description: "文章摘要..."
cover: "./assets/img_001.png"
stats:
  read: 10000
  like: 500
  share: 200
  comment: 50
---
```

### Recommended File Structure

```
WeChat/
├── 公众号名/
│   ├── 2025-06-15-文章标题.md
│   └── assets/
│       ├── img_001.png
│       └── img_002.jpg
├── WeChat-Index.md        # Dataview auto-generated
└── Tags/
    ├── AI.md
    └── Product.md
```

### Image Localization Strategy

- **Relative paths + per-article `assets/` folder** (recommended)
- Deterministic naming: `{fakeid}_{msgid}_{seq}.{ext}`
- Reuses existing `resource-map` + `resource` stores from HTML export pipeline

### Tag Taxonomy

| Level | Prefix | Example | Purpose |
|-------|--------|---------|---------|
| Source | `wechat` | `wechat` | Content origin |
| Copyright | `original` / `pay-subscribed` | `original` | WeChat-specific |
| Domain | `ai/` `product/` | `ai/machine-learning` | Knowledge domain |
| Album | `album/` | `album/2025-Q2` | From appmsg_album_infos |

---

## Implementation Plan Summary

### What Needs to Change

1. **`Exporter.ts` — `exportMarkdownFiles()`**: Complete rewrite
   - Use `renderTextFromCgiDataNew` for body content (not Turndown)
   - Or: use Turndown but with custom rules for images/blockquotes

2. **YAML front matter injection**: New helper function
   - Aggregate article metadata + stats + account info
   - Format dates as ISO 8601
   - Build tags array from available sources

3. **Image localisation**: Reuse HTML export pipeline
   - Call `extractResources()` + `processExportQueue()` before markdown conversion
   - Replace remote URLs with local paths in the Turndown output
   - Store images in `{dirname}/assets/`

4. **Directory structure**: Enhance `exportDirName()`
   - Default: `${nickname}/${YYYY-MM-DD}-${title}`
   - Support configurable dirname template (like HTML export)

5. **Cross-article linking**: Optional feature
   - Detect `[[Article Title]]` references in article content
   - Generate index file at export root

### What Stays the Same

- `useExporter.ts` — the composable interface works, just needs better data
- `BaseDownloader` — proxy management, retry logic, concurrency control
- `store/v2/` — all data sources remain unchanged
- `shared/utils/html.ts` — `parseCgiDataNew`, `validateHTMLContent` remain unchanged

### Risk Assessment

| Risk | Severity | Mitigation |
|------|----------|------------|
| Turndown loses WeChat-specific formatting | Medium | Custom Turndown rules or switch to cgiData rendering |
| Image download rate-limited by WeChat CDN | Medium | Reuse existing proxy manager + retry logic |
| Large exports exhaust IndexedDB | Low | Streaming approach, chunk processing |
| File naming conflicts (duplicate titles) | Low | Use date prefix + sanitize filenames |
