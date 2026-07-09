# Handoff: SaaS User LLM Wiki Entitlements

## Current Status

- Repo: `/Users/frank/work/wechat-article-exporter`
- Active Trellis task: `.trellis/tasks/07-06-saas-user-llm-wiki-entitlements`
- Task status: `in_progress`
- Work is implemented and locally verified, but not committed.
- The active task now includes several follow-up fixes discovered during runtime QA:
  - per-user LLM Wiki export entitlement/admin UI
  - Docker app artifact-volume permissions
  - failed export jobs excluded from daily export quota
  - runtime admin env recovery after Docker rebuild

## Source Artifacts To Read First

- Task PRD: `.trellis/tasks/07-06-saas-user-llm-wiki-entitlements/prd.md`
- Technical design: `.trellis/tasks/07-06-saas-user-llm-wiki-entitlements/design.md`
- Implementation plan and validation notes: `.trellis/tasks/07-06-saas-user-llm-wiki-entitlements/implement.md`
- SaaS session/deploy spec: `.trellis/spec/frontend/saas-session.md`
- Main code paths:
  - `server/saas/entitlements/features.ts`
  - `server/saas/entitlements/permissions.ts`
  - `server/saas/auth/admin.ts`
  - `server/saas/exports/llm-wiki.ts`
  - `server/saas/db/schema.ts`
  - `server/saas/db/migrations/0002_chief_terrax.sql`
  - `server/api/saas/admin/users/index.get.ts`
  - `server/api/saas/admin/users/[id]/entitlements.patch.ts`
  - `apis/saas-admin.ts`
  - `pages/dashboard/saas-users.vue`
  - `pages/dashboard/exports.vue`
  - `components/dashboard/NavMenus.vue`
  - `docker-compose.yml`

## What Was Implemented

- Added per-user feature entitlement storage for `llm_wiki_export`.
- Added `SAAS_ADMIN_EMAILS` runtime config and admin gate.
- Added admin user listing and entitlement update APIs.
- Added `/dashboard/saas-users` page.
- Changed hosted LLM Wiki export creation to check explicit entitlement before plan fallback.
- Improved export permission error copy.
- Generated Drizzle migration for `user_feature_entitlements`.
- Added Docker Compose `app-data-permissions` service to fix named-volume ownership before the runtime `node` user starts.
- Changed daily export quota counting so `failed` jobs do not consume quota. This was needed after an `EACCES` storage failure created a failed export row that blocked retry for a `free` user.

## Runtime State Observed

- Local MySQL container: `wechat-article-exporter-mysql`
- App container: `wechat-article-exporter-app-1`
- SaaS user created by WeChat QR login exists in DB. The exact synthetic email is redacted here; query `users` / `app_sessions` if needed.
- The same SaaS user has an explicit `llm_wiki_export` entitlement enabled.
- `SAAS_ADMIN_EMAILS` was found empty after one Docker rebuild, causing `/dashboard/saas-users` to show a forbidden/admin-denied state while export still worked. The container was recreated with the correct admin allow-list value restored.
- Recommendation: persist `SAAS_ADMIN_EMAILS` in a local `.env` / deployment env, not only ad-hoc shell variables, or future `docker compose up --build` may drop admin status again.

## Validation Already Run

- `yarn db:generate` created `server/saas/db/migrations/0002_chief_terrax.sql`.
- Local migration was executed successfully with the local MySQL DSN.
- `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` passed after entitlement implementation.
- `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` passed again after changing quota counting.
- Targeted Biome checks were run for changed task files.
- Runtime checks:
  - `/dashboard/saas-users` returns SPA HTML.
  - `/dashboard/exports` returns SPA HTML.
  - unauthenticated `/api/saas/admin/users` returns `401 SaaS session required`.
  - `/app/.data/saas/exports` is writable by runtime `node` user.
  - Docker Compose config passes after adding `app-data-permissions`.

## Important Open Risks

- The workspace was dirty before this task. There are many pre-existing untracked SaaS MVP files and modified files. Do not assume all dirty paths belong to this task.
- `docker-compose.yml` currently has task changes plus prior SaaS compose work; commit grouping needs care.
- The app admin environment was restored by recreating the container with an env var. To make this durable, create/update an actual deployment env file or document the compose invocation.
- Browser-authenticated admin list behavior should be manually rechecked after refresh/re-login. The server-side cause of the screenshot was empty `SAAS_ADMIN_EMAILS`, which has been corrected in the running container.
- No full automated API test suite exists for SaaS admin/entitlements.

## Dirty Files Relevant To This Task

Likely current-task files:

- `.env.example`
- `nuxt.config.ts`
- `docker-compose.yml`
- `components/dashboard/NavMenus.vue`
- `pages/dashboard/exports.vue`
- `pages/dashboard/saas-users.vue`
- `apis/saas-admin.ts`
- `server/api/saas/admin/`
- `server/saas/auth/admin.ts`
- `server/saas/entitlements/`
- `server/saas/exports/llm-wiki.ts`
- `server/saas/db/schema.ts`
- `server/saas/db/migrations/0002_chief_terrax.sql`
- `server/saas/db/migrations/meta/0002_snapshot.json`
- `server/saas/db/migrations/meta/_journal.json`
- `.trellis/tasks/07-06-saas-user-llm-wiki-entitlements/`
- `.trellis/spec/frontend/saas-session.md`

Potentially related but pre-existing/needs inspection before staging:

- `server/saas/` broadly
- `server/api/saas/archive/`, `server/api/saas/exports/`, `server/api/saas/monitor/`
- `apis/saas-archive.ts`, `apis/saas-exports.ts`, `apis/saas-monitor.ts`
- `pages/dashboard/archive.vue`
- `LOCAL_MYSQL.md`, `PRD.md`, `drizzle.config.ts`, `.env.docker.example`

Known unrelated or pre-existing dirty paths include various archived Trellis task JSON files, tests, README/Dockerfile changes, and older dashboard/account/monitor edits. Re-check `git status --short` before any commit.

## Suggested Next Steps

1. Refresh `/dashboard/saas-users` in the browser after the container env restoration.
2. If still forbidden, inspect the browser `saas-session` cookie and query `app_sessions` joined to `users` to verify the current session maps to the same redacted WeChat synthetic email in `SAAS_ADMIN_EMAILS`.
3. Add durable env configuration for `SAAS_ADMIN_EMAILS`, preferably a local `.env` or deployment env file, with secrets redacted in docs.
4. Re-run:
   - `PUPPETEER_SKIP_DOWNLOAD=1 yarn build`
   - targeted `biome check --write` for task files if additional edits occur
   - `docker compose config --quiet` with required env values
5. Prepare a careful commit plan. Do not stage all dirty files blindly.
6. Continue Trellis Phase 3.4 commit flow, then archive/record session via Trellis finish work.

## Suggested Skills

- `trellis-continue` to resume the active Trellis task.
- `trellis-check` before committing, because the task spans DB, Docker, API, service, and frontend.
- `systematic-debugging` if the browser still shows admin forbidden or export failures.
- `grill-trellis-with-file` if a screenshot or specific file state needs evidence-backed diagnosis.
- `handoff` again if pausing before commit/archive.

## Resume Prompt

Continue the active Trellis task `.trellis/tasks/07-06-saas-user-llm-wiki-entitlements`. Read this handoff and the task artifacts, verify `/dashboard/saas-users` admin access after the restored `SAAS_ADMIN_EMAILS`, then finish validation and prepare a careful commit plan that excludes unrelated dirty work.
