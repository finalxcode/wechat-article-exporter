# Component Guidelines

Components are Vue 3 SFCs using `<script setup lang="ts">`, Nuxt UI, Tailwind utility classes, and route-local orchestration in dashboard pages. Prefer explicit, scan-friendly component state over abstract component factories.

## Component Structure

Use this order:

1. Imports.
2. Props / interfaces / emitted event types.
3. Composables and refs/reactive state.
4. Computed values.
5. Functions grouped by user workflow.
6. Lifecycle hooks.
7. Template.

Reference files:

- `pages/dashboard/archive.vue`: page-level state, filters, API calls, detail panel actions.
- `pages/dashboard/monitor.vue`: auth/session gating, file import, optimistic sync toggle.
- `components/dashboard/NavMenus.vue`: typed local navigation config plus template rendering.
- `components/base/PageHeader.vue`: small reusable component with `withDefaults(defineProps<...>())`.

## Page Components

Dashboard page components should own workflow orchestration:

- Set page title with `useHead({ title: ... })`.
- Use `BasePageHeader` to populate the dashboard title slot.
- Keep page state as refs/reactive objects in the page unless it is reused across pages.
- Route all reusable API calls through `apis/*` wrappers.
- Surface failures through `useToast()` with a user-facing title and fallback description.
- Use explicit loading booleans for user actions (`loading`, `saving`, `adding`, `importing`) instead of overloading one flag for unrelated operations.

Example pattern:

```typescript
const loading = ref(false);
const unauthenticated = ref(false);

async function refresh() {
  loading.value = true;
  try {
    const data = await getMonitorAccounts();
    accounts.value = data.accounts;
  } catch (error: any) {
    if (isSaasAuthError(error)) {
      unauthenticated.value = true;
      return;
    }
    toast.add({ color: 'rose', title: '加载监控账号失败', description: error?.statusMessage || error?.message });
  } finally {
    loading.value = false;
  }
}
```

## Props And Emits

- Define props with TypeScript object types or interfaces.
- Use `withDefaults()` only when defaults are meaningful at the component boundary.
- Keep emitted event names explicit and stable; page components usually pass callbacks through composables instead of emitting.

Reference:

- `components/base/PageHeader.vue` uses:

```typescript
withDefaults(
  defineProps<{
    title: string;
    subtitle?: string;
  }>(),
  { subtitle: '' }
);
```

## Dashboard Navigation

Dashboard sidebar entries in `components/dashboard/NavMenus.vue` should be grouped by user job, not by implementation or business-model terminology.

Current section convention:

- `云端知识库`: hosted monitoring, archive, and LLM Wiki export.
- `本地下载`: existing official-account and manual/local download tools.
- `管理`: operator/admin tools and settings.

Use outcome labels for visible menu items. Prefer `监控账号`, `文章归档`, and `LLM Wiki 导出` over `SaaS 监控`, `SaaS 归档`, and `SaaS 导出`.

When multiple items in a section share the same release state, place the badge on the section header instead of repeating it on every item. The hosted cloud section uses a single `Beta` badge. Item-level badges are still appropriate for exceptional access labels such as `Admin`.

## Styling Patterns

- Use Tailwind utility classes directly in templates.
- Use Nuxt UI components (`UButton`, `UInput`, `USelectMenu`, `UBadge`, `UTooltip`) for common controls.
- Use lucide/iconify names through Nuxt UI icon props (`i-lucide:search`, `i-lucide:archive`) rather than custom inline SVGs.
- Keep dashboard controls dense and utilitarian: compact headers, grid filters, tables, split detail panes.
- For fixed page shells, use stable height and overflow containers (`h-full`, `min-h-0`, `overflow-auto`) so dashboard panels do not push each other off-screen.

Reference:

- `pages/dashboard/archive.vue` uses a fixed filter header, scrollable table area, and fixed-width detail panel.
- `components/dashboard/NavMenus.vue` uses section headers plus compact `NuxtLink` rows.

## Accessibility And Interaction

- Icon-only buttons need tooltips when their meaning is not obvious.
- Hidden file inputs must be siblings of their trigger button, not nested inside the button. See `pages/dashboard/monitor.vue` and `quality-guidelines.md`.
- Use native controls for browser-supported input where practical, such as date filters in `archive.vue`.
- Avoid rendering raw article HTML into the dashboard DOM. Archived HTML preview belongs in an iframe served by an authenticated endpoint.

## Common Mistakes

- Do not use `.value` for top-level refs/computed refs inside Vue template expressions. Templates unwrap them automatically.
- Do not use generic cards inside cards for dashboard pages. Use full-width bands, tables, split panes, and repeated row/card items only where they represent actual records.
- Do not duplicate SaaS feature permission logic in UI components. Call server APIs and render the returned permission/result.
- Do not add broad explanatory copy inside operational screens. Let controls, labels, empty states, and errors carry the workflow.
