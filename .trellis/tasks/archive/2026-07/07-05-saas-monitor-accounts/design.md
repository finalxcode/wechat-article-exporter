# Design

## Scope

This task adds the independent SaaS monitor-account area. It should let a logged-in SaaS user subscribe to WeChat Official Accounts for hosted monitoring. It should not implement daily article sync, archive search, or LLM Wiki exports.

## Dependencies

- Requires `07-05-saas-foundation`.
- Uses foundation modules:
  - SaaS user/session helpers.
  - `monitored_accounts` table.
  - server-side quota policy.
  - encrypted WeChat session availability.

## Existing Evidence

- Existing local account management lives in `/dashboard/account`.
- Existing local account state is stored in IndexedDB through `store/v2/info.ts`.
- Existing account search UI is `components/global/SearchAccountDialog.vue`, backed by `getAccountList()` and `/api/web/mp/searchbiz`.
- Existing account import/export manifest uses:
  - `usefor: 'wechat-article-exporter'`
  - `accounts: [...]`
- Existing `components/dashboard/NavMenus.vue` currently lists only local/manual downloader pages.

## UI Boundary

- Add a separate SaaS route, expected as `/dashboard/monitor`.
- Do not change `/dashboard/account` into a SaaS page.
- Navigation should distinguish hosted monitoring from local manual account management.
- The monitor page should show:
  - plan/quota usage
  - WeChat session health
  - monitored account list
  - sync enabled state
  - last sync timestamp/status placeholders
  - add/search account action
  - import account manifest action

## API Boundary

Add server APIs under a SaaS namespace, for example:

- `GET /api/saas/monitor/accounts`
- `POST /api/saas/monitor/accounts`
- `POST /api/saas/monitor/accounts/import`
- `PATCH /api/saas/monitor/accounts/[id]`
- `DELETE /api/saas/monitor/accounts/[id]`

All APIs must:

- require current SaaS user
- filter by `user_id`
- enforce account quota before creating accounts
- reject rows without `fakeid`
- avoid returning raw WeChat cookies/session credentials

## Account Contract

Client-facing monitored account shape:

- `id`
- `fakeid`
- `nickname`
- `alias`
- `serviceType`
- `avatar`
- `source`
- `syncEnabled`
- `lastSyncedAt`
- `createdAt`
- `updatedAt`

Import accepts the existing local manifest shape but validates only fields needed for SaaS monitoring. `fakeid` and nickname are required.

## Quota Behavior

- Account quota is enforced server-side.
- Duplicate imports should not consume quota for already-monitored `fakeid` records.
- If an import contains more valid new accounts than available quota, reject the import with a clear quota error rather than partially importing silently.

## Compatibility

- Existing local `/dashboard/account` remains IndexedDB-backed.
- Existing `SearchAccountDialog` can be reused or adapted, but SaaS persistence goes through `/api/saas/monitor/*`.
- Existing local account import/export behavior remains unchanged.

## Risks

- Current app identity UI is minimal. If no SaaS user exists, monitor APIs should return a clear 401 rather than falling back to local state.
- Existing account search depends on WeChat login. If WeChat session is expired, the add-account flow should surface the existing login path.
- `components/dashboard/NavMenus.vue` has unrelated pre-existing edits in the working tree; future implementation must avoid overwriting user changes.
