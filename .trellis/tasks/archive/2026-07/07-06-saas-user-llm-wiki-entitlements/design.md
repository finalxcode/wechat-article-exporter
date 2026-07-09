# Design

## Scope

This task adds a narrow admin-managed entitlement layer for hosted SaaS LLM Wiki export. It does not replace the plan quota system; it adds a per-user override that is specific to feature availability.

## Evidence

- `PRD.md` requires private beta manual entitlement and server-side quota enforcement.
- `server/saas/quota/policy.ts` currently owns plan quota policy.
- `server/saas/exports/llm-wiki.ts` currently blocks export creation by calling `canUseLlmWikiExport(user.plan)`.
- `server/saas/db/schema.ts` has user-owned SaaS tables and direct `user_id` ownership, but no per-feature entitlement table.
- `server/saas/auth/session.ts` resolves the current SaaS user from the `saas-session` cookie.
- There is no existing admin role system.

## Architecture

Add a server-only entitlement module under `server/saas/entitlements/`.

Responsibilities:

- Define supported feature keys.
- Resolve effective feature permission for a user.
- Upsert explicit feature entitlement records.
- Return admin-facing user summaries.

Keep plan quota policy in `server/saas/quota/policy.ts`. The entitlement module can call plan fallback functions, but quota policy should not need to know about database state.

## Database

Add a new table:

`user_feature_entitlements`

- `id` varchar(36) primary key
- `user_id` varchar(36) not null, foreign key to `users.id`, cascade delete
- `feature_key` varchar(64) not null
- `enabled` boolean not null
- `reason` text nullable
- `granted_by` varchar(36) nullable
- `expires_at` timestamp nullable
- `created_at` timestamp not null
- `updated_at` timestamp not null

Indexes:

- unique `(user_id, feature_key)`
- index `(feature_key, enabled)`

MVP supported feature:

- `llm_wiki_export`

`expires_at` is stored now for future manual grants, but automatic expiry enforcement can be limited to read-time checks in this task.

## Permission Resolution

Effective permission for `llm_wiki_export`:

1. If an explicit entitlement exists for `(user_id, llm_wiki_export)` and is not expired, return `enabled`.
2. If an explicit entitlement exists but is expired, ignore it for effective permission and fall back to plan.
3. If no explicit entitlement controls the feature, fall back to `canUseLlmWikiExport(user.plan)`.

Return metadata for admin/UI:

- `allowed`
- `source`: `explicit_allow`, `explicit_deny`, `plan`, or `expired`
- `planAllowed`
- `explicitEnabled`
- `expiresAt`

## Admin Gate

MVP admin access should use server-only config:

- Add `SAAS_ADMIN_EMAILS` to runtime config and `.env.example`.
- `requireSaasAdmin(event)` calls `requireCurrentSaasUser(event)` and checks whether `user.email` is in the configured allow-list.
- Use exact lower-cased email matching.

Reasoning:

- The current schema has no role field.
- This avoids a wider identity migration.
- It is acceptable for private beta operations.
- User confirmed this approach during planning.

Future migration path:

- Add `users.role` or `user_roles` later.
- Update `requireSaasAdmin` internals without changing admin API callers.

## API Contracts

### `GET /api/saas/admin/users`

Requires admin session.

Response:

```typescript
{
  users: Array<{
    id: string;
    email: string;
    status: string;
    plan: string;
    entitlementStatus: string;
    createdAt: string;
    updatedAt: string;
    llmWikiExport: {
      allowed: boolean;
      source: string;
      planAllowed: boolean;
      explicitEnabled: boolean | null;
      expiresAt: string | null;
    };
    usage: {
      monitoredAccounts: number;
      archivedArticles: number;
      exports: number;
    };
  }>;
}
```

### `PATCH /api/saas/admin/users/:id/entitlements`

Requires admin session.

Request:

```typescript
{
  featureKey: "llm_wiki_export";
  enabled: boolean;
  reason?: string;
  expiresAt?: string | null;
}
```

Response returns the updated effective entitlement summary for the user.

Validation:

- Reject unsupported `featureKey`.
- Reject invalid `expiresAt`.
- Return `404` if target user does not exist.
- Return `401` without SaaS session.
- Return `403` with non-admin SaaS session.

## Export Flow Change

Change `createLlmWikiExport(user, scope)` to use the entitlement resolver instead of directly calling `canUseLlmWikiExport(user.plan)`.

The daily export quota check remains plan-based:

- A `free` user explicitly allowed to use LLM Wiki export can still only use the `free.dailyExportJobs` quota unless the plan is changed separately.

Recommended user-facing error:

- Status: `403`
- Message: `当前账号未开通 LLM Wiki 导出权限，请联系管理员开通`

## Frontend

Add an admin dashboard page, for example `/dashboard/saas-users`.

UI shape:

- Dense table layout matching existing dashboard pages.
- Columns: email, plan, account status, entitlement status, effective LLM Wiki export state, usage counts, created time, operation.
- Operation: toggle button or switch for LLM Wiki export.
- Refresh action.
- Handle unauthenticated/admin-denied states explicitly.

Navigation:

- Add an admin entry in `components/dashboard/NavMenus.vue`.
- It can be visible by default and rely on the server-side 403 for real protection, or hidden after a small admin-status check. Server-side protection is required either way.

## Compatibility

- Existing local export code remains untouched.
- Existing hosted export list/download owner checks remain untouched.
- Existing `users.plan` remains the source for quota quantities.
- Existing `users.entitlementStatus` remains account-level status and is not overloaded for per-feature permissions.

## Risks

- Admin email allow-list must match the email identity actually used by the operator. WeChat QR-created users use synthetic `wechat+...@wechat.local` emails, which are awkward but workable.
- If the admin nav is visible to non-admin users, the page must render a clean 403/permission state.
- Explicit deny for `pro` users is powerful; use clear source labels in the admin UI to avoid confusing plan vs override behavior.

## Rollback

- Revert export creation to `canUseLlmWikiExport(user.plan)`.
- Keep the migration table unused if rollback happens after migration; it does not affect existing tables unless the resolver is called.
