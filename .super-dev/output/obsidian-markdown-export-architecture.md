# Obsidian 兼容 Markdown 导出 — 架构设计文档

> 版本: v1.0 | 日期: 2026-06-21 | 状态: Draft

---

## 1. System Context

```
┌─────────────────────────────────────────────────────────────────┐
│                        用户界面 (Vue 3 SPA)                       │
│  pages/dashboard.vue ──► composables/useExporter.ts ──► UI 状态    │
├─────────────────────────────────────────────────────────────────┤
│                     Exporter (utils/download/Exporter.ts)         │
│                                                                 │
│  startExport('markdown')                                        │
│  ├─ extractResources()          ← 复用 HTML 导出管线              │
│  ├─ processExportQueue()        ← 复用 HTML 导出管线              │
│  ├─ exportMarkdownFiles()       ← 本次改造核心                    │
│  └─ exportHtmlFiles()           ← 现有管线                        │
├─────────────────────────────────────────────────────────────────┤
│                  IndexedDB (Dexie — store/v2/)                   │
│  ┌──────────┬──────────┬───────────┬────────────┬────────────┐  │
│  │ article  │  html    │ resource  │ resource-  │  metadata  │  │
│  │          │          │           │ map        │            │  │
│  └──────────┴──────────┴───────────┴────────────┴────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│               共享工具 (shared/utils/)                           │
│  html.ts:   parseCgiDataNew, validateHTMLContent, normalizeHtml   │
│  renderer.ts: renderHTMLFromCgiDataNew, renderTextFromCgiDataNew  │
├─────────────────────────────────────────────────────────────────┤
│                  文件系统 API (Browser File System Access)         │
│              showDirectoryPicker → FileSystemDirectoryHandle       │
└─────────────────────────────────────────────────────────────────┘
```

**导出系统在整体架构中的位置：**

- Exporter 继承自 BaseDownloader，复用其事件系统、代理管理、并发控制能力
- 当前 Markdown 导出（第 407-425 行）仅做 HTML→Markdown 的简单转换，完全跳过资源管线
- 改进后需与 HTML/PDF 导出对齐：走 extractResources → processExportQueue → exportMarkdownFiles 三步管线

---

## 2. Current State Analysis

### 2.1 现有代码路径

```
startExport('markdown')
  └─ exportMarkdownFiles()
       └─ processFileExportQueue(urls, task)
            └─ task(url):
                 1. exportDirName(url) → dirname
                 2. getRenderedHTML(url) → HTML 字符串
                      ├─ getHtmlCache(url) → cached.file (Blob)
                      ├─ parseCgiDataNew(html) → cgiDataNew 对象
                      └─ renderHTMLFromCgiDataNew(cgiData) → HTML
                 3. new TurndownService().turndown(html) → Markdown
                 4. writeFile(dirname + '.md', blob)
```

### 2.2 问题分析

| 问题 | 影响 | 严重程度 |
|------|------|----------|
| 未调用 extractResources() | 图片、CSS 等资源未被下载到 IndexedDB，Markdown 中图片链接仍为远程 URL | 高 |
| 未调用 processExportQueue() | 资源未本地化 | 高 |
| 无 Front Matter | 缺少 Obsidian 关键字段（source URL、author、tags、album、cover image、IP 属地等） | 高 |
| TurndownService 无定制配置 | 使用默认配置，图片链接为原始远程 URL，无本地化映射 | 中 |
| 未复用 renderTextFromCgiDataNew | 改用 getRenderedHTML + Turndown，但 cgiData 中已有结构化文本可用 | 低 |
| 无错误隔离 | 单篇文章导出失败会导致整批中断 | 中 |

### 2.3 与 HTML 导出对比

HTML 导出走三步管线（extractResources → processExportQueue → exportHtmlFiles），每一步都有 IndexedDB 缓存。Markdown 导出直接跳过前两步，导致：
- 图片保持远程 URL（离线不可用）
- 无本地资源映射
- 无 Front Matter 元数据

---

## 3. Target Architecture

### 3.1 改进后的数据流

```
startExport('markdown')
  │
  ├─ [Phase 1: 资源提取] extractResources()
  │    └─ 遍历 urls，从 HTML 缓存中提取 img/src、link[href]、background-image URL
  │    └─ 写入 resource-map 表
  │
  ├─ [Phase 2: 资源下载] processExportQueue()
  │    └─ 并发下载所有资源，写入 resource 表（Blob 缓存）
  │
  ├─ [Phase 3: Markdown 导出] exportMarkdownFiles(options)
  │    └─ processFileExportQueue(urls, task, options)
  │         └─ task(url):
  │              1. 从 IndexedDB 获取文章 HTML 缓存
  │              2. parseCgiDataNew(html) → cgiDataNew
  │              3. getResourceMapCache(url) → 资源 URL 列表
  │              4. 对每个资源：getResourceCache(url) → Blob
  │              5. markdownImages.ts: 资源本地化（Blob → data URL 或本地路径）
  │              6. renderer.ts: renderHTMLFromCgiDataNew(cgiData) → 干净 HTML
  │              7. TurndownService (定制配置) → Markdown 正文
  │              8. markdown-frontmatter.ts: 生成 YAML front matter
  │              9. frontmatter + "---" + markdown → 最终文件
  │             10. writeFile(dirname + '.md', blob)
  │
  └─ [Phase 4: 可选] 附加文件
       └─ 若 options.embedImages = true: 图片内嵌为 data URI
       └─ 若 options.saveCoverImage: 封面图单独保存
```

### 3.2 组件交互图

```
                    ┌──────────────────────────────────┐
                    │         Exporter.ts               │
                    │  exportMarkdownFiles()            │
                    │    │                            │
                    │    ▼                            │
                    │  processFileExportQueue()        │
                    │    │                            │
                    │    ▼                            │
                    │  ┌─────────┐ ┌──────────────┐   │
                    │  │  render  │ │  markdown-   │   │
                    │  │ HTML    │ │  frontmatter  │   │
                    │  │ 管线    │ │  .ts          │   │
                    │  └────┬────┘ └──────┬───────┘   │
                    │       │              │           │
                    │       ▼              ▼           │
                    │  ┌──────────────────────────┐   │
                    │  │    markdown-images.ts     │   │
                    │  │  (资源本地化映射)          │   │
                    │  └────────────┬─────────────┘   │
                    │               │                  │
                    │               ▼                  │
                    │  ┌──────────────────────────┐   │
                    │  │  TurndownService (定制)   │   │
                    │  └────────────┬─────────────┘   │
                    │               │                  │
                    │               ▼                  │
                    │  ┌──────────────────────────┐   │
                    │  │    writeFile()            │   │
                    │  │  (IndexedDB → FS Access)  │   │
                    │  └──────────────────────────┘   │
                    └──────────────────────────────────┘
```

---

## 4. Component Design

### 4.1 Exporter.ts — exportMarkdownFiles() 重写

**修改位置:** `utils/download/Exporter.ts` 第 407-425 行

**变更要点：**

1. 在 `startExport()` 中，为 `'markdown'` 类型增加资源管线步骤（与 HTML/PDF 对齐）
2. 重写 `exportMarkdownFiles()` 方法

```typescript
// startExport() 中新增分支
} else if (this.exportType === 'markdown') {
  // 1. 提取资源链接（复用 HTML 导出管线）
  await this.extractResources();
  this.emit('export:download', this.resources.size);

  // 2. 下载资源（复用 HTML 导出管线）
  await this.processExportQueue();

  // 3. 生成 Markdown 文件
  await this.exportMarkdownFiles(markdownOptions);
}
```

**exportMarkdownFiles() 签名变更：**

```typescript
private async exportMarkdownFiles(
  options: Required<MarkdownExportOptions> = DEFAULT_MARKDOWN_OPTIONS
): Promise<void>
```

**核心流程：**

```typescript
private async exportMarkdownFiles(options: Required<MarkdownExportOptions>) {
  const total = this.urls.length;
  this.emit('export:write', total);

  // 一次性初始化 TurndownService（复用实例，避免每篇重复创建）
  const turndownService = this.createObsidianTurndownService(options);

  await this.processFileExportQueue(
    this.urls,
    async url => {
      // 1. 获取 HTML 缓存
      const cached = await getHtmlCache(url);
      if (!cached) { /* skip */ return; }

      // 2. 解析 cgiDataNew
      const html = await cached.file.text();
      const cgiData = await parseCgiDataNew(html);
      if (!cgiData) { /* skip */ return; }

      // 3. 获取资源映射
      const resourceMap = await getResourceMapCache(url);

      // 4. 构建资源 URL → 本地路径映射
      const urlMap = await this.buildMarkdownUrlMap(cached.fakeid, resourceMap, options);

      // 5. 生成本地化 HTML
      const cleanHtml = await this.renderCleanHtml(cgiData);
      const localizedHtml = this.localizeHtmlUrls(cleanHtml, urlMap);

      // 6. Turndown 转换
      let markdown = turndownService.turndown(localizedHtml);

      // 7. 生成 Front Matter
      const frontmatter = generateMarkdownFrontmatter(cgiData, cached, url);

      // 8. 组装最终文件
      const finalContent = `---\n${frontmatter}\n---\n\n${markdown}`;
      const blob = new Blob([finalContent], { type: 'text/markdown;charset=utf-8' });

      // 9. 写入文件
      const dirname = await this.exportDirName(url);
      await this.writeFile(dirname + '.md', blob);
    },
    { concurrency: options.concurrency, progressEvent: 'export:write:progress' }
  );
}
```

**新增辅助方法：**

| 方法名 | 职责 |
|--------|------|
| `createObsidianTurndownService(opts)` | 创建定制配置的 TurndownService 实例 |
| `buildMarkdownUrlMap(fakeid, resourceMap, opts)` | 将下载完成的资源写入本地 assets/ 目录，返回 URL → 相对路径映射 |
| `localizeHtmlUrls(html, urlMap)` | 将 HTML 中远程 URL 替换为本地路径/data URI |
| `renderCleanHtml(cgiData)` | 调用 `renderHTMLFromCgiDataNew` 获取干净的 HTML 片段 |

### 4.2 新增: utils/download/markdown-frontmatter.ts

**职责:** 从 cgiDataNew 和文章缓存中提取字段，生成 YAML Front Matter

```typescript
export interface MarkdownFrontmatterOptions {
  includeSourceUrl: boolean;       // 是否包含原文链接
  includeAuthor: boolean;          // 是否包含作者
  includeAccountName: boolean;     // 是否包含公众号名称
  includePublishDate: boolean;     // 是否包含发布日期
  includeTags: boolean;            // 是否包含标签（合集、原创等）
  includeCoverImage: boolean;      // 是否包含封面图
  includeReadCount: boolean;       // 是否包含阅读量
  includeDigest: boolean;          // 是否包含摘要
  includeIpLocation: boolean;      // 是否包含 IP 属地
  includeOriginalTag: boolean;     // 是否标注原创
  dateformat: string;              // 日期格式，默认 'YYYY-MM-DD'
}

export function generateMarkdownFrontmatter(
  cgiData: any,
  cachedHtml: HtmlAsset,
  sourceUrl: string,
  metadata?: ArticleMetadata,
  accountName?: string | null,
  options?: Partial<MarkdownFrontmatterOptions>
): string
```

**Obsidian 字段映射表：**

| Obsidian 字段 | 来源 | cgiDataNew 路径 |
|---------------|------|-----------------|
| `title` | 文章标题 | `cgiData.title` |
| `source` | 原文链接 | `cgiData.link` |
| `author` | 作者 | `cgiData.author` |
| `account` | 公众号名称 | `cgiData.nick_name` |
| `publish_date` | 发布时间 | `cgiData.create_time` |
| `update_date` | 更新时间 | `cgiData.update_time` |
| `tags` | 合集 + 原创 | `cgiData.album_list[].title`, `copyright_type` |
| `cover` | 封面图本地路径 | 从 urlMap 查找 |
| `read_count` | 阅读量 | 从 metadata 表读取 |
| `like_count` | 点赞量 | 从 metadata 表读取 |
| `comment_count` | 留言量 | 从 metadata 表读取 |
| `share_count` | 分享量 | 从 metadata 表读取 |
| `digest` | 摘要 | `cgiData.digest` |
| `ip_location` | IP 属地 | `cgiData.ip_wording.province_name` |
| `is_original` | 是否原创 | `cgiData.copyright_type === 1` |
| `item_show_type` | 文章类型 | `cgiData.item_show_type` |

**YAML 输出示例：**

```yaml
---
title: "2026年的前端架构趋势"
source: "https://mp.weixin.qq.com/s/xxxxx"
author: "张三"
account: "技术前沿"
publish_date: "2026-06-15"
update_date: "2026-06-15T10:30:00Z"
tags:
  - "前端架构"
  - "#2026合集"
cover: "./assets/cover_abc123.jpg"
read_count: 10000
like_count: 500
comment_count: 50
share_count: 200
digest: "本文探讨了2026年前端架构的主要趋势..."
ip_location: "北京"
is_original: true
item_show_type: 0
---
```

### 4.3 新增: utils/download/markdown-images.ts

**职责:** 资源本地化辅助 — 将 IndexedDB 中的资源 Blob 转换为 Markdown 可用的本地引用

```typescript
export interface ImageLocalizeOptions {
  mode: 'data-uri' | 'local-files';  // 内嵌 vs 本地文件
  assetsSubdir: string;               // 资源子目录，默认 'assets'
  maxWidth?: number;                  // data URI 模式下的最大图片尺寸（字节），默认 1MB
}

export const DEFAULT_IMAGE_OPTIONS: Required<ImageLocalizeOptions> = {
  mode: 'local-files',
  assetsSubdir: 'assets',
  maxWidth: 1_048_576, // 1 MB
};

/**
 * 将资源列表下载到本地 assets/ 目录，返回 URL → 相对路径映射
 */
export async function localizeResources(
  fakeid: string,
  resourceUrls: string[],
  exporter: Exporter,
  options: ImageLocalizeOptions = {}
): Promise<Map<string, string>>

/**
 * 将 HTML 字符串中的远程 URL 替换为本地路径
 */
export function replaceUrlsInHtml(
  html: string,
  urlMap: Map<string, string>,
  selector: 'img[src]' | 'img[data-src]' | 'all' = 'all'
): string
```

**本地化策略：**

- `local-files` 模式（默认，Obsidian 推荐）：资源写入 `{dirname}/assets/` 子目录，Markdown 中使用相对路径引用
- `data-uri` 模式：小图片内嵌为 `data:image/...` URI，大图片回退到 local-files

**URL 映射构建逻辑：**

```typescript
async function buildUrlMap(
  fakeid: string,
  resourceMap: ResourceMapAsset | null,
  options: Required<ImageLocalizeOptions>
): Promise<Map<string, string>> {
  const urlMap = new Map<string, string>();
  if (!resourceMap) return urlMap;

  for (const resourceUrl of resourceMap.resources) {
    const cached = await getResourceCache(resourceUrl);
    if (!cached) continue;

    const uuid = generateUuid();
    const ext = mime.getExtension(cached.file.type) || 'bin';
    const localPath = `./${options.assetsSubdir}/${uuid}.${ext}`;

    if (options.mode === 'data-uri' && cached.file.size <= options.maxWidth) {
      const dataUrl = await blobToDataUrl(cached.file);
      urlMap.set(resourceUrl, dataUrl);
    } else {
      await exporter.writeFile(`${dirname}/${localPath}`, cached.file);
      urlMap.set(resourceUrl, localPath);
    }
  }

  return urlMap;
}
```

### 4.4 修改: utils/download/types.d.ts

**新增类型定义：**

```typescript
// utils/download/types.d.ts 追加

/**
 * Markdown 导出选项
 */
export interface MarkdownExportOptions {
  /** 并发数，默认 3 */
  concurrency?: number;

  /** 图片本地化模式: 'local-files'(相对路径) | 'data-uri'(内嵌) */
  imageMode?: 'local-files' | 'data-uri';

  /** 是否包含 Front Matter */
  includeFrontmatter?: boolean;

  /** Front Matter 配置 */
  frontmatter?: Partial<MarkdownFrontmatterOptions>;

  /** 资源子目录名，默认 'assets' */
  assetsSubdir?: string;

  /** data URI 模式下最大内嵌图片尺寸（字节），默认 1MB */
  maxDataUriSize?: number;
}

/**
 * Front Matter 字段配置
 */
export interface MarkdownFrontmatterOptions {
  includeSourceUrl: boolean;
  includeAuthor: boolean;
  includeAccountName: boolean;
  includePublishDate: boolean;
  includeTags: boolean;
  includeCoverImage: boolean;
  includeReadCount: boolean;
  includeDigest: boolean;
  includeIpLocation: boolean;
  includeOriginalTag: boolean;
  dateformat: string;
}

/**
 * 完整的 Markdown 导出选项（带默认值）
 */
export interface RequiredMarkdownExportOptions extends MarkdownExportOptions {
  concurrency: number;
  imageMode: 'local-files' | 'data-uri';
  includeFrontmatter: boolean;
  frontmatter: Required<MarkdownFrontmatterOptions>;
  assetsSubdir: string;
  maxDataUriSize: number;
}
```

**DEFAULT_MARKDOWN_OPTIONS：**

```typescript
export const DEFAULT_MARKDOWN_OPTIONS: RequiredMarkdownExportOptions = {
  concurrency: 3,
  imageMode: 'local-files',
  includeFrontmatter: true,
  frontmatter: {
    includeSourceUrl: true,
    includeAuthor: true,
    includeAccountName: true,
    includePublishDate: true,
    includeTags: true,
    includeCoverImage: true,
    includeReadCount: false,
    includeDigest: true,
    includeIpLocation: true,
    includeOriginalTag: true,
    dateformat: 'YYYY-MM-DD',
  },
  assetsSubdir: 'assets',
  maxDataUriSize: 1_048_576,
};
```

---

## 5. Data Flow

### 5.1 完整数据流图

```
┌──────────────────────────────────────────────────────────────┐
│                    IndexedDB (Dexie)                          │
│                                                              │
│  html table                                                  │
│  ├─ url: "https://mp.weixin.qq.com/s/xxx"                    │
│  ├─ file: Blob (完整 HTML)                                    │
│  └─ title: "文章标题"                                         │
│                                                              │
│  resource-map table                                          │
│  ├─ url: "https://mp.weixin.qq.com/s/xxx"                    │
│  └─ resources: ["https://cdn.xxx/img1.png", ...]             │
│                                                              │
│  resource table                                              │
│  ├─ url: "https://cdn.xxx/img1.png"                          │
│  └─ file: Blob (图片二进制)                                   │
│                                                              │
│  article table                                               │
│  ├─ link: "https://mp.weixin.qq.com/s/xxx"                   │
│  ├─ title, author_name, cover, digest, ...                   │
│  └─ fakeid                                                   │
│                                                              │
│  metadata table                                              │
│  ├─ url                                                      │
│  └─ readNum, likeNum, commentNum, ...                        │
└──────────────────────────┬───────────────────────────────────┘
                           │
                           ▼
              ┌────────────────────────┐
              │  extractResources()     │  ← 从 html.file 中提取 img/src, link/href
              │  (复用 HTML 管线)        │    background-image URL
              └───────────┬────────────┘
                          │
                          ▼  resource URLs
              ┌────────────────────────┐
              │  processExportQueue()   │  ← 并发下载资源
              │  (复用 HTML 管线)        │    写入 resource table
              └───────────┬────────────┘
                          │
                          ▼  Blob 缓存就绪
              ┌────────────────────────┐
              │  exportMarkdownFiles()  │
              │                        │
              │  1. getHtmlCache(url)   │
              │  2. parseCgiDataNew()   │  ← 解析结构化数据
              │  3. getResourceMap()    │
              │  4. buildUrlMap()       │  ← 资源 → 本地路径
              │  5. renderHTML()        │  ← 复用 renderer.ts
              │  6. localizeUrls()      │  ← HTML 中 URL 替换
              │  7. TurndownService     │  ← HTML → Markdown
              │  8. generateFrontmatter │  ← YAML 元数据
              │  9. writeFile()         │
              └───────────┬────────────┘
                          │
                          ▼
              ┌────────────────────────┐
              │  文件系统 (FS Access)    │
              │                        │
              │  文章目录/               │
              │  ├── index.md           │  ← frontmatter + markdown
              │  ├── assets/            │
              │  │   ├── abc123.jpg     │  ← 本地化资源
              │  │   ├── def456.png     │
              │  │   └── ghi789.css     │
              │  └── ...                │
              └────────────────────────┘
```

### 5.2 关键决策点

| 决策点 | 选项 | 选择 | 理由 |
|--------|------|------|------|
| 图片本地化方式 | data URI vs 本地文件 | 本地文件（默认） | Obsidian 原生支持相对路径图片引用；data URI 使文件过大无法 git diff |
| HTML 渲染管线 | 直接用缓存 HTML vs parseCgiDataNew | parseCgiDataNew + renderHTMLFromCgiDataNew | 缓存 HTML 含大量微信 DOM 噪音（广告区、分享栏、脚本）；renderer 管线输出干净内容 |
| TurndownService 配置 | 默认 vs 定制 | 定制（atx heading, fenced code） | 默认配置产生 Setext 标题和不规范的代码块，与 Obsidian 最佳实践不符 |
| 资源映射时机 | 每篇独立 vs 批量构建 | 每篇独立（在 task 内） | 不同文章的资源 URL 可能重复但 fakeid 不同，独立构建更清晰 |

---

## 6. API Surface

### 6.1 useExporter.ts 变更

**当前 `export2markdown()` 函数需要增加资源管线事件监听：**

```typescript
// 变更: 增加 'export:download' 和 'export:write' 事件
manager.on('export:download', (total: number) => {
  phase.value = '资源下载中';
  completed_count.value = 0;
  total_count.value = total;
});
manager.on('export:download:progress', (url: string, success: boolean, status: ExporterStatus) => {
  completed_count.value = status.completed.length;
});
manager.on('export:write', (total: number) => {
  phase.value = 'Markdown 导出中';
  completed_count.value = 0;
  total_count.value = total;
});
manager.on('export:write:progress', (index: number) => {
  completed_count.value = index;
});
```

**新增 `export2markdown()` 重载签名：**

```typescript
// 支持传入自定义选项
async function export2markdown(
  urls: string[],
  options?: Partial<MarkdownExportOptions>
): Promise<void>
```

### 6.2 Exporter.ts 公开接口变更

| 方法 | 变更前 | 变更后 |
|------|--------|--------|
| `exportMarkdownFiles()` | 无参数 | `(options: RequiredMarkdownExportOptions)` |
| `startExport('markdown')` | 无选项传递 | 通过 `preferences.value.exportConfig.markdown` 读取默认配置 |

### 6.3 Preferences 扩展

```typescript
// types/preferences.d.ts 新增
interface ExportConfig {
  // ... 现有字段 ...

  // Markdown 导出配置
  markdownImageMode?: 'local-files' | 'data-uri';
  markdownIncludeFrontmatter?: boolean;
  markdownAssetsSubdir?: string;
}
```

### 6.4 新增模块导出

```typescript
// utils/download/markdown-frontmatter.ts
export function generateMarkdownFrontmatter(
  cgiData: any,
  cachedHtml: HtmlAsset,
  sourceUrl: string,
  metadata?: ArticleMetadata,
  accountName?: string | null,
  options?: Partial<MarkdownFrontmatterOptions>
): string

// utils/download/markdown-images.ts
export function localizeResources(
  fakeid: string,
  resourceUrls: string[],
  exporter: Exporter,
  options: ImageLocalizeOptions
): Promise<Map<string, string>>

export function replaceUrlsInHtml(
  html: string,
  urlMap: Map<string, string>,
  selector?: 'img[src]' | 'img[data-src]' | 'all'
): string
```

---

## 7. Reuse Strategy

### 7.1 明确复用清单

| 现有管线/工具 | 复用方式 | 位置 |
|--------------|----------|------|
| `extractResources()` | 直接复用，不做修改 | `Exporter.ts` 第 102-159 行 |
| `processExportQueue()` | 直接复用，不做修改 | `Exporter.ts` 第 162-188 行 |
| `downloadResourceTask()` | 直接复用 | `Exporter.ts` 第 233-265 行 |
| `processFileExportQueue()` | 直接复用，传入新 task | `Exporter.ts` 第 197-230 行 |
| `writeFile()` | 直接复用 | `Exporter.ts` 第 936-954 行 |
| `exportDirName()` | 直接复用 | `Exporter.ts` 第 957-981 行 |
| `parseCgiDataNew()` | 直接复用，替代直接解析缓存 HTML | `shared/utils/html.ts` |
| `renderHTMLFromCgiDataNew()` | 直接复用，生成干净 HTML | `shared/utils/renderer.ts` |
| `getHtmlCache()` | 直接复用 | `store/v2/html.ts` |
| `getResourceCache()` | 直接复用 | `store/v2/resource.ts` |
| `getResourceMapCache()` | 直接复用 | `store/v2/resource-map.ts` |
| `getMetadataCache()` | 直接复用 | `store/v2/metadata.ts` |
| `getArticleByLink()` | 直接复用 | `store/v2/article.ts` |
| `getAccountNameByFakeid()` | 直接复用 | `store/v2/info.ts` |
| `filterInvalidFilenameChars()` | 直接复用 | `shared/utils/helpers.ts` |
| `BaseDownloader` 事件系统 | 直接复用 | `utils/download/BaseDownloader.ts` |
| `ProxyManager` | 直接复用 | `utils/download/ProxyManager.ts` |
| TurndownService | 复用已安装的包，新增定制配置 | `turndown` npm 包 |

### 7.2 不复用的部分

| 现有代码 | 原因 |
|----------|------|
| `normalizeHtml()` | 该方法针对 HTML 导出做了大量 DOM 操作（删除广告、渲染发布时间/IP属地等），Markdown 不需要这些。使用 `renderHTMLFromCgiDataNew` 替代 |
| 现有 `exportMarkdownFiles()` | 第 407-425 行的实现将被完全重写 |

### 7.3 新增代码

| 文件 | 行数估计 | 职责 |
|------|----------|------|
| `utils/download/markdown-frontmatter.ts` | ~120 行 | Front Matter YAML 生成 |
| `utils/download/markdown-images.ts` | ~100 行 | 资源本地化辅助 |
| `utils/download/types.d.ts` | ~40 行（追加） | Markdown 导出类型定义 |
| `Exporter.ts` 修改 | ~60 行变更 | exportMarkdownFiles 重写 + startExport 分支 |
| `useExporter.ts` 修改 | ~20 行变更 | 增加资源管线事件监听 |
| `preferences.d.ts` 修改 | ~10 行变更 | 新增 markdown 配置字段 |

---

## 8. File Naming & Directory Strategy

### 8.1 目录结构

```
导出根目录/
├── 文章标题1/
│   ├── index.md              ← Markdown 文件（frontmatter + 正文）
│   └── assets/
│       ├── abc123.jpg        ← 封面图
│       ├── def456.png        ← 正文图片
│       └── ghi789.css        ← 内联样式（如有）
│
├── 文章标题2/
│   ├── index.md
│   └── assets/
│       └── ...
│
└── ...
```

### 8.2 命名规则

| 实体 | 命名规则 | 实现 |
|------|----------|------|
| 文章目录 | `${title}`（可配置，沿用现有 dirname 模板） | `exportDirName()` 复用 |
| Markdown 文件 | `{dirname}.md` | 直接拼接 |
| 资源子目录 | `assets/`（可配置） | `options.assetsSubdir` |
| 资源文件名 | `{timestamp}-{random}.{ext}` | `new Date().getTime() + Math.random().toString()`（与 HTML 导出一致） |
| 封面图 | `cover.{ext}` | 特殊命名，便于 Front Matter 引用 |

### 8.3 Obsidian 路径约定

- 相对路径引用使用 `./assets/filename.ext` 格式
- Front Matter 中 `cover` 字段值为 `./assets/cover.jpg`
- 原文链接 `source` 字段值为完整 URL
- 所有本地路径使用 POSIX 风格（`/` 分隔符），兼容 Obsidian

---

## 9. Error Handling

### 9.1 失败场景矩阵

| 场景 | 处理策略 | 事件通知 |
|------|----------|----------|
| HTML 缓存不存在 | `console.warn` + `continue`（跳过该文） | 无（不纳入 failed 集合） |
| cgiDataNew 解析失败 | `console.warn` + 回退到缓存 HTML 直接转 Markdown | 同上 |
| 资源下载全部失败 | 图片在 Markdown 中保留远程 URL（降级） | `export:download:progress(success: false)` |
| 单张图片本地化失败 | 跳过该图片，保留远程 URL | 同上 |
| Front Matter 字段缺失 | 省略该字段（YAML 允许部分字段） | 无 |
| 文件名非法字符 | `filterInvalidFilenameChars()` 自动过滤 | 无 |
| 目录名超长 | `maxlength` 截断（沿用现有逻辑） | 无 |
| 文件系统写入失败 | `catch` 捕获 + `console.error` + `continue` | `export:write:progress` 仍触发 |
| Turndown 转换异常 | `try/catch` + 回退到纯文本 | `export:write:progress` 仍触发 |

### 9.2 容错设计原则

1. **单篇失败不影响批次** — `processFileExportQueue` 的 task 函数内部 `try/catch`，失败后 `completedCount++` 并继续
2. **资源降级** — 图片下载失败时，Markdown 中的 `<img src>` 保留原始远程 URL，保证内容可读性
3. **Front Matter 最小化** — 必填字段仅 `title` 和 `source`，其余全部可选
4. **日志可追溯** — 每个跳过/失败场景均有 `console.warn` 或 `console.error` 输出

### 9.3 回退链

```
parseCgiDataNew(html) 失败
  └─→ 回退: 直接使用 cachedHtml.file.text() → TurndownService.turndown()
       └─→ 无 Front Matter（或从 article table 读取元数据）
            └─→ 最坏情况: 纯 Markdown 正文，无元数据
```

---

## 9. Performance Considerations

### 9.1 并发控制

| 阶段 | 并发数 | 说明 |
|------|--------|------|
| 资源下载 | `this.options.concurrency`（默认 5，按代理数动态计算） | 复用 BaseDownloader 的并发配置 |
| Markdown 文件写入 | 3（可配置） | 低于资源下载并发，因为每篇需多次 IndexedDB 读取 |

### 9.2 内存管理

| 风险 | 缓解措施 |
|------|----------|
| 大量 Blob 同时驻留内存 | `processExportQueue` 使用 `Promise.race` 模型，同一时刻仅并发 N 个下载 |
| TurndownService 实例重复创建 | 在 `exportMarkdownFiles` 外层创建一次，传入所有 task |
| 大图片 data URI | `maxDataUriSize` 限制，超过阈值的回退到本地文件 |
| HTML 字符串累积 | 每篇处理完毕后释放引用（GC 可回收） |

### 9.3 IndexedDB 读取优化

- `parseCgiDataNew` 在客户端使用 iframe sandbox 执行（`shared/utils/html.ts` 第 154-178 行），避免 eval
- `getResourceMapCache` 和 `getResourceCache` 的 IndexedDB 查询为异步，使用 `Promise.all` 批量读取同篇文章的所有资源
- 对于 100+ 篇文章的大批量导出，建议用户将 `concurrency` 降至 2-3

### 9.4 性能预估

| 文章数 | 资源数/篇(平均) | 总资源数 | 预计耗时 |
|--------|----------------|----------|----------|
| 10 | 20 | 200 | ~30s |
| 50 | 20 | 1,000 | ~2-3min |
| 100 | 20 | 2,000 | ~5-8min |

*假设：平均每资源 50KB，并发 5，代理延迟 200ms*

---

## 10. 非功能性约束验证

| 约束 | 验证 |
|------|------|
| 纯客户端运行 | 所有新增代码在 `utils/download/` 下，不涉及 server/ |
| 不引入新 npm 依赖 | TurndownService 已安装；YAML 生成使用手动拼接字符串 |
| TypeScript 强类型 | 新增接口定义在 `types.d.ts`，所有函数有完整类型注解 |
| 复用 shared/utils/ | parseCgiDataNew、renderHTMLFromCgiDataNew、filterInvalidFilenameChars |
| Biome 格式化兼容 | 遵循项目 camelCase 命名、2 空格缩进、ES5 尾逗号 |
| Obsidian 兼容性 | ATX 标题、fenced 代码块、相对路径图片、YAML front matter |
