# Spec: Obsidian 兼容 Markdown 导出增强

**版本**: v1.0
**日期**: 2026-06-21
**状态**: Approved by user

---

## 任务分解

### Task 1: 类型定义扩展

**文件**: `utils/download/types.d.ts`
**预估**: ~40 行新增

在类型文件中追加 Markdown 导出相关的接口定义：
- `MarkdownExportOptions` — 导出选项（并发、图片模式、front matter 开关）
- `MarkdownFrontmatterOptions` — front matter 字段配置
- `ImageLocalizeOptions` — 图片本地化选项
- `RequiredMarkdownExportOptions` — 带默认值的完整选项
- `DEFAULT_MARKDOWN_OPTIONS` — 默认配置常量

### Task 2: Front Matter 生成模块

**文件**: `utils/download/markdown-frontmatter.ts`（新增）
**预估**: ~120 行

核心函数 `generateMarkdownFrontmatter()`：
- 输入：cgiDataNew 对象、HtmlAsset 缓存、source URL、metadata、accountName
- 输出：YAML front matter 字符串（`---\n...\n---` 格式）
- 逻辑：
  - 从 cgiDataNew 提取 title, source, author, account, date
  - 从 HtmlAsset 提取 cover（封面图）
  - 从 metadata store 读取 read/like/share/comment 数
  - 从 appmsg_album_infos 生成合集标签
  - 从 copyright_stat/copyright_type 生成原创标签
  - 从 ip_wording 生成 IP 属地标签
  - 空值字段自动省略
  - 特殊字符 YAML 转义

### Task 3: 图片本地化辅助模块

**文件**: `utils/download/markdown-images.ts`（新增）
**预估**: ~100 行

两个核心函数：
- `localizeResources()` — 将 IndexedDB 中的资源 Blob 写入本地 assets/ 目录，返回 URL → 相对路径映射
- `replaceUrlsInHtml()` — 将 HTML 字符串中的远程 URL 替换为本地路径

策略：
- `local-files` 模式（默认）：资源写入 `{dirname}/assets/`，Markdown 用 `./assets/filename.ext` 引用
- `data-uri` 模式：小图片内嵌为 base64，大图片回退到 local-files
- 文件名：`img_{seq}.{ext}`（seq 从零填充递增）
- 封面图特殊命名：`cover.{ext}`

### Task 4: 重写 Exporter.ts 的 Markdown 导出管线

**文件**: `utils/download/Exporter.ts`
**预估**: ~80 行变更

4.1 修改 `startExport()` 中 `'markdown'` 分支：
```typescript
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

4.2 重写 `exportMarkdownFiles()` 方法（替代第 407-425 行）：
- 创建一次 TurndownService 实例（带定制配置）
- 遍历 urls，每篇：
  1. getHtmlCache(url) → html blob
  2. parseCgiDataNew(html) → cgiDataNew
  3. getResourceMapCache(url) → 资源 URL 列表
  4. localizeResources() → URL 映射表
  5. renderHTMLFromCgiDataNew(cgiData) → 干净 HTML
  6. localizeHtmlUrls(html, urlMap) → 替换 URL
  7. turndownService.turndown(html) → Markdown 正文
  8. generateMarkdownFrontmatter(...) → YAML front matter
  9. 拼接 frontmatter + markdown → 最终文件
  10. writeFile(dirname + '.md', blob)

4.3 新增辅助方法：
- `createObsidianTurndownService()` — 定制 TurndownService 配置
- `localizeHtmlUrls()` — HTML 中 URL 替换

### Task 5: 扩展 useExporter.ts 的事件监听

**文件**: `composables/useExporter.ts`
**预估**: ~25 行变更

`export2markdown()` 函数增加资源管线事件监听：
- `export:download` — 资源下载阶段开始，phase = '资源下载中'
- `export:download:progress` — 资源下载进度
- `export:write` — Markdown 写入阶段开始，phase = 'Markdown 导出中'
- `export:write:progress` — 文件写入进度

### Task 6: 扩展 Preferences 类型

**文件**: `types/preferences.d.ts` + `composables/usePreferences.ts`
**预估**: ~15 行变更

在 `ExportConfig` 接口中新增：
- `markdownImageMode?: 'local-files' | 'data-uri'`
- `markdownIncludeComments?: boolean`
- `markdownAssetsSubdir?: string`

在 `usePreferences.ts` 的 `defaultOptions` 中注入默认值。

---

## 执行顺序

```
Task 1 (types) → Task 2 (frontmatter) → Task 3 (images)
                                              ↓
Task 4 (Exporter.ts 重写) ←── 依赖 Task 2 + Task 3
              ↓
Task 5 (useExporter.ts 事件) ←── 依赖 Task 4
              ↓
Task 6 (Preferences) ←── 可与 Task 1-4 并行
```

**总预估代码变更**: ~400 行（新增 ~240 行，修改 ~160 行）
**新增文件**: 2 (`markdown-frontmatter.ts`, `markdown-images.ts`)
**修改文件**: 4 (`types.d.ts`, `Exporter.ts`, `useExporter.ts`, `preferences.d.ts` + `usePreferences.ts`)
