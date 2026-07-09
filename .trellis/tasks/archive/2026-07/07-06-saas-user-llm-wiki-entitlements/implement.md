# Implementation Plan

## Phase 1: Schema And Config

- Add `SAAS_ADMIN_EMAILS` to `.env.example` and `nuxt.config.ts` server runtime config.
- Add `userFeatureEntitlements` to `server/saas/db/schema.ts`.
- Generate a Drizzle migration for `user_feature_entitlements`.

## Phase 2: Entitlement Service

- Add `server/saas/entitlements/features.ts`:
  - `SAAS_FEATURES`
  - `SaasFeatureKey`
  - feature-key validation helper
- Add `server/saas/entitlements/permissions.ts`:
  - resolve `llm_wiki_export` effective permission
  - fallback to `canUseLlmWikiExport(plan)`
  - upsert explicit entitlement
- Add usage summary queries for admin list:
  - monitored accounts count
  - archived articles count
  - knowledge exports count

## Phase 3: Admin Auth

- Add `server/saas/auth/admin.ts`:
  - parse `SAAS_ADMIN_EMAILS`
  - `isSaasAdmin(user)`
  - `requireSaasAdmin(event)`
- Keep admin authorization server-side only.

## Phase 4: Admin APIs

- Add `server/api/saas/admin/users/index.get.ts`.
- Add `server/api/saas/admin/users/[id]/entitlements.patch.ts`.
- Validate request bodies with a small schema or explicit validation.
- Return clear `401`, `403`, `404`, and `400` errors.

## Phase 5: Export Enforcement

- Update `server/saas/exports/llm-wiki.ts` so `createLlmWikiExport()` resolves feature entitlement by `user.id` and `user.plan`.
- Keep `assertWithinQuota()` unchanged.
- Update the 403 status message to the clearer permission message.

## Phase 6: Client API And Admin Page

- Add `apis/saas-admin.ts` with typed client functions:
  - `listSaasUsers()`
  - `updateUserFeatureEntitlement()`
- Add `/pages/dashboard/saas-users.vue`.
- Add a dashboard nav entry for SaaS users/admin.
- Make the page handle loading, empty, unauthenticated, forbidden, and update-failed states.

## Phase 7: Export Page Error Copy

- Update `pages/dashboard/exports.vue` catch handling so `403` permission failures surface the server message directly.
- Preserve existing fallback message for quota/scope failures.

## Phase 8: Validation

- [x] Run formatter:
  - `./node_modules/.bin/biome check --write <task files>`
- [x] Run build:
  - `PUPPETEER_SKIP_DOWNLOAD=1 yarn build`
- [x] Run migration generation if schema changed:
  - likely `yarn db:generate` if available in the current package scripts, otherwise inspect existing Drizzle workflow and use the project-supported command.
- [ ] If a local MySQL `DATABASE_URL` is available:
  - `DATABASE_URL=mysql://wechat:wechat@127.0.0.1:13307/wechat_article_exporter yarn db:migrate`

Validation results:

- `yarn db:generate` generated `server/saas/db/migrations/0002_chief_terrax.sql`.
- Targeted Biome formatting passed for files changed by this task.
- `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` passed.
- Runtime preview check:
  - `GET /api/saas/admin/users` without `saas-session` returned `401 SaaS session required`.
  - `/dashboard/saas-users` returned the SPA HTML.
- Live MySQL migration was not run in this session.

## Manual Checks

- Non-admin SaaS session:
  - `GET /api/saas/admin/users` returns `403`.
- Admin SaaS session:
  - user list loads.
  - toggling `llm_wiki_export` creates or updates an entitlement row.
- Free user without explicit allow:
  - SaaS export create returns `403`.
- Free user with explicit allow:
  - SaaS export create reaches existing quota/scope/export logic.
- Pro user with explicit deny:
  - SaaS export create returns permission `403`.

## Risky Files

- `server/saas/db/schema.ts`
- `server/saas/exports/llm-wiki.ts`
- `server/saas/auth/session.ts` only if admin helper needs current-user behavior changes; avoid changing it if possible.
- `components/dashboard/NavMenus.vue`
- `pages/dashboard/exports.vue`

## Rollback Points

- Before migration generation: revert schema/config changes.
- After migration generation: disable the entitlement resolver and return export gating to plan-only behavior.
- After UI work: remove nav/page/API client without touching export behavior.
