# Frontend Development Guidelines

Project-specific implementation guidance for the Nuxt/Vue dashboard, local article export workflow, and hosted SaaS surfaces.

## Architecture Snapshot

- Nuxt 3 SPA (`ssr: false`) with Nitro server APIs.
- Vue 3 Composition API and `<script setup lang="ts">`.
- Nuxt UI + Tailwind utilities for dashboard UI.
- Dexie IndexedDB for local article/account/export caches.
- MySQL + Drizzle + artifact files for hosted SaaS state.
- `apis/*` modules provide typed client wrappers for server APIs.
- `shared/utils/*` contains cross-client/server helpers imported through `#shared/`.

## Guidelines Index

| Guide | Description | Status |
|-------|-------------|--------|
| [Directory Structure](./directory-structure.md) | Repository layout, ownership boundaries, and where new work belongs | **Done** |
| [Component Guidelines](./component-guidelines.md) | Vue SFC structure, dashboard page patterns, Nuxt UI/Tailwind usage | **Done** |
| [Hook Guidelines](./hook-guidelines.md) | Vue composable boundaries, downloader/exporter wrappers, localStorage conventions | **Done** |
| [State Management](./state-management.md) | Page state, preferences, IndexedDB, SaaS server state, derived state | **Done** |
| [Type Safety](./type-safety.md) | DTO ownership, component typing, runtime validation, error typing | **Done** |
| [Quality Guidelines](./quality-guidelines.md) | Build/format checks, forbidden patterns, review checklist | **Done** |
| [Article Store & Export](./article-store.md) | IndexedDB article management, fakeid resolution, single-article export pipeline | **Done** |
| [SaaS Session Boundary](./saas-session.md) | Hosted SaaS auth, Docker deployment, archive preview, entitlements | **Done** |

## Quality Check Routing

For frontend or cross-layer dashboard work, read these files first:

1. `directory-structure.md`
2. `component-guidelines.md`
3. `state-management.md`
4. `type-safety.md`
5. `quality-guidelines.md`

Then add domain specs as needed:

- Local article download/export: `article-store.md`
- Hosted monitor/archive/export/admin work: `saas-session.md`

## Required Verification Baseline

- `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` for substantial frontend, API, or server changes.
- `yarn format` or targeted `biome check --write <files>` for changed TypeScript/Vue files.
- Docker Compose checks for SaaS deployment changes.
- Manual browser checks for WeChat QR login, file picker, export, and archive preview flows because those depend on browser/user activation or external WeChat state.
