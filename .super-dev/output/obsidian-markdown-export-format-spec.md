# Format Spec: Obsidian 兼容 Markdown 导出格式 v1.0

**版本**: 1.0
**日期**: 2026-06-21
**目标**: 微信公众号文章批量导出为 Obsidian 原生兼容的 Markdown 文件格式

---

## 1. YAML Front Matter Schema

### 1.1 P0 — 必须有（核心标识字段）

| 字段名 | 类型 | 来源 | 示例值 | 说明 |
|--------|------|------|--------|------|
| `title` | string | `AppMsgEx.title` | `"2025年AI趋势报告"` | 文章标题，必须与正文 h1 一致 |
| `date` | string (ISO 8601) | `AppMsgEx.create_time` (Unix) | `"2025-03-15T10:30:00+08:00"` | 文章创建时间 |
| `updated` | string (ISO 8601) | `AppMsgEx.update_time` (Unix) | `"2025-03-16T08:00:00+08:00"` | 文章最后修改时间 |
| `source` | string (URI) | `AppMsgEx.link` | `"https://mp.weixin.qq.com/s/xxxxx"` | 原文链接 |
| `author` | string | `AppMsgEx.author_name` | `"张三"` | 文章作者 |
| `account` | string | `MpAccount.nickname` | `"哥飞"` | 公众号名称 |
| `fakeid` | string | `AppMsgEx.fakeid` | `"Mj_______123"` | 公众号 fakeid |
| `tags` | string[] | 见 §5 | `["wechat", "original", "ai/machine-learning"]` | 标签数组 |
| `cover` | string | `AppMsgEx.pic_cdn_url_16_9` | `"./assets/img_001.png"` | 封面图本地路径 |

### 1.2 P1 — 应该有（元数据增强字段）

| 字段名 | 类型 | 来源 | 示例值 | 说明 |
|--------|------|------|--------|------|
| `description` | string | `AppMsgEx.digest` | `"本文分析了2025年人工智能领域的十大趋势..."` | 文章摘要，截断至 200 字符 |
| `type` | string | 固定值 | `"article"` | 文档类型 |
| `copyright_stat` | integer | `AppMsgEx.copyright_stat` | `1` | 原创标识：1=原创 |
| `copyright_type` | integer | `AppMsgEx.copyright_type` | `1` | 原创声明类型 |
| `is_pay_subscribe` | boolean | `AppMsgEx.is_pay_subscribe` | `false` | 是否付费文章 |
| `item_show_type` | integer | `AppMsgEx.item_show_type` | `0` | 文章类型编码 |
| `item_show_type_label` | string | `ITEM_SHOW_TYPE[item_show_type]` | `"普通图文"` | 文章类型可读标签 |
| `read_num` | integer | `ArticleMetadata.readNum` | `10000` | 阅读量 |
| `like_num` | integer | `ArticleMetadata.oldLikeNum` | `500` | 点赞数 |
| `share_num` | integer | `ArticleMetadata.shareNum` | `200` | 分享数 |
| `comment_num` | integer | `ArticleMetadata.commentNum` | `50` | 留言数 |
| `album` | string[] | `AppMsgEx.appmsg_album_infos[].title` | `["2025 Q1合集"]` | 所属合集标题列表 |
| `ip_wording` | string | `cgiData.ip_wording.province_name` | `"广东"` | IP 属地 |

### 1.3 P2 — 锦上添花（可选增强字段）

| 字段名 | 类型 | 来源 | 示例值 | 说明 |
|--------|------|------|--------|------|
| `lang` | string | 固定值 | `"zh-CN"` | 语言代码 |
| `canonical` | string | `AppMsgEx.aid` | `"100000001"` | 文章内部 ID |
| `msgid` | string | ArticleItem.msgid | `"1000000001"` | 微信公众号 msgid |

---

## 2. 完整文件模板

```markdown
---
title: "2025年全球人工智能发展趋势深度解析"
date: "2025-03-15T10:30:00+08:00"
updated: "2025-03-16T08:00:00+08:00"
source: "https://mp.weixin.qq.com/s/AbCdEfGhIjKlMnOpQrStUv"
author: "哥飞"
account: "哥飞的公众号"
fakeid: "Mj_______123456"
tags:
  - wechat
  - original
  - ai/machine-learning
  - album/2025-Q1
description: "本文深入分析2025年全球人工智能领域的十大发展趋势，涵盖大语言模型、多模态AI、智能体等方向。"
type: article
copyright_stat: 1
copyright_type: 1
is_pay_subscribe: false
item_show_type: 0
item_show_type_label: "普通图文"
read_num: 15234
like_num: 892
share_num: 341
comment_num: 67
album:
  - "2025年AI趋势系列"
ip_wording: "广东"
cover: "./assets/cover_001.png"
lang: zh-CN
canonical: "2845671234"
---

# 2025年全球人工智能发展趋势深度解析

> 原文地址：<https://mp.weixin.qq.com/s/AbCdEfGhIjKlMnOpQrStUv>

![封面](./assets/cover_001.png)

## 一、大语言模型持续进化

2025年，大语言模型（LLM）的发展进入了新的阶段。模型参数量不再是唯一的竞争焦点，**效率**和**实用性**成为新的关键词。

### 1.1 参数效率优化

...（正文内容，来自 cgiDataNew 渲染后 Turndown 转换）...

![图2](./assets/img_002.png)

## 二、多模态融合成为标配

...

---

*本文为 **哥飞** 原创，欢迎转发，谢绝转载。*
*IP属地：广东*
```

---

## 3. 正文渲染规范

### 3.1 渲染管线选择

**推荐方案 C（混合管线）**：

```
HtmlCache (原始HTML)
    → parseCgiDataNew(html)        # 提取 window.cgiDataNew
    → renderHTMLFromCgiDataNew()   # 重组为干净 HTML（去广告、去脚本）
    → 提取 #js_content 内的 HTML   # 仅保留正文区域
    → TurndownService (自定义规则) # 转换为 Markdown
    → 图片 URL 替换为本地路径       # 复用 resource-map 映射
    → 插入 front matter            # YAML 头部注入
    → 输出 .md 文件
```

### 3.2 标题处理

- 文章标题使用 `# ` (h1) 置于正文开头
- h1 内容必须与 front matter `title` 字段完全一致
- 特殊类型（图片分享 item_show_type=8、文本分享=10）的标题来自 `text_page_info` 或 `content_noencode` 前 20 字符

### 3.3 图片引用格式

**使用标准 Markdown 语法**：

```markdown
![alt文本](./assets/filename.png)
```

- 有 `alt` 属性的图片：使用原始 alt 值
- 无 alt 的图片：使用序号 `图片1`、`图片2`...
- 背景图片/装饰性图片：跳过，不输出

### 3.4 特殊内容类型保留策略

| 内容类型 | 来源 | Markdown 渲染方式 |
|----------|------|-------------------|
| 普通段落 | `content_noencode` | 直接保留为段落文本 |
| 加粗/斜体 | `content_noencode` | `**text**` / `*text*` |
| 引用块 | `<blockquote>` | `> 引用内容` |
| 代码块 | `<pre><code>` | fenced code block (\`\`\`) |
| 表格 | `<table>` | Markdown 表格语法 |
| 超链接 | `<a href>` | `[text](url)` |
| 图片卡片 | `picture_page_info_list` | `![图N](./assets/img_N.png)` |
| 语音 | `<mpvoice>` | `[语音]`（占位符） |
| 小程序 | `<mp-miniprogram>` | `[小程序卡片]`（占位符） |
| 商品 | `<mpproduct>` | `[商品卡片]`（占位符） |
| 视频 | `<iframe video_iframe>` | `[视频]`（占位符） |
| 音乐 | `<qqmusic>` | `[音乐]`（占位符） |

### 3.5 原创标签渲染

当 `copyright_stat == 1 && copyright_type == 1` 时，在正文末尾添加：

```markdown
---

*本文为 **作者名** 原创，欢迎转发，谢绝转载。*
```

### 3.6 IP 属地渲染

在正文末尾添加：

```markdown
*IP属地：广东*
```

若 `ip_wording` 为空字符串则省略此行。

### 3.7 统计数字

阅读/点赞/分享/留言统计**仅写入 front matter**，正文中不重复展示（除非用户开启留言导出）。

---

## 4. 图片本地化规范

### 4.1 文件命名规则

```
{prefix}_{seq}.{ext}
```

| 组件 | 规则 | 示例 |
|------|------|------|
| `prefix` | 固定 `img` | `img` |
| `seq` | 零填充递增序号 | `001`, `002`, `010` |
| `ext` | 从 MIME type 推断 | `png`, `jpg`, `webp`, `gif` |

- 封面图优先命名为 `cover.{ext}`
- 跨文章同 URL 的图片**不共享**本地文件，每篇文章独立 assets 目录

### 4.2 存储位置

```
{dirname}/
├── index.md
└── assets/
    ├── cover_001.png
    ├── img_001.png
    └── img_002.jpg
```

### 4.3 支持的图片格式

| 格式 | MIME Type | 扩展名 | 支持度 |
|------|-----------|--------|--------|
| PNG | `image/png` | `.png` | 首选，无损 |
| JPEG | `image/jpeg` | `.jpg` | 首选，有损但体积小 |
| WebP | `image/webp` | `.webp` | 首选，现代格式 |
| GIF | `image/gif` | `.gif` | 支持 |
| 其他 | — | — | 跳过，保留远程 URL |

### 4.4 降级策略

| 场景 | 处理方式 |
|------|----------|
| 图片下载失败（重试后） | 保留远程 URL |
| 图片格式不支持 | 跳过该图片 |
| CDN 返回 403/429 | 按 MAX_RETRIES=3 重试后降级为远程 URL |
| 本地磁盘空间不足 | 停止导出，记录失败文章 URL |

---

## 5. 标签体系规范

### 5.1 自动标签来源

| 标签来源 | 条件 | 标签格式 | 示例 |
|----------|------|----------|------|
| 来源标识 | 所有文章 | `wechat` | `wechat` |
| 原创标识 | `copyright_stat == 1 && copyright_type == 1` | `original` | `original` |
| 付费订阅 | `is_pay_subscribe == 1` | `pay-subscribed` | `pay-subscribed` |
| 合集标题 | `appmsg_album_infos[].title` | `album/{标题}` | `album/2025-Q1` |
| 文章类型 | `item_show_type` 编码 | `type/{label}` | `type/普通图文` |
| IP属地 | `ip_wording` 非空 | `ip/{地点}` | `ip/广东` |

### 5.2 标签命名约定

- **格式**：kebab-case（小写字母、数字、连字符）
- **层级**：使用斜杠 `/` 表示层级关系
- **禁止**：空格、特殊字符（除连字符和斜杠外）
- **slugify 函数**：转小写、替换非字母数字字符为连字符、去除首尾连字符、合并连续连字符

### 5.3 标签生成算法

```
tags = ["wechat"]
if (copyright_stat == 1 && copyright_type == 1):
    tags.append("original")
if (is_pay_subscribe == 1):
    tags.append("pay-subscribed")
for each album in appmsg_album_infos:
    tags.append("album/" + slugify(album.title))
tags.append("type/" + ITEM_SHOW_TYPE[item_show_type])
if (ip_wording 存在且非空):
    tags.append("ip/" + ip_wording)
```

---

## 6. 目录结构规范

### 6.1 默认目录模板

```
{export_root}/
├── {account}/{YYYY-MM-DD}-{title}/index.md
├── {account}/{YYYY-MM-DD}-{title}/assets/
└── {account2}/...
```

### 6.2 目录名生成规则

复用现有 `exportDirName()` 管线，支持模板变量：

| 变量 | 含义 | 示例值 |
|------|------|--------|
| `${account}` | 公众号名称 | `哥飞` |
| `${title}` | 文章标题 | `2025年AI趋势报告` |
| `${YYYY}` | 发布年份 | `2025` |
| `${MM}` | 发布月份 | `03` |
| `${DD}` | 发布日期 | `15` |
| `${aid}` | 文章 ID | `100000001` |

**Obsidian 推荐的默认模板**：`${account}/${YYYY-MM-DD}-${title}`

### 6.3 文件名非法字符处理

复用 `filterInvalidFilenameChars()`：
- 正则：`/[^一-龥a-zA-Z0-9()（）\-_\s.]/g`
- 替换为：`_`
- 最大长度：100 字符

### 6.4 文件名冲突处理

当同一天同一公众号有多篇文章标题相同时：

```
2025-03-15_AI趋势报告/          → 首次出现
2025-03-15_AI趋势报告_1/        → 第二次
2025-03-15_AI趋势报告_2/        → 第三次
```

---

## 7. Edge Cases

### 7.1 付费文章

```markdown
---
is_pay_subscribe: true
tags:
  - wechat
  - pay-subscribed
---

# 独家商业分析

> [!NOTE] 付费文章
> 本文内容为付费文章，完整内容不可用。

*价格：9.9 元*
```

### 7.2 已删除文章

```markdown
---
title: "(已删除)"
date: "2024-01-15T10:00:00+08:00"
status: deleted
tags:
  - wechat
  - deleted
---

> [!WARNING] 内容已删除
> 该文章已被作者删除，正文内容不可用。
```

### 7.3 图片分享 (item_show_type == 8)

- 标题使用 `content_noencode` 前 20 字符
- 正文：每张图片渲染为 `![图N](./assets/img_NNN.png)`
- 标签：添加 `type/图片分享`

### 7.4 文本分享 (item_show_type == 10)

- 标题使用 `text_page_info.content_noencode` 前 20 字符
- 正文：直接使用 `text_page_info.content_noencode`（换行符转为 `\n\n` 段落分隔）
- 标签：添加 `type/文本分享`

### 7.5 无元数据的文章

front matter 中省略 `read_num`/`like_num`/`share_num`/`comment_num`/`ip_wording` 等可选字段。

### 7.6 超长标题

截断至 100 字符 + `...` 后缀，或使用 `${aid}_${截断标题}` 保证唯一性。

### 7.7 纯音频/视频文章

正文输出占位符 `[视频]` / `[音乐]` / `[音频]`，front matter 中 `item_show_type_label` 设为对应标签。

---

## 附录：Turndown 自定义规则建议

```typescript
const turndownService = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  emDelimiter: '*',
});

// 图片规则：保留 src，添加本地路径占位
turndownService.addRule('localImage', {
  filter: 'img',
  replacement: (content, node: HTMLElement) => {
    const src = node.getAttribute('src') || node.getAttribute('data-src') || '';
    const alt = node.getAttribute('alt') || `图片${index++}`;
    return `![${alt}](${src})`;
  },
});

// 微信自定义标签的占位符
turndownService.addRule('mpvoice', {
  filter: 'mpvoice',
  replacement: () => '[语音]',
});
turndownService.addRule('mpshop', {
  filter: 'mpshop',
  replacement: () => '[商品]',
});
```
