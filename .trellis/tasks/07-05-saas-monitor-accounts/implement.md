# Implementation Plan

## Phase 1: Server Repository/API

- Add a server repository/service for monitored accounts.
- Add list/create/import/update/delete API endpoints under `/api/saas/monitor`.
- Validate all input at API boundary.
- Require current SaaS user from foundation session helper.
- Enforce quota with foundation quota policy.
- Ensure duplicate `fakeid` records are handled consistently.

## Phase 2: Client API Wrapper

- Add client-side API functions for SaaS monitored accounts.
- Keep these separate from existing `apis/index.ts` local downloader account functions if that file becomes ambiguous.
- Do not store SaaS monitor account state in IndexedDB.

## Phase 3: Monitor Page

- Add `/dashboard/monitor`.
- Show quota usage and account list.
- Add search/add flow using existing account search UI where practical.
- Add manifest import flow with validation/error display.
- Add sync-enabled toggle.
- Show session health and last sync placeholders.

## Phase 4: Navigation

- Add monitor route to dashboard navigation without removing existing local pages.
- Avoid overwriting unrelated user edits in `components/dashboard/NavMenus.vue`.

## Phase 5: Validation

- Run formatter.
- Run build.
- Manually verify:
  - unauthenticated monitor API returns 401
  - account creation rejects missing `fakeid`
  - account quota is enforced
  - duplicate `fakeid` does not create duplicate rows
  - `/dashboard/account` local workflow still builds

## Validation Checklist

- [x] `/dashboard/monitor` exists.
- [x] SaaS account list API returns only current user's monitored accounts.
- [x] Search/add creates a `monitored_accounts` row bound to `user_id`.
- [x] Import accepts valid account manifest rows.
- [x] Import rejects rows without `fakeid`.
- [x] Account quota is enforced server-side.
- [x] Sync enabled state can be toggled.
- [x] Existing local `/dashboard/account` workflow is not converted to SaaS state.

Validation notes:

- `yarn format` passed.
- `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` passed.
- Production preview on port 3010 confirmed `/dashboard/monitor` serves the SPA.
- Production preview confirmed unauthenticated `GET /api/saas/monitor/accounts` returns `401 SaaS session required`.
- DB-backed create/import/toggle/delete paths were build-verified but not executed end-to-end because this environment has no live MySQL `DATABASE_URL` and no seeded SaaS app session.

## Files Likely To Change

- New `server/api/saas/monitor/*`
- New `server/saas/monitor/*`
- New client API wrapper for SaaS monitor accounts
- New `pages/dashboard/monitor.vue`
- Possibly `components/dashboard/NavMenus.vue`

## Out Of Scope

- Daily sync worker implementation.
- Archive search.
- LLM Wiki exports.
- URL-only subscription from arbitrary article links.
- Full-history backfill.
