# PRD: Obsidian 兼容 Markdown 导出增强

**版本**: v1.0
**日期**: 2026-06-21
**状态**: Draft — 等待确认

---

## 1. Problem Statement

### 当前 Markdown 导出能做什么

`utils/download/Exporter.ts` 第 407-425 行的 `exportMarkdownFiles()` 方法完成以下工作：

1. 对每篇文章调用 `getRenderedHTML(url)` 获取完整 HTML 文档
2. 使用无配置的 `TurndownService()` 暴力转换 HTML 为 Markdown
3. 将结果写入 `{dirname}.md` 文件

### 当前 Markdown 导出不能做什么

| 缺陷 | 具体表现 | 影响 |
|------|----------|------|
| 无 Front Matter | 缺少 title, author, source, date, tags 等结构化元数据 | Obsidian Dataview 无法索引和查询 |
| 图片远程 URL | 所有 `<img src>` 仍指向微信 CDN，离线不可用 | 知识库无法离线浏览 |
| 无目录结构 | 所有 .md 文件平铺在同一级，无 assets/ 子目录 | 图片与文档混放 |
| 无公众号信息 | 未关联公众号名称、fakeid | 无法按公众号维度组织知识 |
| 无合集/标签 | 忽略 `appmsg_album_infos` 和 `copyright_type` | 无法建立文章间语义关联 |
| 无评论/互动数据 | 未利用已下载的 comment store | 丢失读者反馈和讨论上下文 |
| 浪费已有管线 | HTML 导出有完整的 extractResources → processExportQueue → normalizeHtml 管线，Markdown 完全跳过 | 代码不一致 |

---

## 2. Goals

1. **Front Matter 完整性**：导出的每个 .md 文件包含至少 12 个 Obsidian Dataview 兼容的 YAML front matter 字段
2. **图片本地化率 >= 95%**：通过复用 HTML 导出管线，将正文中 95% 以上的图片转为本地相对路径引用
3. **目录结构规范化**：每篇文章拥有独立目录 `{dirname}/index.md` + `{dirname}/assets/`
4. **零新依赖**：不引入任何新的 npm 包
5. **向后兼容**：现有 Markdown 导出行为可通过配置开关切换

---

## 3. Non-Goals

- 不修改 UI 界面（本次仅改进后端导出逻辑）
- 不实现跨文章双向链接（不在正文中自动检测 `[[Article Title]]`）
- 不生成 Obsidian Vault Index（不自动创建索引页）
- 不处理 PDF/DOCX 导出
- 不服务端渲染（所有逻辑在客户端运行）
- 不支持图片压缩/缩放

---

## 4. User Stories

### P0 — 必须实现

**US-1: 导出带 Front Matter 的 Markdown 文件**

> 作为知识库管理员，我希望每篇导出的文章包含完整的 YAML front matter，以便 Obsidian Dataview 插件可以索引和查询。

Acceptance Criteria:
- [ ] front matter 包含 title, source, author, account, date, tags 字段
- [ ] front matter 包含 cover 字段指向本地封面图片路径
- [ ] front matter 包含 read_count, like_count, comment_count, share_count 互动数据
- [ ] front matter 包含 is_original, is_pay_subscribe 布尔字段
- [ ] 生成的 YAML 语法合法，可通过 YAML parser 解析

**US-2: 图片资源本地化**

> 作为知识库管理员，我希望所有图片以本地文件引用而非远程 URL，以便知识库可以离线使用。

Acceptance Criteria:
- [ ] 导出前调用 extractResources() 扫描文章 HTML 中的图片 URL
- [ ] 导出前调用 processExportQueue() 并发下载所有资源到 IndexedDB
- [ ] 每篇文章在 `{dirname}/assets/` 目录下保存资源文件
- [ ] Markdown 正文中所有图片替换为 `./assets/{filename}` 相对路径
- [ ] 封面图优先作为 cover 资源下载

**US-3: 规范的目录组织结构**

> 作为知识库管理员，我希望导出目录具有清晰的层级结构。

Acceptance Criteria:
- [ ] 每篇文章导出为 `{dirname}/index.md` 格式
- [ ] 每篇文章目录包含独立的 `assets/` 子目录
- [ ] 目录名支持现有模板变量（`${title}`, `${YYYY}`, `${MM}`, `${DD}` 等）

### P1 — 应该实现

**US-4: 留言数据追加到 Markdown 末尾**（可配置开关）
**US-5: 错误隔离** — 单篇失败不影响批次
**US-6: 支持 data URI 内嵌模式**（可选增强）

### P2 — 锦上添花

**US-7: 付费文章标记**
**US-8: 文章类型标注**

---

## 5. Functional Requirements

### FR-1: Front Matter 生成模块

**文件**: `utils/download/markdown-frontmatter.ts`（新增）

| 需求 | 描述 |
|------|------|
| FR-1.1 | 生成 YAML front matter 字符串，聚合 article + metadata + info + cgiDataNew |
| FR-1.2 | 支持可选字段配置（哪些字段写入） |
| FR-1.3 | 日期格式化为 ISO 8601 (`YYYY-MM-DD`) |
| FR-1.4 | tags 数组去重和排序 |
| FR-1.5 | 特殊字符 YAML 转义 |
| FR-1.6 | 空值字段省略（不写入 null/undefined 字段） |

### FR-2: 图片本地化模块

**文件**: `utils/download/markdown-images.ts`（新增）

| 需求 | 描述 |
|------|------|
| FR-2.1 | 复用 extractResources() 扫描 HTML 中的 img/src, img/data-src, link/href, background-image URL |
| FR-2.2 | 复用 processExportQueue() 并发下载资源到 IndexedDB resource 表 |
| FR-2.3 | 构建 resourceUrl → localPath 映射表 |
| FR-2.4 | 将映射表应用到 Turndown 输出前的 HTML |
| FR-2.5 | 资源文件写入 `{dirname}/assets/{uuid}.{ext}`，使用 mime 库推断扩展名 |
| FR-2.6 | 封面图优先命名为 `cover.{ext}` |

### FR-3: Markdown 正文渲染模块

**文件**: `utils/download/Exporter.ts`（修改 exportMarkdownFiles）

| 需求 | 描述 |
|------|------|
| FR-3.1 | 使用 parseCgiDataNew() + renderHTMLFromCgiDataNew() 管线获取干净 HTML |
| FR-3.2 | TurndownService 定制配置：ATX 标题、fenced code blocks、GFM 表格 |
| FR-3.3 | 删除微信特有 DOM 元素（广告区、分享栏、二维码） |
| FR-3.4 | 图片 lazy-loading 属性清除（data-src → src） |
| FR-3.5 | 视频/音乐/小程序卡片等嵌入式内容转换为 Markdown 占位符 |

### FR-4: 导出管线集成模块

**文件**: `utils/download/Exporter.ts`（修改 startExport）

| 需求 | 描述 |
|------|------|
| FR-4.1 | 'markdown' 类型增加 extractResources() + processExportQueue() 前置步骤 |
| FR-4.2 | 导出进度事件：先触发 download 阶段事件，再触发 write 阶段事件 |
| FR-4.3 | 并发控制：资源下载复用 this.options.concurrency，文件写入默认 concurrency=3 |

### FR-5: Preferences 扩展模块

**文件**: `types/preferences.d.ts`（修改 ExportConfig）

| 需求 | 描述 |
|------|------|
| FR-5.1 | 新增 `markdownImageMode: 'local-files' | 'data-uri'` |
| FR-5.2 | 新增 `markdownIncludeComments: boolean`（默认 false） |
| FR-5.3 | 新增 `markdownAssetsSubdir: string`（默认 'assets'） |

---

## 6. Data Mapping

### 微信文章字段 → Obsidian Front Matter 完整映射表

| Obsidian 字段 | 类型 | 来源 | 字段路径 | 必填 | 备注 |
|--------------|------|------|----------|------|------|
| title | string | article / cgiData | `article.title` | 是 | 文章标题 |
| source | string (URI) | cgiData | `cgiData.link` | 是 | 原文链接 |
| author | string | article / cgiData | `article.author_name` | 是 | 作者名 |
| account | string | info store | `account.nickname` | 是 | 公众号名称 |
| date | string (ISO 8601) | article | `dayjs.unix(update_time).toISOString()` | 是 | 发布时间 |
| tags | string[] | article / cgiData | `["wechat"] + albums + original` | 是 | 合集+原创标签 |
| cover | string | article | `"./assets/cover.{ext}"` | 是 | 本地封面图路径 |
| read_count | number | metadata | `metadata.readNum` | 否 | 阅读量 |
| like_count | number | metadata | `metadata.likeNum` | 否 | 点赞量 |
| share_count | number | metadata | `metadata.shareNum` | 否 | 分享量 |
| comment_count | number | metadata | `metadata.commentNum` | 否 | 留言数 |
| description | string | article | `article.digest` | 否 | 文章摘要 |
| ip_location | string | cgiData | `cgiData.ip_wording.province_name` | 否 | IP 属地 |
| is_original | boolean | article | `copyright_stat === 1 && copyright_type === 1` | 是 | 是否原创 |
| is_pay_subscribe | boolean | article | `is_pay_subscribe === 1` | 是 | 是否付费 |
| album | string | article | `appmsg_album_infos.map(a => a.title).join(", ")` | 否 | 合集名称 |
| fakeid | string | article | `article.fakeid` | 否 | 公众号 ID |
| aid | string | article | `article.aid` | 否 | 文章内部 ID |

---

## 7. File Format Spec

### 输出 Markdown 文件完整示例

```markdown
---
title: "2026年前端架构趋势"
source: "https://mp.weixin.qq.com/s/AbC123dEfG456hIjKlMnO"
author: "张明"
account: "哥飞"
date: "2026-06-15T10:30:00+08:00"
tags:
  - wechat
  - original
  - 前端架构
  - AI开发
cover: "./assets/cover_abc123.jpg"
read_count: 15230
like_count: 342
share_count: 89
comment_count: 27
description: "本文探讨2026年前端架构的主要趋势..."
ip_location: "广东"
is_original: true
is_pay_subscribe: false
fakeid: "wx_fakeid_abc123"
aid: "1234567890"
---

# 2026年前端架构趋势

> 原文地址：<https://mp.weixin.qq.com/s/AbC123dEfG456hIjKlMnO>

![封面](./assets/cover_abc123.jpg)

## 一、Monorepo 成为标配

...正文内容...

![图1](./assets/img_001.png)

## 二、AI 辅助开发工具成熟

...

*IP属地：广东*
```

---

## 8. Directory Structure

```
导出根目录/
├── 文章标题1/
│   ├── index.md
│   └── assets/
│       ├── cover_abc123.jpg
│       ├── img_001.png
│       └── img_002.jpg
├── 文章标题2/
│   ├── index.md
│   └── assets/
└── 同名标题冲突1/
    ├── index.md
    └── assets/
```

命名规则：
- 目录名由 `preferences.exportConfig.dirname` 模板决定（默认 `${title}`）
- Markdown 文件统一命名为 `index.md`
- 资源子目录默认 `assets/`
- 重名时自动追加 `_1`, `_2` 后缀

---

## 9. Constraints

| 约束 | 具体要求 |
|------|----------|
| 不引入新 npm 依赖 | 仅使用已安装的 turndown, cheerio, mime, dayjs, dexie |
| 纯客户端运行 | 所有新增代码在 `utils/download/` 和 `shared/utils/` 下 |
| 复用现有管线 | 必须复用 extractResources, processExportQueue, parseCgiDataNew, renderHTMLFromCgiDataNew |
| TypeScript 强类型 | 所有新增函数必须有完整类型注解 |
| Biome 格式化 | 行宽 120、2 空格缩进、单引号、ES5 尾逗号、分号 |
| 不修改服务端 | 不新增 server/api 端点 |

---

## 10. Success Metrics

| 指标 | 目标值 | 测量方式 |
|------|--------|----------|
| Front Matter 覆盖率 | 100% 文件含合法 YAML | 随机抽样 50 个 .md 文件验证 |
| 图片本地化率 | >= 95% | 对比导出前后 .md 中 http 开头的 img src |
| 目录结构合规率 | 100% | 检查所有 .md 文件的父目录结构 |
| Dataview 兼容性 | 100% 字段可查询 | 在 Obsidian 中运行 Dataview 查询验证 |
| 零回归 | 其他导出格式不受影响 | 运行现有导出功能验证 |
| 性能无损 | 总耗时不超过原来 3 倍 | 对比 10 篇文章的导出耗时 |
