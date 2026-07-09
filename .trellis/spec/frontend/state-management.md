# State Management

State is split between page-local Vue refs/reactive objects, local browser persistence, IndexedDB article caches, and hosted SaaS server state. Keep these boundaries explicit.

## State Categories

| State Type | Storage / Pattern | Examples |
|---|---|---|
| Page interaction state | `ref`, `reactive`, `computed` inside page SFCs | `pages/dashboard/archive.vue` filters, selected article, loading flags |
| User preferences | VueUse `useLocalStorage` | `composables/usePreferences.ts` |
| Local article/account/cache data | Dexie IndexedDB | `store/v2/db.ts`, `store/v2/article.ts`, `store/v2/html.ts` |
| Hosted SaaS data | MySQL via Nitro APIs | `server/saas/db/schema.ts`, `apis/saas-monitor.ts`, `apis/saas-archive.ts` |
| WeChat proxy cookie jars | Nitro KV + `CookieStore` | `server/utils/CookieStore.ts`, `server/kv/cookie.ts` |
| Derived display state | `computed` | `usagePercent`, `accountOptions`, `selectedHtmlPreviewUrl` |

## Page-Local State

Use page-local state for filters, pagination, selected rows, form inputs, loading booleans, and unauthenticated flags.

Reference:

- `pages/dashboard/archive.vue` keeps `filters`, `page`, `total`, `selected`, `previewMode`, `loading`, `detailLoading`, and `saving` in the page.
- `pages/dashboard/monitor.vue` keeps `accounts`, `usage`, `adding`, `importing`, and auth prompt state in the page.

This makes the page's workflow easy to audit and avoids hidden coupling between dashboard pages.

## Local Persistent State

Use `useLocalStorage` for user preferences and settings-like browser state. Include defaults and `mergeDefaults: true`.

Reference:

- `composables/usePreferences.ts` owns the `preferences` key and default export/download settings.

Do not add new ad-hoc `localStorage.getItem(...)` reads for values already owned by preferences or credentials flows. See `article-store.md` for legacy credential-key mistakes.

## IndexedDB State

Local article export state lives in Dexie under `store/v2/`. The DB name is `exporter.wxdown.online`, and tables are declared in `store/v2/db.ts`.

Important contracts:

- Article records use composite keys like `${fakeid}:${aid}`.
- HTML cache is keyed by article URL.
- Resource/cache tables are local export concerns, not hosted SaaS storage.
- Migrations are Dexie `db.version(n).stores(...)` declarations; changing table indexes requires a new version block.

Use `article-store.md` for fakeid repair and single-article export details.

## Hosted SaaS Server State

Hosted SaaS state does not belong in IndexedDB. SaaS pages call Nitro APIs through `apis/saas-*.ts`; server state lives in MySQL and artifacts under `SAAS_ARTIFACT_BASE`.

Examples:

- `pages/dashboard/monitor.vue` -> `apis/saas-monitor.ts` -> `server/api/saas/monitor/accounts/*`.
- `pages/dashboard/archive.vue` -> `apis/saas-archive.ts` -> `server/api/saas/archive/*`.
- `pages/dashboard/exports.vue` -> `apis/saas-exports.ts` -> `server/api/saas/exports/*`.

Do not mirror hosted SaaS records into local IndexedDB for convenience. If a page needs fresh server data, reload through the API.

## Derived State

Use `computed` for values derived from refs:

- `accountOptions` from loaded monitor accounts.
- `usagePercent` from usage current/limit.
- `selectedHtmlPreviewUrl` from selected archive detail.
- `visibleSections` from dashboard nav sections.

Avoid storing derived values as mutable refs unless they are user-editable.

## Common Mistakes

- Mixing local and hosted persistence: local article download state belongs in Dexie; hosted SaaS records belong in MySQL.
- Updating a Dexie composite key in place. Use delete + put when key fields change.
- Keeping selected detail rows after a new search result no longer contains them. `archive.vue` clears `selected` when needed.
- Counting failed hosted export jobs against daily quota. Failed jobs are retryable after the server/storage issue is fixed; see `saas-session.md`.
