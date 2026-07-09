# File-Backed Trellis: SaaS Archive Local Resource Preview Handoff

Generated: 2026-07-06
Repository: `/Users/frank/work/wechat-article-exporter`
Task: `.trellis/tasks/07-06-saas-archive-local-resource-preview/task.json`

## File Inventory

| File / Source | Why It Matters | Read Status |
|---|---|---|
| `.trellis/tasks/07-06-saas-archive-local-resource-preview/prd.md` | Defines acceptance criteria for local resource archive previews. | read |
| `.trellis/tasks/07-06-saas-archive-local-resource-preview/design.md` | Defines target server flow, manifest shape, endpoint, security rules, and rollout. | read |
| `.trellis/tasks/07-06-saas-archive-local-resource-preview/implement.md` | Defines implementation checklist and validation gates. | read |
| `.trellis/tasks/07-06-saas-archive-local-resource-preview/task.json` | Current Trellis task metadata; status is `in_progress`. | read |
| `.trellis/spec/frontend/saas-session.md` | Updated SaaS archive/session spec; includes local resource endpoint and validation notes. | partially read via search |
| `server/saas/archive/resources.ts` | Resource extraction, download, manifest writing, and HTML rewriting implementation. | partially read via search |
| `server/api/saas/archive/[id]/resources/[resourceId].get.ts` | Authenticated local archive resource endpoint. | partially read via search |
| `server/saas/sync/archive.ts` | Integrates resource localization into new archive sync. | partially read via search |
| `server/saas/archive/localize-existing.ts` | Backfill script for existing archived articles. | partially read via search |
| `server/saas/sync/service.ts` | Passes WeChat session/cookie context into archive sync. | partially read via prior session context |
| `docker-compose.yml` | Compose runtime includes app, mysql, migrate, `SAAS_ARTIFACT_BASE`, and persistent app data. | partially read via search |
| `package.json` | Adds `saas:archive:localize-resources`. | partially read via search |
| Docker Compose runtime | Confirms app/mysql/migrate state and artifact data in volume. | checked |
| `git status --short` | Shows work is not committed and includes many SaaS-related untracked/modified files. | checked |

## Trunk

- Objective: Make SaaS archive previews durable and visually faithful by storing article image resources locally and rewriting archived preview HTML to authenticated local resource URLs.
- Success criteria:
  - New SaaS sync archives write `resources.json` manifests and local image assets under `SAAS_ARTIFACT_BASE`.
  - Preview HTML uses `/api/saas/archive/:id/resources/:resourceId` for downloaded images.
  - Resource endpoint enforces current SaaS user ownership.
  - Existing archives can be backfilled.
  - Docker Compose still starts app + MySQL + migration successfully.
- Constraints from files:
  - Keep `/dashboard/archive` iframe preview.
  - Do not iframe live WeChat as source of truth.
  - Do not store image blobs in MySQL.
  - Do not expose artifact storage keys directly to browsers.
  - Failed resource downloads must not fail the article archive.
  - All resource reads must enforce `requireCurrentSaasUser()`.
- User-stated intent:
  - Fix archive preview image/format issues by storing image URLs/resources locally rather than depending on live WeChat rendering.
  - Preserve task progress so the next session can continue from this point.

## Evidence Map

| Evidence ID | Source | Fact / Finding | Type | Implication |
|---|---|---|---|---|
| E1 | `prd.md` | Requires local image extraction, artifact storage, manifest persistence, and authenticated resource reads. | fact | Server-side localization and endpoint are required. |
| E2 | `design.md` | Existing schema already has `article_contents.resource_manifest_storage_key`. | fact | No new DB column was needed for manifest pointer. |
| E3 | `design.md` | Preview must use `/api/saas/archive/:id/resources/:resourceId`, not raw storage keys. | fact | Endpoint lookup must go through manifest and ownership checks. |
| E4 | `server/saas/archive/resources.ts` | `localizeArchiveResources` exists and rewrites downloaded image URLs to `/api/saas/archive/${articleId}/resources/${id}`. | fact | Main localization helper is implemented. |
| E5 | `server/api/saas/archive/[id]/resources/[resourceId].get.ts` | Resource endpoint reads manifest and resolves `resourceId` through it. | fact | Browser does not receive arbitrary artifact storage paths. |
| E6 | `server/saas/sync/archive.ts` | New sync flow calls `localizeArchiveResources` and persists `resourceManifestStorageKey`. | fact | New archives should get localized resources. |
| E7 | `server/saas/archive/localize-existing.ts` | Backfill script exists and updates rows with missing manifest keys. | fact | Existing archives have a repair path. |
| E8 | `package.json` | Script `saas:archive:localize-resources` exists. | fact | Backfill can be rerun through Yarn in the migrate/runtime image. |
| E9 | `docker-compose.yml` | Compose sets `SAAS_ARTIFACT_BASE=/app/.data/saas` for app/migrate and mounts persistent `app-data`. | fact | Artifact files survive container restarts. |
| E10 | Docker Compose `ps` | app is `Up`, mysql is `healthy`, migrate exited `0`; app listens on `0.0.0.0:3000`. | fact | Current local Docker runtime is running. |
| E11 | MySQL query | `article_contents`: `total=18`, `with_manifest=18`. | fact | Local backfill/resource localization succeeded for current archived dataset. |
| E12 | Docker volume file listing | `/app/.data/saas/archives/...` contains `raw.html`, `article.html`, `resources.json`, and `assets/img_*`. | fact | Local artifact files exist in app data volume. |
| E13 | `git status --short` | Many SaaS files are modified/untracked; task is not committed. | fact | Next session must inspect diff and avoid reverting unrelated changes. |
| E14 | Prior validation context | `PUPPETEER_SKIP_DOWNLOAD=1 yarn build`, Docker build/up, backfill, resource 401, and rewritten HTML sample were previously confirmed. | fact from session context | Still needs final formal Trellis check/update/commit flow before finish. |

## Trellis

| Node | Status | Decision / Question / Task | Evidence | Depends On |
|---|---|---|---|---|
| T0 | open | Finish `saas-archive-local-resource-preview` Trellis task. | E1-E14 | none |
| T1 | decided | Store image blobs under `SAAS_ARTIFACT_BASE`, not MySQL. | E1, E9, E12 | none |
| T2 | decided | Use authenticated local resource endpoint for preview images. | E3, E5 | T1 |
| T3 | decided | Keep iframe preview and rewrite archived HTML, not live WeChat iframe. | E1, E3, E4 | T1 |
| T4 | decided | Use existing `resource_manifest_storage_key` column for manifest pointer. | E2, E6, E11 | none |
| T5 | decided | Add rerunnable backfill command for existing archives. | E7, E8, E11 | T1 |
| T6 | risky | Final UI visual check in `/dashboard/archive` may still need manual browser confirmation after latest container start. | E10, E12, E14 | T0 |
| T7 | open | Run final check/update-spec/commit/finish workflow. | E13, E14 | T6 |

## Branches

### B1. Archive Resource Localization

- File-backed finding: `server/saas/archive/resources.ts` implements extraction, allowed-host download, artifact writes, manifest generation, and HTML rewriting.
- Recommendation: Before committing, inspect the helper diff for SSRF guard, timeout/size guard, and failure fallback behavior.
- Decision: Keep this server-side; do not depend on live WeChat iframe for archive preview.
- Risks:
  - Need final review that resource download failures are represented in manifest without failing article archive.
  - Need final review that only intended WeChat/CDN hosts are allowlisted.
- Leaves:
  - Review helper implementation against `design.md` Security section.
  - Confirm `article.html` contains local resource URLs for at least one archived article.

### B2. Authenticated Resource Serving

- File-backed finding: `server/api/saas/archive/[id]/resources/[resourceId].get.ts` resolves resources through manifest, not arbitrary storage keys.
- Recommendation: Keep ownership check mandatory through SaaS user/session path.
- Decision: Resource endpoint is the only browser-facing resource access path.
- Risks:
  - Need final check of 401/404 behavior and cache headers.
- Leaves:
  - Re-run unauthenticated request check if doing final QA.
  - Optionally check one authenticated image request in browser.

### B3. Existing Archive Backfill

- File-backed finding: `server/saas/archive/localize-existing.ts` exists and Docker data shows 18/18 content rows with manifests.
- Recommendation: Keep script idempotent and document that it can be rerun after deploy.
- Decision: Backfill is a runtime command, not a client action.
- Risks:
  - Current local verification used existing Docker data; production rollout still needs operator command.
- Leaves:
  - Mention command in final notes or README if deployment docs are updated.

### B4. Trellis Workflow Completion

- File-backed finding: `task.json` status is still `in_progress`, and git status has many modified/untracked files.
- Recommendation: Next session should run final `trellis-check`, update spec if needed, then commit focused changes.
- Decision: Do not mark task complete from this handoff alone.
- Risks:
  - There are many prior SaaS task files in the worktree, so commit staging must be deliberate.
- Leaves:
  - Review diff.
  - Stage only intended files for this task or a coherent SaaS checkpoint.
  - Run finish workflow.

## Leaves

| Task | Acceptance Check | Evidence | Depends On |
|---|---|---|---|
| Inspect local resource implementation diff | Helper extracts and rewrites images, guards fetches, records failures, writes manifest. | E4 | T0 |
| Inspect resource endpoint diff | Endpoint requires SaaS user, article ownership, manifest lookup, private response. | E5 | T2 |
| Confirm Docker runtime still healthy | `docker compose --env-file .env.docker.example ps -a` shows app up, MySQL healthy, migrate exited 0. | E10 | T0 |
| Confirm DB manifest coverage | `article_contents` shows `total=18`, `with_manifest=18`. | E11 | T5 |
| Confirm artifact files exist | Volume listing shows `resources.json`, `article.html`, and `assets/img_*`. | E12 | T1 |
| Run final build/check if continuing | `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` should pass again before commit if files changed since prior validation. | E14 | T7 |
| Update Trellis task status | Mark done only after final check/commit/finish. | E13 | T7 |

## Open File Questions

1. Should the final commit include only `07-06-saas-archive-local-resource-preview` files, or also earlier untracked SaaS foundation/archive files still present in the worktree?
   Recommended answer: inspect `git status --short` and stage a coherent set; avoid accidentally mixing unrelated historical task artifacts.
   Evidence: E13
   Why now: commit scope controls whether `/trellis:finish-work` can accurately close this task.

2. Is final manual browser verification required before marking complete?
   Recommended answer: yes, open `/dashboard/archive` and verify at least one preview image request uses `/api/saas/archive/.../resources/...`.
   Evidence: E3, E10, E12, E14
   Why now: this is the strongest end-to-end confirmation of the user-visible issue.

## Contradictions

- The `handoff` skill says to save handoff documents to the OS temporary directory, while the updated `grill-trellis-with-file` skill says Trellis handoffs should be saved to the active task docs when available.
  Recommended resolution: keep this file as the durable Trellis task handoff and save a temporary copy for generic handoff compatibility.

## Pruned Options

- Live WeChat iframe preview: pruned because the PRD explicitly says not to iframe the live WeChat article as source of truth.
- MySQL image blob storage: pruned because the PRD and design require binary resources under `SAAS_ARTIFACT_BASE`.
- Browser-visible storage keys: pruned because the API design requires manifest-based `resourceId` lookup and authenticated ownership checks.

## Current Validation Evidence

- Docker Compose state:
  - `app`: running, exposed at `0.0.0.0:3000`.
  - `mysql`: healthy.
  - `migrate`: exited `0`.
- App logs:
  - `Listening on http://0.0.0.0:3000`.
- MySQL article content state:
  - `total=18`
  - `with_manifest=18`
- Artifact state:
  - `/app/.data/saas/archives/.../raw.html`
  - `/app/.data/saas/archives/.../article.html`
  - `/app/.data/saas/archives/.../resources.json`
  - `/app/.data/saas/archives/.../assets/img_*`
- Prior session validation captured in context:
  - `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` passed.
  - Docker Compose build/up passed.
  - Backfill processed current archive set successfully.
  - Unauthenticated resource endpoint returned `401`.
  - Rewritten HTML sample contained `/api/saas/archive/.../resources/...`.

## Dirty / Uncommitted Files Relevant To Next Session

`git status --short` currently shows many modified/untracked files. Relevant groups include:

- Docker/deploy:
  - `Dockerfile`
  - `docker-compose.yml`
  - `.env.docker.example`
  - `.env.example`
  - `.gitignore`
  - `README.md`
  - `package.json`
  - `yarn.lock`
- SaaS frontend/API:
  - `pages/dashboard/archive.vue`
  - `pages/dashboard/monitor.vue`
  - `pages/dashboard/account.vue`
  - `apis/saas-archive.ts`
  - `apis/saas-exports.ts`
  - `apis/saas-monitor.ts`
  - `server/api/saas/archive/`
  - `server/api/saas/exports/`
  - `server/api/saas/monitor/`
  - `server/api/saas/auth/wechat.post.ts`
- SaaS backend:
  - `server/saas/`
  - `drizzle.config.ts`
- Trellis/spec docs:
  - `.trellis/spec/frontend/saas-session.md`
  - `.trellis/tasks/07-06-saas-archive-local-resource-preview/`
  - earlier SaaS task directories under `.trellis/tasks/07-05-*` and `.trellis/tasks/07-04-saas-llm-wiki-mvp/`

Do not revert unrelated changes. Inspect diffs before staging.

## Suggested Skills Or Commands For Next Session

Suggested skills:

- `trellis-continue`: resume the active task from Trellis docs.
- `trellis-check`: perform final task check before marking complete.
- `trellis-update-spec`: update specs if final implementation changed the contract.
- `verification-before-completion`: verify build/runtime/manual checks before final response.
- `handoff`: use again if stopping before commit/finish.

Useful commands:

```bash
git status --short
PUPPETEER_SKIP_DOWNLOAD=1 yarn build
MYSQL_PASSWORD=wechat MYSQL_ROOT_PASSWORD=wechat_root docker compose --env-file .env.docker.example ps -a
MYSQL_PASSWORD=wechat MYSQL_ROOT_PASSWORD=wechat_root docker compose --env-file .env.docker.example logs --no-color app --tail=40
MYSQL_PASSWORD=wechat MYSQL_ROOT_PASSWORD=wechat_root docker compose --env-file .env.docker.example exec -T mysql mysql -uwechat -pwechat wechat_article_exporter -e 'SELECT COUNT(*) AS total, SUM(resource_manifest_storage_key IS NOT NULL) AS with_manifest FROM article_contents;'
```

## Next Move

Resume with final QA and landing:

1. Read this handoff plus `prd.md`, `design.md`, and `implement.md`.
2. Inspect the diff for resource localization, resource endpoint, backfill, Docker env, and spec updates.
3. Run final build/runtime checks.
4. Manually verify `/dashboard/archive` preview images are loaded from `/api/saas/archive/:id/resources/:resourceId`.
5. Run/update Trellis check/spec artifacts.
6. Commit the intended changes or explicitly report any remaining blockers.

Next-session prompt:

```text
Continue the Trellis task `07-06-saas-archive-local-resource-preview`. Read `.trellis/tasks/07-06-saas-archive-local-resource-preview/handoff.md`, then finish final QA, update Trellis/specs if needed, and prepare the commit without reverting unrelated work.
```
