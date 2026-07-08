# Implementation Plan

## Product Decision

Use user-outcome labels rather than internal SaaS labels:

- `SaaS 监控` -> `监控账号`
- `SaaS 归档` -> `文章归档`
- `SaaS 导出` -> `LLM Wiki 导出`
- `SaaS 用户` -> `权限管理`
- `文章下载` -> `批量文章下载`

## Task Breakdown

1. Model grouped sidebar navigation in `components/dashboard/NavMenus.vue`.
   - Add a section shape with `title`, optional `tags`, and `items`.
   - Keep existing `NavItem` fields for route rendering.

2. Render section headers.
   - Show `云端知识库` with a single `Beta` badge.
   - Show `本地下载`.
   - Show `管理`.

3. Keep hidden entries hidden.
   - Keep `公共代理` and `API` in the model if useful, but filter them out of visible rendering.

4. Preserve existing active-link behavior.
   - Active route comparison remains `$route.path === item.href`.
   - Existing icon rendering remains Nuxt UI / Iconify Lucide style.

5. Sync page copy for the renamed admin area.
   - Update `/dashboard/saas-users` page title and admin-denied/empty/error copy to match `权限管理`.

6. Validate.
   - Run targeted formatter for `components/dashboard/NavMenus.vue`.
   - Run build if practical in the current environment.

## Validation Results

- `./node_modules/.bin/biome check --write components/dashboard/NavMenus.vue ...` passed and formatted `components/dashboard/NavMenus.vue`.
- `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` passed.
- Browser smoke check against `http://127.0.0.1:3000/dashboard/saas-users` confirmed grouped sidebar labels render correctly.

## Out Of Scope

- Hiding the admin nav based on live admin status.
- Changing `/dashboard/saas-users` authorization behavior.
- Changing route names or adding redirects.
- Redesigning mobile navigation.
