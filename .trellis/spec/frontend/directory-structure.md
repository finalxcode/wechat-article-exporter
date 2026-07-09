# Directory Structure

Frontend code is organized by Nuxt route/page surfaces, dashboard component groups, local stores, shared API clients, and download/export utilities. Keep new files close to the user workflow they serve.

## Application Shape

This is a Nuxt 3 SPA (`ssr: false` in `nuxt.config.ts`) with Nitro server routes. Dashboard routes live under `pages/dashboard/*.vue`, while shared dashboard shell components live under `components/dashboard/`.

Reference files:

- `pages/dashboard.vue`: dashboard layout entry.
- `components/dashboard/SideBar.vue`: sidebar shell.
- `components/dashboard/NavMenus.vue`: dashboard navigation data and rendering.
- `components/base/PageHeader.vue`: shared top-bar page title pattern.
- `nuxt.config.ts`: SPA, Nitro, runtime config, and module setup.

## Directory Layout

```text
apis/                 Typed client wrappers for server APIs.
components/base/      Small shared UI primitives used across pages.
components/dashboard/ Dashboard shell, navigation, auth, and top-bar actions.
components/global/    Cross-page dialogs such as account search and credentials.
components/grid/      AG Grid renderers/actions.
components/modal/     Modal dialogs opened through Nuxt UI modal APIs.
components/preview/   Article HTML/text preview components.
components/search/    Account/article search components.
components/selector/  Account selection controls for article/album flows.
components/setting/   Settings panels.
composables/          Vue composables for downloader, exporter, preferences, auth checks.
config/               Static app constants, shared grid options, bundled proxy data.
pages/                Nuxt pages. Dashboard feature pages are under `pages/dashboard/`.
server/api/           Nitro API route handlers.
server/saas/          Hosted SaaS domain services, DB, auth, sync, archive, exports.
shared/utils/         Cross-client/server utilities imported with `#shared/`.
store/v2/             Dexie IndexedDB tables and local article/account/cache stores.
types/                App-wide TypeScript domain types.
utils/                Client utilities and download/export pipeline.
```

## Where New Work Goes

- New dashboard page: add `pages/dashboard/<feature>.vue`, add a route entry to `components/dashboard/NavMenus.vue`, and use `BasePageHeader` for the page title.
- New SaaS server feature: keep HTTP handlers in `server/api/saas/...`, put domain logic in `server/saas/<domain>/...`, and expose client calls through `apis/saas-*.ts`.
- New local downloader/export behavior: prefer `utils/download/*`, `store/v2/*`, and page orchestration in the relevant dashboard page.
- New cross-environment parsing/rendering utility: use `shared/utils/*`, not `utils/*`, when both server and client need it.
- New UI primitive used in many pages: use `components/base/*`; workflow-specific controls should stay under the feature component group.

## Naming Conventions

- Vue SFCs use PascalCase when they are components (`BasePageHeader.vue`, `SearchAccountDialog.vue`) and route names when they are Nuxt pages (`archive.vue`, `monitor.vue`).
- Composables use `use*` names and default exports where existing composables do (`composables/usePreferences.ts`, `composables/useDownloader.ts`).
- SaaS API client files are grouped by domain: `apis/saas-monitor.ts`, `apis/saas-archive.ts`, `apis/saas-exports.ts`, `apis/saas-admin.ts`.
- Nitro route filenames follow Nuxt route conventions: `[id].get.ts`, `[id].patch.ts`, `index.post.ts`.
- Dexie table modules live in `store/v2/` and mirror the table/domain name: `article.ts`, `html.ts`, `metadata.ts`.

## Examples To Follow

- Hosted archive flow: `pages/dashboard/archive.vue` -> `apis/saas-archive.ts` -> `server/api/saas/archive/*` -> `server/saas/archive/*`.
- Hosted monitor flow: `pages/dashboard/monitor.vue` -> `apis/saas-monitor.ts` -> `server/api/saas/monitor/accounts/*` -> `server/saas/monitor/accounts.ts`.
- Local article export flow: `pages/dashboard/article.vue` -> `composables/useDownloader.ts` / `composables/useExporter.ts` -> `utils/download/*` -> `store/v2/*`.

## Common Mistakes

- Do not put business/domain logic directly into a Nitro route when it is reused by multiple routes or scripts. Move it to `server/saas/<domain>/`.
- Do not bypass `apis/saas-*.ts` from pages for hosted SaaS calls unless the call is one-off auth/bootstrap behavior.
- Do not mix local IndexedDB workflows with hosted SaaS persistence in the same store. Local article/account caches stay under `store/v2`; hosted records live in MySQL through `server/saas/db`.
