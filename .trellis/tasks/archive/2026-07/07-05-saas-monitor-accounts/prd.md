# SaaS Monitor Accounts

## Goal

Implement the independent SaaS monitor-account area where users subscribe to public accounts for daily hosted archiving.

## Requirements

- Parent task: `07-04-saas-llm-wiki-mvp`.
- Depends on: `07-05-saas-foundation`.
- Add a separate SaaS dashboard route/section, expected as `/dashboard/monitor`.
- Do not use existing local `/dashboard/account` as the SaaS source of truth.
- Support account subscription through WeChat account search/add.
- Support batch import from the existing local account JSON/manifest style.
- Validate imported rows and reject records missing stable `fakeid`.
- Store monitored accounts with `user_id`, `fakeid`, nickname, alias, service type, avatar, source (`search` or `import`), sync enabled, and last synced timestamp where available.
- Enforce account quota server-side before creating monitored accounts.
- Show quota usage, sync enabled state, session health, and last sync status.
- Do not require arbitrary article URL parsing as a subscription path in this task.
- Keep local IndexedDB account management behavior unchanged.

## Acceptance Criteria

- [x] `/dashboard/monitor` or equivalent independent SaaS area exists.
- [x] User can add a monitored account through account search/add.
- [x] User can import an account manifest and create monitored accounts.
- [x] Imported accounts without `fakeid` are rejected with a clear error.
- [x] Account quota is enforced server-side.
- [x] Monitored account records are bound to `user_id`.
- [x] Existing `/dashboard/account` local workflow still works and is not treated as hosted SaaS state.

## Notes

- This task prepares the account set used by the daily sync worker.
- `yarn build` passed and a production preview confirmed `/api/saas/monitor/accounts` returns 401 when no SaaS session is present.
- Full create/import/toggle/delete DB-path verification needs a configured MySQL `DATABASE_URL` and a valid SaaS app session.
