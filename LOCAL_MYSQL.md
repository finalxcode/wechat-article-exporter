# Local MySQL

This project uses MySQL for the SaaS MVP database. The local development database runs through Docker Compose.

## Start

```bash
yarn db:up
```

The `db:*` scripts inject local-only MySQL and session defaults so these commands keep working without a Docker deployment `.env` file.

The local DSN is:

```bash
DATABASE_URL=mysql://wechat:wechat@127.0.0.1:13307/wechat_article_exporter
```

Copy that value into `.env` when running the SaaS database-backed flows locally.

For the full private Docker deployment, copy `.env.docker.example` to `.env` or pass it with `--env-file`:

```bash
cp .env.docker.example .env
docker compose up --build -d
```

The compose app container uses `mysql:3306` internally. The `127.0.0.1:13307` DSN is only for commands run from the host.

## Migrate

```bash
DATABASE_URL=mysql://wechat:wechat@127.0.0.1:13307/wechat_article_exporter yarn db:migrate
```

## Stop

```bash
yarn db:down
```

## Reset

This deletes the local MySQL volume and recreates an empty database.

```bash
yarn db:reset
DATABASE_URL=mysql://wechat:wechat@127.0.0.1:13307/wechat_article_exporter yarn db:migrate
```

## Notes

- MySQL is exposed on host port `13307` to avoid clashing with existing local MySQL or OrbStack services on `3306`.
- Inside Docker, MySQL still listens on the default container port `3306`.
- Credentials are for local development only.
