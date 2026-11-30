# TheGoodPlanner Backend

Node.js 24 + TypeScript + Fastify v5 API backend with PostgreSQL 17 (`pg` and `node-pg-migrate`).

## Prerequisites

- Node.js `>=24` and npm
- Docker with Docker Compose

## Quick start (fresh clone)

Run these commands from the repository root:

1. Create your local environment file from the template (PowerShell: `Copy-Item backend\.env.example backend\.env`):

   ```sh
   cp backend/.env.example backend/.env
   ```

2. Install backend dependencies:

   ```sh
   npm --prefix backend install
   ```

3. Start PostgreSQL 17 in Docker Compose and wait until it is healthy:

   ```sh
   docker compose -f backend/docker-compose.yml up -d --wait
   ```

4. Start the backend server:

   ```sh
   npm --prefix backend run dev
   ```

Verify the health endpoint (check DB connectivity with `SELECT 1`):

```sh
curl http://localhost:3000/health
```

Expected response (`200 OK`):

```json
{"status":"ok","database":"ok"}
```

> [!NOTE]
> `backend/.env.example` uses placeholder credentials (`change-me`) for local Docker Compose only. Replace them in your local `backend/.env` if desired; never commit `backend/.env`.

## Environment variables

Configuration is loaded by [`src/env.ts`](./src/env.ts) (which reads `backend/.env` when present without overriding variables already set in the shell) and validated by [`src/config.ts`](./src/config.ts). The server refuses to start (exit code `1`) if required configuration is missing or invalid.

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `3000` | HTTP listen port (`1`–`65535`). |
| `DATABASE_URL` | Yes* | — | Primary PostgreSQL connection URL (`postgres://` or `postgresql://`, with host and database name). |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | Yes* | — | Libpq-style fallback used when `DATABASE_URL` is not set; if any is set, all five are required. |
| `TEST_DATABASE_URL` | For tests | — | PostgreSQL URL used by `npm test` to create and drop isolated throwaway databases. Must not point to the same host, port, and database as `DATABASE_URL` / `PG*`. |
| `POSTGRES_USER` | Compose | `planner` | PostgreSQL user created by `docker-compose.yml`. |
| `POSTGRES_PASSWORD` | Compose | — | PostgreSQL password required by `docker-compose.yml` (no fallback default). |
| `POSTGRES_DB` | Compose | `planner` | Default database created by `docker-compose.yml`. |
| `NODE_ENV` | No | — | When set to `production`, `npm run db:reset` refuses to run. |

\* Either `DATABASE_URL` or the full set of `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` must be provided.

## Scripts

Run inside `backend/` (or from the repository root with `npm --prefix backend run <script>`):

| Script | Command | Description |
|---|---|---|
| `dev` | `tsx watch src/server.ts` | Start the Fastify server with file watching. |
| `start` | `tsx src/server.ts` | Start the Fastify server without watching. |
| `db:migrate` | `tsx scripts/migrate.ts` | Apply pending `.sql` migrations from `migrations/` using `node-pg-migrate` (`public.pgmigrations`). |
| `db:reset` | `tsx scripts/reset.ts` | Drop and recreate the `public` schema, then reapply all migrations. Refuses to run when `NODE_ENV=production`. |
| `db:seed` | `tsx scripts/seed.ts` | Idempotently insert baseline seed rows in a transaction. Requires migrations to be applied first. |
| `lint` | `eslint .` | Run ESLint across backend TypeScript files. |
| `typecheck` | `tsc --noEmit` | Run strict TypeScript typechecking. |
| `test` | `node --import tsx --test --test-concurrency=1 "test/**/*.test.ts"` | Run unit tests and PostgreSQL integration tests. |

## Database & migrations

- **Local PostgreSQL 17** runs via [`docker-compose.yml`](./docker-compose.yml) on `127.0.0.1:54330` with persistent volume `planner-db`.
- **Migrations** live in [`migrations/`](./migrations) as numbered SQL files (for example `0001_init.sql`) containing `-- Up Migration` and `-- Down Migration` markers for `node-pg-migrate`.
- **Tests** use `TEST_DATABASE_URL` (separate from `DATABASE_URL`). Each integration test creates a throwaway database via the `/postgres` admin database on the `TEST_DATABASE_URL` server, runs migrations on it, and drops it with `DROP DATABASE ... WITH (FORCE)` in `t.after()`. Make sure the `TEST_DATABASE_URL` role has `CREATEDB` privileges (the default `planner` role in Docker Compose and `postgres` in CI both do).

## HTTP endpoints

| Method & path | Description | Responses |
|---|---|---|
| `GET /health` | Checks PostgreSQL connectivity (`SELECT 1`). | `200 {"status":"ok","database":"ok"}` or `503 {"status":"error","database":"unreachable"}` |

## Directory layout

```
backend/
  migrations/         numbered .sql migrations (node-pg-migrate)
  scripts/            migrate.ts, reset.ts, seed.ts
  src/
    app.ts            buildApp(deps) Fastify instance and error handler
    config.ts         env configuration and validation
    db.ts             pg Pool helper and SELECT 1 health probe
    env.ts            local .env loader (no override of host env vars)
    server.ts         HTTP server entrypoint and graceful shutdown
  test/
    support/          throwaway test database lifecycle
    *.test.ts         unit and PostgreSQL integration tests
  .env.example        placeholder env template
  docker-compose.yml  local PostgreSQL 17 service
```
