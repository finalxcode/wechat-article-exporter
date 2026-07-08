# Local MySQL Environment

## Goal

Provide a local MySQL environment for developing and validating the SaaS MVP database, migrations, monitor accounts, and sync worker flows.

## Requirements

- Add a local MySQL setup that can be started by developers on this machine.
- Prefer Docker Compose if the repository does not already define a database runtime.
- Use MySQL 8.x.
- Provide stable local credentials and database name for development.
- Align `DATABASE_URL` with the existing Drizzle/MySQL SaaS foundation.
- Keep credentials local-development only.
- Do not replace Nitro KV, IndexedDB, or existing local downloader flows.
- Do not require Supabase/Postgres.
- Do not start implementing unrelated SaaS features in this task.

## Acceptance Criteria

- [x] A local MySQL service can be started from the repository.
- [x] `.env.example` documents the local `DATABASE_URL`.
- [x] `yarn db:migrate` can run against the local MySQL database.
- [x] SaaS tables are created by Drizzle migrations.
- [x] Existing `yarn build` still passes.
- [x] Setup notes explain how to start, stop, and reset the local database.

## Proposed Implementation

- Add `docker-compose.yml` with a `mysql` service.
- Use a named Docker volume for persistence.
- Expose MySQL on `127.0.0.1:13307`.
- Suggested local DSN:
  - `mysql://wechat:wechat@127.0.0.1:13307/wechat_article_exporter`
- Add package scripts if useful:
  - `db:up`
  - `db:down`
  - `db:reset`

## Notes

- This is a dev-environment task, not a production deployment task.
- Port `3306` and `3307` were already occupied by local OrbStack/Docker port proxies, so this project uses host port `13307`.
- Verified with:
  - `yarn db:up`
  - `DATABASE_URL=mysql://wechat:wechat@127.0.0.1:13307/wechat_article_exporter yarn db:migrate`
  - `docker compose exec -T mysql mysql -uwechat -pwechat wechat_article_exporter -e 'SHOW TABLES;'`
  - `DATABASE_URL=mysql://wechat:wechat@127.0.0.1:13307/wechat_article_exporter yarn saas:sync:once`
  - `PUPPETEER_SKIP_DOWNLOAD=1 yarn build`
