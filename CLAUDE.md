# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

WeChat Official Account article batch downloader and exporter. Built with Nuxt 3 (SSR disabled, pure client-side SPA) + Vue 3 Composition API + Nitro server engine. Supports exporting to HTML/JSON/Excel/TXT/Markdown/DOCX/PDF formats, with HTML offering 100% visual fidelity to original articles.

## Development Commands

```bash
# Setup package manager (requires Node >= 22)
corepack enable && corepack prepare yarn@1.22.22 --activate

# Install dependencies
yarn

# Development
yarn dev                    # Start dev server
yarn debug                  # Start with Chrome DevTools inspection (--inspect)

# Build & Deploy
yarn build                  # Production build → .output/
yarn preview                # Build Cloudflare Pages variant + local preview via Wrangler

# Formatting (Biome only, linter disabled)
yarn format                 # biome check --write

# Docker
yarn docker:build           # Build Docker image (tagged with package version)
yarn docker:publish         # Push to GHCR
```

There is no test runner configured. The `test/` directory contains manual verification scripts (HTML parsing, CGI data extraction) — not automated tests.

## Architecture

### Client-Server Split

- **Client (SPA):** `app.vue` → `pages/dashboard.vue` is the sole route. All UI runs client-side. The dashboard page uses a sidebar layout (`components/dashboard/SideBar.vue`) with nested routes for article management, album download, proxy config, credentials, and settings.
- **Server (Nitro):** `server/api/` contains ~25 endpoints organized under `web/mp/` (WeChat article API proxy), `web/login/` (QR code + session login), `web/misc/` (comments, albums, profiles), `web/pdf/` (Puppeteer-based PDF generation), `public/v1/` and `public/beta/` (external API surface). Core proxy logic lives in `server/utils/proxy-request.ts`.

### Authentication Flow

1. User visits the app, clicks login → QR code displayed (`server/api/web/login/getqrcode.get.ts`)
2. User scans via WeChat → `server/api/web/login/bizlogin.post.ts` authenticates the session
3. Server stores cookies in a KV-backed `CookieStore` (`server/utils/CookieStore.ts`) with LRU eviction and in-memory cache
4. Subsequent requests include `X-Auth-Key` header or `auth-key` cookie to route to the correct user's cookie jar

### Data Flow

1. **API Layer:** `apis/index.ts` defines client-side functions (`getArticleList`, `getAccountList`, `getComment`, `getArticleListWithCredential`) that call Nitro proxy endpoints via `request()` from `#shared/utils/request`.
2. **Caching:** Articles are cached in IndexedDB via Dexie (`store/v2/db.ts`), versioned across 3 migrations. Tables: `article`, `info` (accounts), `html` (downloaded article content), `asset`/`resource` (images/CSS), `resource-map`, `comment`/`comment_reply`, `metadata` (read/like/share counts), `debug`.
3. **Downloading:** `utils/download/Downloader.ts` extends `BaseDownloader` with an event-driven queue (`processDownloadQueue` using `Promise.race` for concurrency control). Supports HTML content, metadata (read counts), and comments downloading. Proxy rotation via `ProxyManager`.
4. **Exporting:** `utils/download/Exporter.ts` extends `BaseDownloader` with 7 export formats. HTML export follows a 3-phase pipeline: extract resources → download resources → rewrite HTML with local paths. PDF uses server-side Puppeteer (`server/api/web/pdf/generate.post.ts`).

### Shared Code

`shared/utils/` contains code running on both client and server:
- `html.ts` — Cheerio-based HTML normalization (`normalizeHtml`), validation (`validateHTMLContent`), and `cgiDataNew` extraction (different strategies for client vs server environments)
- `renderer.ts` — Renders cgiDataNew into HTML/text content
- `request.ts` — Unified fetch wrapper with proxy support
- `helpers.ts` — Utility functions

### Key Configuration

- `config/index.ts` — Constants: page sizes (article: 20, account: 5), account types, user-agent strings, WeChat origin timestamp (2012-08-23)
- `config/proxy.txt` — Public proxy list bundled at build time
- `nuxt.config.ts` — SSR disabled, Sentry integration, Umami analytics, Monaco Editor, Nitro KV storage config, Cloudflare-compatible rollup externalization for puppeteer

### Component Organization

- `components/dashboard/` — Layout: SideBar, NavMenus, Actions, BottomPanel, AuthPopoverPanel
- `components/search/` — AccountForm, Article list item
- `components/selector/` — AccountSelectorForArticle, AccountSelectorForAlbum
- `components/preview/` — HtmlRenderer, Article preview
- `components/setting/` — Export, Proxy, Display, Misc settings panels
- `components/modal/` — Login, QQGroup, Confirm dialogs
- `components/api/` — Documentation: CodeSegment, DebugModal, Summary, Document
- `components/global/` — Cross-page: SearchAccountDialog, CredentialsDialog
- `components/base/` — ExternalLink, Placeholder, RadioGroup, ButtonGroup, StorageUsage, ProxyMetrics

### Deployment Targets

- **Docker:** Multi-stage build (Node 22 Alpine → Node 22 slim). Installs Chromium + CJK fonts. Puppeteer externalized from bundler, installed separately.
- **Cloudflare Pages:** Via `yarn preview` (NITRO_PRESET=cloudflare_pages). KV driver switches to `cloudflare-kv-binding`.
- **Public API:** `server/api/public/v1/` endpoints allow external services to search accounts, fetch articles, and download — with rate limiting and credential management.

## Code Conventions

- **Formatter:** Biome only (linting disabled). Line width 120, 2-space indent, single quotes, ES5 trailing commas, semicolons always.
- **CSS:** 4-space indent. Uses TailwindCSS + Nuxt UI v2.
- **Vue SFC:** No extra indentation inside `<script>` or `<style>` tags.
- **Naming:** camelCase for functions/variables, PascalCase for components.
- **Imports:** Use `#shared/` alias for cross-environment utilities (resolves to `shared/utils/`). Use `~/` for project-internal imports.
- **TypeScript:** Extends `.nuxt/tsconfig.json` (inferred from Nuxt). No strict `tsconfig` overrides.

## Environment Variables

Copy `.env.example` to `.env`. Key variables:

| Variable | Purpose |
|----------|---------|
| `NUXT_AGGRID_LICENSE` | AG Grid Enterprise license key |
| `NUXT_SENTRY_DSN` / `NUXT_SENTRY_ORG` / `NUXT_SENTRY_PROJECT` / `NUXT_SENTRY_AUTH_TOKEN` | Sentry error tracking |
| `NUXT_UMAMI_ID` / `NUXT_UMAMI_HOST` | Umami analytics |
| `NITRO_KV_DRIVER` | Storage driver: `fs` (local/Docker) or `cloudflare-kv-binding` |
| `NITRO_KV_BASE` | KV data directory (default: `.data/kv`) |
| `NUXT_DEBUG_MP_REQUEST` | Enable request/response logging for WeChat proxy (dev only) |
| `DEBUG_KEY` | Debug endpoint auth key |

## Security Notes

- The app proxies requests to WeChat's mp.weixin.qq.com — never modify proxy logic without understanding cookie isolation
- `CookieStore` uses a Map with LRU eviction (max 1000 entries) backed by Nitro KV
- PDF generation uses Puppeteer on the server with Chromium — ensure the executable path is set
- The `shared/utils/html.ts` uses `eval()` in several places for parsing WeChat's embedded JS data — these are intentional workarounds for WeChat's obfuscated format, not user input
- Credentials (biz, pass_ticket, key, uin) are stored client-side in localStorage and used only for metadata/comment fetching
