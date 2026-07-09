# Hook / Composable Guidelines

This project uses Vue composables under `composables/`, not React hooks. Composables should wrap reusable stateful behavior or workflow services; route-specific orchestration stays in page components.

## Existing Composable Families

| Composable | Responsibility |
|---|---|
| `usePreferences.ts` | Persistent user preferences in localStorage with VueUse serializers. |
| `useDownloader.ts` | Article content/metadata/comment/fakeid download orchestration around `Downloader`. |
| `useExporter.ts` | Export orchestration around `Exporter`. |
| `useBatchDownload.ts` | Batch download workflow state. |
| `useLoginAccount.ts`, `useLoginCheck.ts`, `useAuthKeyCheck.ts` | WeChat auth and login state helpers. |
| `toast.ts` | Toast wrapper used by downloader/exporter workflows. |
| `useAccountEventBus.ts` | Cross-component account refresh/event signaling. |
| `useSyncDeadline.ts` | Timing/deadline helper for sync flows. |

## When To Create A Composable

Create a composable when at least one is true:

- The same stateful workflow is used in multiple pages/components.
- The workflow wraps a long-lived object with cleanup requirements, such as `Downloader`.
- The logic has a stable domain boundary, such as preferences, auth checks, or export orchestration.
- It provides a clear reactive API to page components.

Do not create a composable for one page's filters, table selection, modal booleans, or simple CRUD calls. Keep those in the page.

## Shape Of A Composable

- Name the file `useThing.ts`.
- Export a default function when following existing composables.
- Return refs/functions as a plain object.
- Keep callback options typed with an exported interface when consumers need to hook into workflow events.
- Clean up long-lived worker/downloader objects in `finally` blocks or explicit cleanup functions.

Reference:

- `composables/useDownloader.ts` exports `DownloadArticleOptions`, owns a `Downloader | null`, and returns workflow functions plus reactive counters.
- `composables/usePreferences.ts` returns `useLocalStorage<Preferences>('preferences', defaultOptions, ...)`.

## Data Fetching

SaaS pages generally fetch server data directly from page-level functions through typed `apis/saas-*.ts` wrappers. Do not introduce a client cache library for one-off CRUD pages.

Pattern:

```typescript
async function refresh() {
  loading.value = true;
  try {
    const data = await getMonitorAccounts();
    accounts.value = data.accounts;
  } finally {
    loading.value = false;
  }
}
```

Use composables for reusable workflows, not for every `$fetch`.

## Persistent Client State

Use VueUse `useLocalStorage` for settings that must survive reloads. Provide defaults and `mergeDefaults: true` so new preference fields do not break existing users.

Reference:

```typescript
return useLocalStorage<Preferences>('preferences', defaultOptions, {
  serializer: StorageSerializers.object,
  mergeDefaults: true,
});
```

## Error Handling

- Composables that perform user-visible operations should surface errors through toast helpers or return status for page-level handling.
- SaaS auth errors are page-specific because the page decides whether to show login UI, clear records, or retry bootstrap.
- Avoid throwing raw `$fetch` errors from composables unless callers have a clear recovery path.

## Common Mistakes

- Do not store page-only filter state in a global composable.
- Do not create another persistence key for credentials/preferences if an existing composable owns that key.
- Do not leave Downloader/Exporter instances alive after an operation finishes. Existing patterns call cleanup in `finally`.
- Do not read legacy localStorage keys directly when `usePreferences()` or credentials composables already define the contract.
