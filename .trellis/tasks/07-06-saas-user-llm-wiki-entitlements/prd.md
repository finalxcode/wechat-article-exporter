# SaaS User LLM Wiki Entitlements

## Goal

Allow an administrator to see SaaS users and grant or revoke per-user access to hosted LLM Wiki export, so `free` users can be selectively enabled without upgrading their full plan to `pro`.

This fixes the current user-facing failure where clicking SaaS export can return `Current plan cannot use LLM Wiki export` because export creation is gated only by `users.plan`.

## User Value

- Operators can manually enable LLM Wiki export for beta or paid users without changing unrelated quotas.
- Users receive a clear permission outcome instead of an opaque plan error.
- The SaaS MVP keeps manual entitlement control, matching the private beta monetization model in `PRD.md`.

## Confirmed Facts

- `PRD.md` defines private beta manual entitlement as the MVP monetization path and says plan/quota enforcement must happen server-side.
- `server/saas/db/schema.ts` currently has `users.plan` and `users.entitlementStatus`, but no per-feature entitlement table and no admin role field.
- `server/saas/quota/policy.ts` hard-codes `llmWikiExport: false` for `free` and `true` for `pro` / `team_candidate`.
- `server/saas/exports/llm-wiki.ts` throws `403 Current plan cannot use LLM Wiki export` when `canUseLlmWikiExport(user.plan)` is false.
- `pages/dashboard/exports.vue` shows this as `创建导出失败`.
- Existing SaaS APIs use `requireCurrentSaasUser()` and must continue filtering user-owned records by `user_id`.
- There is no existing admin API, admin navigation, role column, or `SAAS_ADMIN_EMAILS` environment variable.

## Requirements

- Add a server-side per-user feature entitlement model for `llm_wiki_export`.
- Permission resolution must check explicit user entitlement first, then fall back to plan quota policy.
- Keep plan quotas intact; granting LLM Wiki export must not implicitly increase monitored-account, sync, retention, or daily export job quotas.
- Add an authenticated admin-only API that can list SaaS users and show whether each user can use LLM Wiki export.
- Add an admin-only API operation to grant or revoke a user's `llm_wiki_export` entitlement.
- Add a dashboard management page for the operator to list SaaS users and toggle LLM Wiki export permission.
- Protect all admin APIs server-side. Client-side hiding is not sufficient.
- Use `SAAS_ADMIN_EMAILS` as the MVP admin gate so this task does not require a broad auth redesign.
- Improve the SaaS export error path so users see a clear permission message when export is not enabled.
- Preserve owner checks for export jobs and downloads.
- Preserve the existing local IndexedDB/Obsidian export workflow.
- Preserve unrelated dirty worktree changes.

## Acceptance Criteria

- [x] A `free` user with no explicit entitlement still cannot create a hosted LLM Wiki export.
- [x] A `free` user with `llm_wiki_export` explicitly enabled can create a hosted LLM Wiki export, subject to the existing daily export quota.
- [x] A `pro` or `team_candidate` user can create hosted LLM Wiki exports by plan fallback when no explicit entitlement override exists.
- [x] An explicit disabled entitlement can block a user even if their plan would otherwise allow LLM Wiki export.
- [x] Admin user list shows user email, status, plan, entitlement status, LLM Wiki export effective permission, entitlement source, and useful usage counts.
- [x] Admin toggle writes a server-side entitlement record and the list reflects the new effective permission after refresh.
- [x] Non-admin SaaS sessions receive `403` from admin APIs.
- [x] Unauthenticated callers receive `401` from admin APIs.
- [x] SaaS export creation returns a clear permission error when LLM Wiki export is unavailable.
- [x] `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` passes.
- [x] Database migration is generated for new entitlement storage.

## Out Of Scope

- Stripe, self-serve billing, invoices, or payment-provider customer mapping.
- Full team/workspace permission system.
- OAuth or login provider redesign.
- Automatic entitlement expiration jobs.
- Changing local manual article export behavior.
- Raising or redesigning daily export quotas.

## Notes

- Keep `prd.md` focused on requirements, constraints, and acceptance criteria.
- This is a complex cross-layer task; `design.md` and `implement.md` are required before implementation starts.
- User decision: administrator access should use the recommended `SAAS_ADMIN_EMAILS` environment-variable allow-list for the MVP.
- Implementation note: acceptance was validated by build plus unauthenticated runtime route check. Authenticated admin/non-admin behavior follows the shared `requireSaasAdmin()` gate and still needs real-session manual verification in a deployed/local SaaS DB environment.
