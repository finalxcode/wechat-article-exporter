# Type Safety

The project uses TypeScript in Vue SFCs, API client wrappers, shared utilities, Nitro handlers, Drizzle schema, and Dexie stores. Prefer explicit domain interfaces at module boundaries and runtime validation where external input enters.

## Type Organization

| Location | Type Ownership |
|---|---|
| `types/` | App-wide browser/domain types shared by multiple frontend areas. |
| `types/preferences.ts` | Preferences shape consumed by `usePreferences()`. |
| `store/v2/*.ts` | Dexie table record types. |
| `apis/*.ts` | Client DTOs returned by Nitro endpoints. |
| `server/saas/db/schema.ts` | Database table definitions and inferred server-side row shapes. |
| `server/saas/*` | Server domain option/result types close to the domain service. |
| Vue SFC `<script setup>` | Local interfaces for page/component-only options and view models. |

Keep types near their owner. Only promote a type to `types/` when multiple domains import it.

## API Client Types

SaaS API clients should define request/response DTOs in `apis/saas-*.ts` and call `request<T>()`.

Reference:

```typescript
export interface ArchiveSearchResponse {
  articles: ArchivedArticle[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
}

export async function searchArchivedArticles(params: ArchiveSearchParams) {
  return await request<ArchiveSearchResponse>('/api/saas/archive', {
    query: params,
  });
}
```

Page components should import these DTOs instead of re-declaring response shapes.

## Component Types

- Use local interfaces for component-only data structures (`NavItem`, `NavSection` in `NavMenus.vue`).
- Use `defineProps<...>()` and `withDefaults()` for typed props.
- For template refs to components, use `ref<typeof Component | null>(null)` when calling component methods.
- For DOM refs, use the exact DOM type, such as `ref<HTMLInputElement | null>(null)`.

## Runtime Validation

TypeScript types do not validate external input. Validate at boundaries:

- File import JSON: parse in the page and handle parse/API errors with user-facing toasts (`pages/dashboard/monitor.vue`).
- SaaS route params/body: validate in Nitro route handlers or server services before DB writes.
- Admin feature inputs: reject unsupported `featureKey`, invalid dates, missing users, and non-admin sessions.
- HTML/resource inputs from WeChat: normalize/validate on the server before archiving or exporting.

Use `zod` when a reusable or complex runtime schema is useful. Simpler route-level guards are acceptable for small payloads, but they must return clear `400`/`403`/`404` errors.

## Error Typing

Existing UI code often catches `$fetch` errors as `any` so it can inspect `statusCode`, `status`, `statusMessage`, and `message`. If you replace this, preserve the same fields.

Pattern:

```typescript
function isSaasAuthError(error: any) {
  return error?.statusCode === 401 || error?.status === 401;
}
```

When adding a shared helper, make it accept unknown/fetch-like errors without losing these properties.

## Allowed Type Assertions

Use assertions sparingly and only at narrow boundaries:

- DOM event targets: `const input = event.target as HTMLInputElement`.
- External library interop where the library cannot express the exact type.
- Parsed third-party data after explicit validation or defensive checks.

Avoid broad casts that hide shape uncertainty in API responses or DB rows.

## Common Mistakes

- Do not duplicate server response types in pages. Put DTOs in `apis/saas-*.ts`.
- Do not trust imported JSON or WeChat HTML because TypeScript compiled. Validate before using it.
- Do not use `unknown` response fields directly in templates. Convert to a known view shape or render conservatively.
- Do not use `@ts-ignore` unless it is an existing library limitation and a better type is not available. If adding one, include a short reason.
