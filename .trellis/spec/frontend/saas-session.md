# SaaS Session Boundary

> Hosted SaaS pages reuse the existing WeChat QR login flow to bootstrap SaaS app sessions.

---

## Scenario: WeChat Login Bootstraps SaaS Session

### 1. Scope / Trigger

- Trigger: Any dashboard feature under `/api/saas/*` that requires `requireCurrentSaasUser()`.
- Applies to hosted monitor/archive/export pages. Local IndexedDB downloader pages stay independent.

### 2. Signatures

- `POST /api/web/login/bizlogin`
  - Completes WeChat QR login.
  - Sets `auth-key` for WeChat proxy requests.
  - When SaaS DB/secrets are configured, also sets `saas-session`.
- `GET /api/saas/monitor/accounts`
  - Requires `saas-session`.
- `POST /api/saas/monitor/accounts`
  - Requires `saas-session`.

### 3. Contracts

- `auth-key` identifies the WeChat Official Account cookie jar in `CookieStore`.
- `saas-session` identifies the hosted SaaS app user in `app_sessions`.
- WeChat account identity should use `user_name` from the WeChat home page when available.
- SaaS beta user identity for QR login uses synthetic email:

```typescript
`wechat+${user_name}@wechat.local`
```

- `saas-session` cookie `Secure` flag must be based on the incoming request protocol, not `NODE_ENV`, so local production HTTP preview still works.

### 4. Validation & Error Matrix

| Condition | Behavior |
|-----------|----------|
| WeChat login succeeds, SaaS DB configured | Return normal login payload and set both `auth-key` and `saas-session` |
| WeChat login succeeds, SaaS bootstrap fails | Return normal login payload; log warning; SaaS pages still show login-required state |
| SaaS monitor API called without `saas-session` | Return `401 SaaS session required` |
| Hosted UI has no SaaS session | Disable add/import controls and open WeChat QR login from the unauthenticated banner |

### 5. Good/Base/Bad Cases

- Good: User scans WeChat QR once, then monitor add/import works without email login.
- Base: Existing local article/account workflows keep using `auth-key` only.
- Bad: A hosted page asks for a separate email login while the user is already WeChat-authenticated.

### 6. Tests Required

- Build/type validation for login and monitor pages.
- Manual/browser check with configured SaaS env:
  - scan QR login
  - verify response has `auth-key` and `saas-session`
  - refresh `/dashboard/monitor`
  - add a monitored account without seeing `SaaS session required`

### 7. Wrong vs Correct

#### Wrong

```vue
<!-- Do not create a separate SaaS identity prompt for monitor users. -->
<UInput placeholder="your@email.com" />
```

#### Correct

```vue
<UButton icon="i-lucide:qr-code" @click="openWechatLogin">
  扫码登录公众号
</UButton>
```

## Scenario: Docker Compose Private SaaS Deployment

### 1. Scope / Trigger

- Trigger: Infra deployment that runs hosted SaaS APIs locally through Docker Compose.
- Applies when `docker compose up --build` should start the app, MySQL, persistent storage, and Drizzle migrations together.

### 2. Signatures

- `docker compose up --build -d`
  - Starts `mysql`, runs `migrate`, then starts `app`.
- `docker compose run --rm migrate`
  - Runs `yarn db:migrate` against the compose MySQL service.
- `DATABASE_URL`
  - In app/migrate containers: `mysql://<user>:<password>@mysql:3306/<database>`.
  - On the host for local dev commands: `mysql://wechat:wechat@127.0.0.1:13307/wechat_article_exporter`.

### 3. Contracts

- Required compose env keys:
  - `MYSQL_PASSWORD`
  - `MYSQL_ROOT_PASSWORD`
  - `SESSION_SECRET`
  - `SESSION_ENCRYPTION_KEY`
- Optional/default compose env keys:
  - `MYSQL_DATABASE=wechat_article_exporter`
  - `MYSQL_USER=wechat`
  - `MYSQL_HOST=127.0.0.1`
  - `MYSQL_PORT=13307`
  - `APP_HOST=0.0.0.0`
  - `APP_PORT=3000`
- Runtime storage:
  - `mysql-data` persists MySQL data.
  - `app-data` mounts to `/app/.data`.
  - `NITRO_KV_BASE=/app/.data/kv`.
  - `SAAS_ARTIFACT_BASE=/app/.data/saas`.
- `app-data-permissions` must run after `migrate` and before `app` so named-volume directories under `/app/.data` are writable by the runtime `node` user.

### 4. Validation & Error Matrix

| Condition | Behavior |
|-----------|----------|
| Required compose env missing | Compose interpolation fails before container start |
| MySQL not healthy | `migrate` does not start |
| Migration fails | `app` does not start |
| `app-data` is owned by root after migration or prior one-off jobs | `app-data-permissions` creates/chowns `/app/.data/kv` and `/app/.data/saas` before `app` starts |
| App starts without SaaS DB URL | Invalid compose configuration; `DATABASE_URL` must point to `mysql:3306` |
| Session secret shorter than 16 chars | SaaS crypto/session helpers throw a clear secret-length error |
| Runtime cannot write export artifacts | Treat as a volume ownership regression; check `ls -ld /app/.data/saas` inside the app container |

### 5. Good/Base/Bad Cases

- Good: `docker compose --env-file .env.docker up --build -d` starts DB, applies migrations, and serves `/dashboard/monitor`.
- Base: `yarn db:up` still starts only MySQL for local development.
- Bad: Compose app uses `127.0.0.1:13307` inside the container; this points at the app container itself, not MySQL.
- Bad: The runtime `node` user tries to create `/app/.data/saas/exports` under a root-owned named volume and export jobs fail with `EACCES`.

### 6. Tests Required

- Build validation:
  - `PUPPETEER_SKIP_DOWNLOAD=1 yarn build`
  - `docker compose config`
  - `docker compose build migrate`
- Runtime validation when Docker is available:
  - `docker compose up --build -d mysql`
  - `docker compose run --rm migrate`
  - `docker compose up --build -d app`
  - `docker compose logs app-data-permissions`
  - `docker compose exec app sh -lc 'mkdir -p /app/.data/saas/exports/permission-check && rmdir /app/.data/saas/exports/permission-check'`
  - `docker compose exec mysql mysql -u<user> -p<password> <database> -e 'SHOW TABLES;'`

### 7. Wrong vs Correct

#### Wrong

```yaml
DATABASE_URL: mysql://wechat:wechat@127.0.0.1:13307/wechat_article_exporter
```

#### Correct

```yaml
DATABASE_URL: mysql://wechat:${MYSQL_PASSWORD}@mysql:3306/wechat_article_exporter
```

#### Wrong

```yaml
app:
  depends_on:
    migrate:
      condition: service_completed_successfully
```

#### Correct

```yaml
app-data-permissions:
  command: sh -c 'mkdir -p /app/.data/kv /app/.data/saas && chown -R 1000:1000 /app/.data'

app:
  depends_on:
    app-data-permissions:
      condition: service_completed_successfully
```

## Scenario: SaaS Archive Preserves Article Reading Preview

### 1. Scope / Trigger

- Trigger: User opens an archived article detail in `/dashboard/archive`.
- Applies to hosted SaaS archive articles whose sync job saved `article.html` and optional resource artifacts.
- Does not replace the text index used for archive keyword search.

### 2. Signatures

- `GET /api/saas/archive/:id`
  - Returns metadata, review fields, and artifact storage keys for an owned article.
- `GET /api/saas/archive/:id/html`
  - Requires `saas-session`.
  - Returns the archived normalized HTML artifact as `text/html`.

### 3. Contracts

- The archive detail panel should prefer HTML preview when `markdownStorageKey` points at the saved normalized HTML artifact.
- HTML preview must be rendered in an iframe, not injected into the dashboard document with `v-html`.
- The text preview remains available as a fallback and for copy/search-oriented reading.
- The HTML preview endpoint must verify article ownership through `requireCurrentSaasUser()` before reading artifacts.
- Article images should be localized into article-scoped artifacts when possible.
- MySQL should store metadata and `resource_manifest_storage_key`; image blobs stay in the artifact volume.
- Localized image URLs must go through authenticated SaaS resource endpoints, not raw storage keys.

### 4. Validation & Error Matrix

| Condition | Behavior |
|-----------|----------|
| Article has normalized HTML artifact | Detail panel defaults to the `原文` iframe preview |
| Article has no HTML artifact | `原文` control is disabled and text fallback is shown |
| HTML endpoint called without SaaS session | Return `401 SaaS session required` |
| HTML artifact is missing from storage | Return an error instead of exposing arbitrary paths |
| Article image downloaded successfully | Preview HTML references `/api/saas/archive/:id/resources/:resourceId` |
| Article image download fails | Preview keeps the original remote URL and manifest records the failure |
| Resource endpoint called without SaaS session | Return `401 SaaS session required` |

### 5. Good/Base/Bad Cases

- Good: User clicks an archived article and sees WeChat-style layout with images served from local SaaS artifacts where localization succeeded.
- Base: User can switch to `文本` to inspect normalized searchable text.
- Bad: Detail panel only renders `normalizedText`, causing image loss and collapsed article formatting.
- Bad: Preview depends only on WeChat remote image URLs, so old archives break when upstream resources disappear.

### 6. Tests Required

- Build/type validation:
  - `PUPPETEER_SKIP_DOWNLOAD=1 yarn build`
- Runtime validation:
  - `/dashboard/archive` loads after Docker rebuild.
  - Unauthenticated `GET /api/saas/archive/:id/html` returns 401.
  - Authenticated archive detail iframe requests `/api/saas/archive/:id/html`.
  - Backfill/localization creates `resources.json` and image assets under `SAAS_ARTIFACT_BASE`.
  - Unauthenticated `GET /api/saas/archive/:id/resources/:resourceId` returns 401.
  - Rewritten `article.html` contains `/api/saas/archive/:id/resources/:resourceId` for downloaded images.

### 7. Wrong vs Correct

#### Wrong

```vue
<p class="whitespace-pre-wrap">
  {{ selected.normalizedText }}
</p>
```

#### Correct

```vue
<iframe :src="`/api/saas/archive/${selected.id}/html`" />
```

## Scenario: SaaS Admin Feature Entitlements

### 1. Scope / Trigger

- Trigger: A hosted SaaS feature needs per-user manual enable/disable behavior that is narrower than plan changes.
- Applies to LLM Wiki export access for private beta users.
- Does not replace plan quota quantities such as daily export count, monitored-account limit, sync quota, or retention.

### 2. Signatures

- Environment:
  - `SAAS_ADMIN_EMAILS`: comma-separated exact email allow-list for MVP SaaS admins.
- DB:
  - `user_feature_entitlements.user_id`
  - `user_feature_entitlements.feature_key`
  - `user_feature_entitlements.enabled`
  - `user_feature_entitlements.reason`
  - `user_feature_entitlements.granted_by`
  - `user_feature_entitlements.expires_at`
- APIs:
  - `GET /api/saas/admin/users`
  - `PATCH /api/saas/admin/users/:id/entitlements`
- Feature key:
  - `llm_wiki_export`

### 3. Contracts

- Admin APIs must call `requireSaasAdmin(event)`, not only `requireCurrentSaasUser(event)`.
- `requireSaasAdmin(event)` resolves the SaaS session user, lowercases the user email, and checks it against `SAAS_ADMIN_EMAILS`.
- Effective feature permission is resolved in this order:
  - non-expired explicit entitlement record
  - expired entitlement marker plus plan fallback
  - plan quota fallback
- Explicit allow enables `llm_wiki_export` for a user whose plan does not allow it.
- Explicit deny disables `llm_wiki_export` for a user whose plan would otherwise allow it.
- Granting `llm_wiki_export` must not change daily export quota; quota remains plan-based.
- Daily export quota counts only active or successful export jobs: `pending`, `running`, and `completed`.
- Failed export jobs must not consume `dailyExportJobs`, because infrastructure failures such as artifact-volume `EACCES` should be retryable after the operator fixes the environment.
- Client pages consume admin DTOs. They must not duplicate feature-resolution rules.

### 4. Validation & Error Matrix

| Condition | Behavior |
|-----------|----------|
| No `saas-session` calls admin API | Return `401 SaaS session required` |
| Session user email not in `SAAS_ADMIN_EMAILS` | Return `403 SaaS admin access required` |
| Unsupported `featureKey` | Return `400 Unsupported featureKey` |
| Invalid `expiresAt` | Return `400 expiresAt must be a valid date` |
| Target user missing | Return `404 SaaS user not found` |
| User lacks LLM Wiki export permission | Export create returns `403 当前账号未开通 LLM Wiki 导出权限，请联系管理员开通` |
| Today's only export job failed | User can retry; failed job is excluded from daily quota count |
| Today's export job is pending, running, or completed | Job counts against `dailyExportJobs` |

### 5. Good/Base/Bad Cases

- Good: A `free` beta user gets explicit `llm_wiki_export` allow and can create export jobs within free daily export quota.
- Base: A `pro` user without explicit entitlement gets LLM Wiki export through plan fallback.
- Base: A failed export caused by a fixed server/storage issue can be retried the same day.
- Bad: The frontend checks `plan !== 'free'` and hides/shows export without server permission resolution.
- Bad: Admin UI writes `users.plan = 'pro'` just to enable LLM Wiki export, accidentally changing other quotas.
- Bad: Failed export rows are counted as daily usage and permanently block a free user from retrying after an operator fixes the underlying issue.

### 6. Tests Required

- Build/type validation:
  - `PUPPETEER_SKIP_DOWNLOAD=1 yarn build`
- Migration validation:
  - `yarn db:generate` creates a migration for `user_feature_entitlements`.
- Runtime/API validation:
  - Unauthenticated `GET /api/saas/admin/users` returns 401.
  - Non-admin session returns 403.
  - Admin can list users and toggle `llm_wiki_export`.
  - Free user with explicit allow reaches export creation and then existing quota/scope checks.
  - Pro user with explicit deny receives permission 403.

### 7. Wrong vs Correct

#### Wrong

```typescript
if (!canUseLlmWikiExport(user.plan)) {
  throw createError({ statusCode: 403 });
}
```

#### Correct

```typescript
await assertUserCanUseFeature(user, SAAS_FEATURES.llmWikiExport);
```
