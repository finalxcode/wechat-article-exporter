# 公众号文章下载代理策略改造规划

**日期:** 2026-07-02

**目标:** 降低文章下载对公共代理的依赖，提高下载成功率、稳定性和凭证安全性。

**结论:** 公共代理不应继续作为默认下载路径。推荐改为“服务端直连优先、私有代理兜底、公共代理显式开启后最后兜底”的策略。

---

## 1. 背景

当前项目在下载公众号文章 HTML、评论、阅读量、资源文件时，主要依赖代理 URL 代取微信内容。用户未配置私有代理时，系统会自动使用内置公共代理池。

这种设计最初解决了浏览器端跨域抓取 `mp.weixin.qq.com` 的问题，但现在带来几个实际问题：

- 公共代理稳定性不可控，容易出现 `403`、`429`、超时、CORS header 缺失。
- 公共代理可能被微信或代理服务商风控，导致批量下载失败。
- 付费文章、阅读量、评论等请求可能携带 cookie、pass_ticket、key、appmsg_token 等敏感凭证，不适合经过公共代理。
- 公共代理如果基于 Cloudflare Worker 等免费资源，存在额度、滥用治理、域名停用、Worker 停用等风险。
- 当前失败重试会反复消耗无效代理，用户体验表现为“等很久然后失败”。

本项目已经有 Nitro server，因此并不必须让浏览器直接访问微信，也不必须依赖外部公共代理。服务端可以作为同源下载网关，规避浏览器 CORS 限制。

---

## 2. 当前实现现状

### 2.1 公共代理列表

公共代理定义在：

- `config/public-proxy.ts`

当前会生成以下 6 个域名的 `00` 到 `15` 子域名，共 96 个公共代理节点：

- `worker-proxy.asia`
- `net-proxy.asia`
- `1235566.space`
- `worker-proxy.shop`
- `worker-proxys.cyou`
- `worker-proxy.cyou`

### 2.2 默认代理选择

下载器初始化逻辑在：

- `utils/download/BaseDownloader.ts`

当前策略：

1. 读取 `preferences.privateProxyList`。
2. 如果用户未配置私有代理，自动注入 `PUBLIC_PROXY_LIST`。
3. 并发数根据代理数量自动计算。
4. 所有下载请求都拼接为：

```text
{proxy}?url={encoded_target_url}&headers={encoded_headers}&authorization={authorization}
```

问题：

- “没有私有代理”被等同于“使用公共代理”。
- 代理模式是隐式开启的，用户可能不知道请求经过公共代理。
- headers 中可能包含敏感凭证。

### 2.3 HTML 兜底下载

文章 HTML 兜底下载在：

- `utils/download/article-html-fallback.ts`

当前调用：

```typescript
await pool.downloads([articleURL], htmlDownloadFn, true, options.proxies);
```

第三个参数固定为 `true`，表示始终使用代理池。虽然 `utils/pool.ts` 内部已经支持 `useProxy = false`，但当前文章下载入口没有使用这个能力。

### 2.4 服务端直连已有先例

公共 API 下载接口在：

- `server/api/public/v1/download.get.ts`

它已经直接在服务端执行：

```typescript
fetch(url, {
  headers: {
    Referer: 'https://mp.weixin.qq.com/',
    Origin: 'https://mp.weixin.qq.com',
    'User-Agent': USER_AGENT,
  },
});
```

这证明项目内已经存在“服务端直连微信文章页面”的可行路径，只是主下载器还没有复用它。

### 2.5 评论和阅读量请求

评论、评论回复、阅读量等逻辑在：

- `utils/download/Downloader.ts`

这些请求会使用 credential，并拼接微信参数，如：

- `uin`
- `key`
- `pass_ticket`
- `appmsg_token`
- `wap_sid2`
- cookie

这些请求不能再默认经过公共代理。

---

## 3. 外部风险判断

### 3.1 公共代理可用性风险

公共代理域名不属于用户自有基础设施，也没有 SLA。它们可能因为以下原因不可用：

- 域名过期或 DNS 失效。
- Worker/Pages 免费额度耗尽。
- 代理服务主动拦截 `mp.weixin.qq.com`。
- 微信侧对代理出口 IP 风控。
- 浏览器侧 CORS 响应头缺失。
- 代理服务添加鉴权或下线。

### 3.2 Cloudflare Worker 类代理风险

如果公共代理基于 Cloudflare Workers，则至少有以下平台限制风险：

- Workers Free plan 有每日请求额度限制，超过后会返回错误。
- Pages Functions 请求也可能计入 Workers 免费额度。
- 平台对滥用、异常流量、开放代理类用途可能有治理策略。

参考：

- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare Pages Functions pricing: https://developers.cloudflare.com/pages/functions/pricing/
- Cloudflare abuse approach: https://www.cloudflare.com/trust-hub/abuse-approach/

### 3.3 凭证泄露风险

公共代理会看到完整目标 URL 和 headers。对于普通公开文章 HTML，这个风险相对低；对于评论、阅读量、付费文章，风险很高。

必须避免以下内容经过公共代理：

- 用户登录公众号后台后的 cookie。
- 自动识别 credential 得到的 cookie。
- `pass_ticket`
- `wap_sid2`
- `uin`
- `key`
- `appmsg_token`
- 私有代理 authorization。

---

## 4. 核心问题拆解

### 4.1 是否可以不用代理抓取公众号文章？

可以，但需要明确“不用代理”的含义。

浏览器直接抓取微信文章页面不可行或不可靠，原因是：

- `mp.weixin.qq.com` 不会为当前站点开放 CORS。
- `fetch(..., { mode: 'no-cors' })` 只能得到 opaque response，无法读取 HTML 正文。
- 部分页面内容、评论、阅读量需要 Cookie、Referer、User-Agent、微信参数配合。

但是项目有 Nitro server，因此可以让同源服务端代取：

```text
Browser -> /api/web/article/html -> Nitro server -> mp.weixin.qq.com
```

这样浏览器只访问同源接口，不触发浏览器 CORS；服务端请求微信时设置合适 headers。

### 4.2 是否完全不需要代理？

不能保证完全不需要。

服务端直连在以下场景仍可能失败：

- 部署服务器所在 IP 被微信风控。
- Cloudflare Pages/Nitro 部署环境出口不稳定。
- 批量下载并发过高，被微信限制。
- 某些文章需要特定 Cookie 或微信客户端上下文。
- 用户在特殊网络环境下，服务端无法访问微信。

因此合理方案不是“彻底删除代理”，而是把代理降级为备用能力：

1. 默认先走项目自己的服务端下载网关。
2. 用户配置了私有代理时，用私有代理兜底。
3. 公共代理必须由用户显式开启，且只用于无凭证的公开内容。

---

## 5. 目标架构

### 5.1 下载路径优先级

推荐下载链路：

```text
缓存命中
  -> 服务端直连下载
  -> 私有代理下载
  -> 公共代理下载，需用户显式开启，且仅限无凭证公开内容
  -> 失败并给出明确原因
```

### 5.2 请求分类

| 请求类型 | 默认路径 | 私有代理兜底 | 公共代理兜底 | 原因 |
| --- | --- | --- | --- | --- |
| 普通公开文章 HTML | 服务端直连 | 可以 | 用户显式开启后可以 | 不含敏感凭证 |
| 付费文章 HTML | 服务端直连 + credential | 可以 | 禁止 | 可能携带 cookie |
| 阅读量/点赞/分享数 | 服务端直连 + credential | 可以 | 禁止 | 参数敏感 |
| 评论列表 | 服务端直连 + credential | 可以 | 禁止 | 参数敏感 |
| 评论回复 | 服务端直连 + credential | 可以 | 禁止 | 参数敏感 |
| 图片/CSS 等静态资源 | 服务端直连 | 可以 | 用户显式开启后可以 | 通常不含凭证 |
| 视频资源 | 服务端直连或保持外链 | 可以 | 谨慎 | 体积和版权/平台限制风险更高 |

### 5.3 新增下载服务层

建议新增统一服务：

- `server/utils/mp-fetch.ts`

职责：

- 校验目标 URL 只能是允许的微信域名。
- 设置统一 headers。
- 支持传入 credential cookie。
- 支持超时。
- 支持返回文本、JSON、Blob/ArrayBuffer。
- 记录错误类型。
- 避免把请求细节散落在多个 server API 中。

建议允许的 host：

- `mp.weixin.qq.com`
- `mmbiz.qpic.cn`
- `mmbiz.qlogo.cn`
- `res.wx.qq.com`
- `wxa.wxs.qq.com`

实际 allowlist 需要根据导出资源类型逐步补齐。

---

## 6. 建议新增接口

### 6.1 下载文章 HTML

```text
POST /api/web/article/html
```

请求体：

```typescript
interface ArticleHtmlRequest {
  url: string;
  fakeid?: string;
  withCredential?: boolean;
}
```

响应：

```typescript
interface ArticleHtmlResponse {
  status: 'Success' | 'Deleted' | 'Exception' | 'Error';
  html?: string;
  commentID?: string;
  resolvedFakeid?: string;
  errorCode?: string;
  errorMessage?: string;
}
```

服务端逻辑：

1. 校验 URL 是合法公众号文章 URL。
2. 如果 `withCredential` 为 true，从请求 header/cookie 或已保存 credential 中取对应 cookie。
3. 服务端 fetch 微信文章 URL。
4. 用现有 `validateHTMLContent()` 判断内容状态。
5. 用现有 `parseCgiDataNew()` 尝试解析真实 fakeid。
6. 返回结构化结果。

注意：

- 不要直接把微信错误页当作成功 HTML。
- 不要把 credential 写入日志。
- 服务端接口应限制请求目标，避免 SSRF。

### 6.2 下载静态资源

```text
POST /api/web/resource/fetch
```

请求体：

```typescript
interface ResourceFetchRequest {
  url: string;
  responseType?: 'arrayBuffer' | 'text';
}
```

响应：

- 成功时直接返回资源内容，透传合理的 `Content-Type`。
- 失败时返回结构化 JSON 错误。

服务端逻辑：

1. 校验 URL host 在 allowlist。
2. 限制单资源最大体积。
3. 设置超时。
4. 对图片/CSS/font 等资源透传 content-type。

### 6.3 代理健康检查

```text
POST /api/web/proxy/health-check
```

请求体：

```typescript
interface ProxyHealthCheckRequest {
  proxies: string[];
}
```

响应：

```typescript
interface ProxyHealthCheckResult {
  proxy: string;
  ok: boolean;
  status?: number;
  latencyMs?: number;
  error?: string;
}
```

用途：

- 用户配置私有代理后可以测试。
- 公共代理如果显式启用，也可以提前探测，而不是下载时才发现不可用。

---

## 7. 偏好设置改造

### 7.1 新增配置字段

修改：

- `types/preferences.d.ts`
- `composables/usePreferences.ts`

建议新增：

```typescript
interface DownloadConfig {
  forceDownloadContent: boolean;
  metadataOverrideContent: boolean;

  /**
   * 文章正文下载策略。
   * server-first: 服务端直连优先，推荐默认值
   * private-proxy-first: 私有代理优先
   * proxy-only: 仅代理，用于特殊部署环境
   */
  articleFetchStrategy?: 'server-first' | 'private-proxy-first' | 'proxy-only';

  /**
   * 是否允许公共代理作为无凭证公开内容的最后兜底。
   * 默认 false。
   */
  allowPublicProxyFallback?: boolean;

  /**
   * 是否禁止任何带凭证请求经过公共代理。
   * 默认 true，不建议暴露为可关闭配置。
   */
  blockPublicProxyForCredentialRequests?: boolean;
}
```

默认值：

```typescript
downloadConfig: {
  forceDownloadContent: false,
  metadataOverrideContent: false,
  articleFetchStrategy: 'server-first',
  allowPublicProxyFallback: false,
  blockPublicProxyForCredentialRequests: true,
}
```

### 7.2 设置页提示

代理设置页需要明确区分：

- 服务端直连：默认推荐。
- 私有代理：用户自有、可用于凭证请求。
- 公共代理：不稳定、有风险、默认关闭、仅用于公开内容。

建议 UI 文案：

```text
公共代理仅作为公开文章下载的最后兜底。它可能不可用、被限流或被服务商停用。带凭证的请求不会经过公共代理。
```

---

## 8. 下载器改造设计

### 8.1 新增下载结果类型

建议新增：

- `utils/download/fetch-strategy.ts`

类型：

```typescript
export type ArticleFetchSource = 'cache' | 'server' | 'private-proxy' | 'public-proxy';

export interface ArticleFetchResult {
  status: 'Success' | 'Deleted' | 'Exception' | 'Error';
  source: ArticleFetchSource;
  html?: string;
  commentID?: string;
  resolvedFakeid?: string;
  error?: Error;
}
```

### 8.2 下载顺序伪代码

```typescript
async function fetchArticleHtml(url, article, options): Promise<ArticleFetchResult> {
  if (cacheEnabled) {
    const cached = await getHtmlCache(url);
    if (cached) return { status: 'Success', source: 'cache', html: await cached.file.text() };
  }

  if (strategy !== 'proxy-only') {
    const serverResult = await fetchViaServer(url, article);
    if (serverResult.status === 'Success' || serverResult.status === 'Deleted') {
      return { ...serverResult, source: 'server' };
    }
  }

  if (privateProxyList.length > 0) {
    const privateProxyResult = await fetchViaProxyPool(url, article, privateProxyList);
    if (privateProxyResult.status === 'Success' || privateProxyResult.status === 'Deleted') {
      return { ...privateProxyResult, source: 'private-proxy' };
    }
  }

  if (allowPublicProxyFallback && !withCredential) {
    const publicProxyResult = await fetchViaProxyPool(url, article, PUBLIC_PROXY_LIST);
    if (publicProxyResult.status === 'Success' || publicProxyResult.status === 'Deleted') {
      return { ...publicProxyResult, source: 'public-proxy' };
    }
  }

  return { status: 'Error', source: 'server', error: lastError };
}
```

### 8.3 BaseDownloader 改造

当前 `BaseDownloader` 构造函数要求至少有一个代理，因为 `ProxyManager` 会在无代理时报错。

建议改造方向：

- `BaseDownloader` 不再强制初始化公共代理。
- 只有确实需要走代理时才创建 `ProxyManager`。
- `ProxyManager` 允许空代理列表，或者由调用方保证非空。
- 下载并发数不要再基于公共代理数量放大。

建议默认并发：

- 服务端直连 HTML：`2-4`
- 带凭证请求：`1-2`
- 私有代理：根据私有代理数量和用户配置决定
- 公共代理：即使开启，也建议限制为 `1-2`

### 8.4 兜底下载改造

当前：

- `downloadArticleHTMLWithProxyPool()` 固定使用代理。

建议：

- 改名为 `downloadArticleHTMLWithStrategy()`，或保留原函数但新增 `useProxy` 参数。
- 主下载路径优先调用 `/api/web/article/html`。
- 代理池函数只做明确代理兜底，不再承担默认下载。

---

## 9. 安全策略

### 9.1 SSRF 防护

服务端新增 fetch 接口必须做 URL allowlist。

禁止：

- 内网 IP
- `localhost`
- `127.0.0.1`
- `169.254.169.254`
- `file:`
- `data:`
- 非 `http`/`https`
- 任意用户传入 host

建议实现：

```typescript
const ALLOWED_HOSTS = new Set([
  'mp.weixin.qq.com',
  'mmbiz.qpic.cn',
  'mmbiz.qlogo.cn',
  'res.wx.qq.com',
]);
```

后续如遇资源下载失败，再按实际资源域名扩展 allowlist。

### 9.2 日志脱敏

日志中禁止输出：

- Cookie
- Authorization
- pass_ticket
- wap_sid2
- key
- appmsg_token
- 完整带 query 的评论 URL

建议只记录：

- host
- pathname
- status
- latency
- errorCode
- article fakeid hash 或短 ID

### 9.3 公共代理限制

公共代理规则：

- 默认关闭。
- 只允许公开文章 HTML 和公开静态资源。
- 请求 headers 中不允许携带 Cookie。
- URL query 中如果含敏感字段，禁止公共代理。
- UI 明确提示风险。

敏感字段匹配：

```text
pass_ticket
wap_sid2
appmsg_token
uin
key
cookie
authorization
```

---

## 10. 可观测性和错误提示

### 10.1 错误分类

建议统一错误码：

```typescript
type DownloadErrorCode =
  | 'SERVER_FETCH_FAILED'
  | 'WECHAT_403'
  | 'WECHAT_429'
  | 'WECHAT_RISK_CONTROL'
  | 'ARTICLE_DELETED'
  | 'ARTICLE_PARSE_FAILED'
  | 'PRIVATE_PROXY_FAILED'
  | 'PUBLIC_PROXY_DISABLED'
  | 'PUBLIC_PROXY_FAILED'
  | 'CREDENTIAL_REQUIRED'
  | 'CREDENTIAL_INVALID'
  | 'RESOURCE_TOO_LARGE'
  | 'URL_NOT_ALLOWED'
  | 'TIMEOUT';
```

### 10.2 用户可见提示

不要只显示“下载失败，请稍后重试”。

建议提示：

- 服务端直连失败：`服务端直连微信失败，可能是部署环境出口被限制。可以稍后重试或配置私有代理。`
- 私有代理失败：`私有代理不可用，请检查代理地址、鉴权和 CORS 响应头。`
- 公共代理关闭：`公共代理默认关闭。如需将公开文章作为最后兜底下载，可在设置中手动开启。`
- 带凭证请求禁止公共代理：`当前请求包含凭证，为保护账号安全，不会经过公共代理。`
- 微信风控：`微信返回异常页面，可能触发风控。建议降低并发或稍后重试。`

### 10.3 指标

建议记录到本地调试缓存或内存状态：

- 每种 source 的成功次数。
- 每种 source 的失败次数。
- 平均耗时。
- 最近一次错误。
- 公共代理是否被熔断。

---

## 11. 分阶段实施计划

### Phase 1: 服务端直连接管文章 HTML

目标：

- 普通文章 HTML 下载默认不走公共代理。
- 下载器优先调用同源服务端接口。

任务：

1. 新增 `server/utils/mp-fetch.ts`。
2. 新增 `server/api/web/article/html.post.ts`。
3. 新增客户端 helper：`utils/download/server-article-fetch.ts`。
4. 修改 `Downloader.downloadHTMLTask()`，在代理前先走服务端直连。
5. 保留现有代理逻辑作为兜底。
6. 公共代理仍暂时存在，但不再是第一路径。

验收：

- 未配置私有代理时，普通文章 HTML 可以通过服务端下载。
- 浏览器 Network 中不再直接访问公共代理域名作为第一请求。
- 已删除文章仍能识别为 Deleted。
- HTML 缓存写入逻辑不变。
- fakeid 解析逻辑不退化。

### Phase 2: 公共代理默认关闭

目标：

- 未配置私有代理时，不再自动注入 `PUBLIC_PROXY_LIST`。
- 公共代理需要用户显式开启。

任务：

1. 修改 `Preferences.downloadConfig`，新增 `allowPublicProxyFallback`。
2. 修改 `BaseDownloader` 构造函数，不再默认 push 公共代理。
3. 修改 `downloadHTMLWithFallback()`，仅在配置允许且无 credential 时使用公共代理。
4. 修改单篇下载 `pages/dashboard/single.vue` 的 hydrate 逻辑。
5. 设置页增加公共代理开关和风险提示。

验收：

- 默认配置下不会请求公共代理。
- 用户配置私有代理时，私有代理仍可使用。
- 用户显式开启公共代理后，公开文章可作为最后兜底。
- 带凭证请求即使开启公共代理，也不会经过公共代理。

### Phase 3: 评论、阅读量、metadata 服务端化

目标：

- 带凭证请求不再从浏览器拼接完整微信 URL 后交给代理。
- 凭证请求走同源服务端接口或私有代理。

任务：

1. 新增 `server/api/web/article/metadata.post.ts`。
2. 新增 `server/api/web/article/comments.post.ts`。
3. 新增 `server/api/web/article/comment-replies.post.ts`。
4. 迁移 `Downloader.fetchComments()` 和 `fetchCommentReply()`。
5. 移除公共代理处理 credential 请求的路径。

验收：

- 评论下载成功。
- 阅读量下载成功。
- Network 面板不暴露完整 credential query 给公共代理。
- 日志不输出敏感字段。

### Phase 4: 资源下载服务端化

目标：

- HTML/Markdown/Word/PDF 导出资源打包不依赖公共代理。

任务：

1. 新增 `server/api/web/resource/fetch.post.ts`。
2. 修改 `downloadAssetWithProxy()` 或新增 `downloadAssetWithStrategy()`。
3. `Exporter` 的资源下载优先服务端直连。
4. 保留私有代理兜底。
5. 公共代理只作为公开静态资源可选兜底。

验收：

- HTML 导出可下载图片和 CSS。
- Markdown local-files 模式可下载图片。
- DOCX/PDF 生成不受公共代理默认关闭影响。
- 大资源有体积限制和清晰错误。

### Phase 5: 健康检查、熔断和诊断面板

目标：

- 失败时能定位是服务端、私有代理、公共代理还是微信风控。

任务：

1. 新增代理健康检查接口。
2. `ProxyManager` 增加错误分类和熔断状态。
3. 设置页显示私有代理检查结果。
4. 下载状态中显示使用来源：server/private-proxy/public-proxy。
5. 公共代理连续失败后自动暂停一段时间。

验收：

- 用户能测试私有代理。
- 下载失败能看到具体原因。
- 公共代理不可用时不会反复拖慢每篇文章。

---

## 12. 回滚策略

每个阶段都应保持可回滚。

Phase 1 回滚：

- 保留原代理下载函数。
- 如果服务端接口失败，仍走原代理路径。
- 可用配置临时切回 `proxy-only`。

Phase 2 回滚：

- 将 `allowPublicProxyFallback` 默认值临时改回 `true`。
- 但仍建议保留带凭证请求禁止公共代理的规则。

Phase 3 回滚：

- 评论/metadata 保留旧函数一段时间。
- 通过 feature flag 切换新旧路径。

Phase 4 回滚：

- 资源下载失败时回退私有代理。
- 公共代理仍只允许显式开启。

---

## 13. 测试计划

项目当前没有正式自动化测试 runner，因此建议以手动验证脚本和轻量单元测试结合。

### 13.1 手动测试场景

普通文章：

- 未配置私有代理。
- 公共代理关闭。
- 下载公开文章 HTML。
- 导出 HTML。

删除文章：

- 下载已删除文章 URL。
- 应标记 Deleted。

私有代理：

- 配置一个可用私有代理。
- 模拟服务端直连失败。
- 验证私有代理兜底。

公共代理：

- 默认关闭时确认不请求公共代理。
- 显式开启后，公开文章失败时尝试公共代理。
- 带 credential 的请求确认不会走公共代理。

评论/metadata：

- 配置有效 credential。
- 下载阅读量。
- 下载评论和回复。
- 确认 Network 中没有公共代理请求携带敏感参数。

资源导出：

- 带图片文章导出 HTML。
- 带图片文章导出 Markdown local-files。
- 带图片文章导出 Word。
- PDF 生成。

### 13.2 技术验证点

- URL allowlist 拦截非微信域名。
- `localhost`、内网 IP、metadata IP 被拒绝。
- 超时可被正确捕获。
- 403/429 被分类。
- 日志脱敏。
- 旧缓存兼容。
- IndexedDB 写入不变。

---

## 14. 需要注意的实现细节

### 14.1 Cloudflare Pages 部署

如果部署到 Cloudflare Pages/Nitro preset，服务端直连实际上由 Cloudflare 边缘发起，也可能遇到平台或微信风控。

因此：

- 不要把服务端直连视为永远成功。
- 要保留私有代理。
- 要降低默认并发。
- 要把错误提示写清楚。

### 14.2 Docker 部署

Docker 部署时服务端直连由用户服务器发起，通常比公共代理更可控。

建议：

- 支持环境变量设置服务端出口代理。
- 例如 `HTTPS_PROXY` / `HTTP_PROXY`。
- 文档中说明 Docker 用户可通过自有网络环境提升成功率。

### 14.3 浏览器 credential 与服务端 CookieStore

项目已有 `CookieStore` 保存公众号后台登录 cookie。文章阅读量/评论使用的 credential 目前在客户端 localStorage 中。

短期方案：

- 仍由客户端传必要 credential 到同源服务端接口。
- 服务端只用于当前请求，不落盘。
- 日志脱敏。

长期方案：

- 将 credential 管理也服务端化。
- 用 `auth-key` 隔离用户 credential。
- 减少敏感信息暴露在浏览器和 Network 中。

---

## 15. 推荐优先级

最高优先级：

1. 普通文章 HTML 默认服务端直连。
2. 公共代理默认关闭。
3. 带凭证请求禁止公共代理。

中优先级：

4. 私有代理健康检查。
5. 错误分类和用户提示。
6. 资源下载服务端化。

低优先级：

7. 完整代理诊断面板。
8. credential 全服务端托管。
9. 多部署环境自动策略选择。

---

## 16. 最终建议

不要把问题理解成“要不要代理”，而要理解成“哪些请求需要一个可控的同源代取层”。

对于这个项目：

- 浏览器直连微信不是可靠路径。
- 服务端直连是默认推荐路径。
- 私有代理是用户可控兜底。
- 公共代理只能是公开内容的可选最后兜底。
- 带凭证请求必须远离公共代理。

按这个方向改造后，即使公共代理全部停掉，普通用户仍能通过服务端直连下载文章；高级用户可以通过私有代理解决特殊网络问题；公共代理不再是系统可用性的单点风险。
