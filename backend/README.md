# TheGoodPlanner Backend

Node.js 24 + TypeScript + Fastify v5 API backend with PostgreSQL 17 (`pg` and `node-pg-migrate`). Passwords are hashed with `argon2` (argon2id).

## Prerequisites

- Node.js `>=24` and npm
- Docker with Docker Compose

Packages are added with plain `npm install <package>` inside `backend/`. The root rule "use `npx expo install`" resolves Expo SDK versions and does not apply to a Node server.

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
| `CORS_ORIGINS` | No | none | Comma-separated exact origins (`scheme://host[:port]`, no path, no `*`) allowed to call the API from a browser, e.g. `http://localhost:8081` for Expo web. Empty or unset allows no origin. The phone app sends no `Origin` and is unaffected. |
| `DATABASE_URL` | Yes* | — | Primary PostgreSQL connection URL (`postgres://` or `postgresql://`, with host and database name). |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | Yes* | — | Libpq-style fallback used when `DATABASE_URL` is not set; if any is set, all five are required. |
| `TEST_DATABASE_URL` | For tests | — | PostgreSQL URL used by `npm test` to create and drop isolated throwaway databases. Must not point to the same host, port, and database as `DATABASE_URL` / `PG*`. |
| `POSTGRES_USER` | Compose | `planner` | PostgreSQL user created by `docker-compose.yml`. |
| `POSTGRES_PASSWORD` | Compose | — | PostgreSQL password required by `docker-compose.yml` (no fallback default). |
| `POSTGRES_DB` | Compose | `planner` | Default database created by `docker-compose.yml`. |
| `NODE_ENV` | No | — | When set to `production`, `npm run db:reset` refuses to run. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | For `seed:admin` | — | First admin account, see below. Set them in the shell, never in a committed file. |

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
| `seed:admin` | `tsx scripts/seed-admin.ts` | Create the first admin account, see below. |
| `lint` | `eslint .` | Run ESLint across backend TypeScript files. |
| `typecheck` | `tsc --noEmit` | Run strict TypeScript typechecking. |
| `test` | `node --import tsx --test --test-concurrency=1 "test/**/*.test.ts"` | Run unit tests and PostgreSQL integration tests. |

## Database & migrations

- **Local PostgreSQL 17** runs via [`docker-compose.yml`](./docker-compose.yml) on `127.0.0.1:54330` with persistent volume `planner-db`.
- **Migrations** live in [`migrations/`](./migrations) as numbered SQL files (for example `0001_init.sql`) containing `-- Up Migration` and `-- Down Migration` markers for `node-pg-migrate`. All pending migrations run in one transaction, so a file must not contain its own `BEGIN`/`COMMIT` or `CONCURRENTLY` statements.
- **Tests** use `TEST_DATABASE_URL` (separate from `DATABASE_URL`). Each integration test creates a throwaway database via the `/postgres` admin database on the `TEST_DATABASE_URL` server, runs migrations on it, and drops it with `DROP DATABASE ... WITH (FORCE)` in `t.after()`. Make sure the `TEST_DATABASE_URL` role has `CREATEDB` privileges (the default `planner` role in Docker Compose and `postgres` in CI both do).

## Seeding the first admin

`npm run seed:admin` creates the first admin account or gives the admin role to an existing verified one. It reads two variables from the environment:

- `ADMIN_EMAIL`: required; must be a PK address the sign-up domain table accepts (`@pk.edu.pl` or `@student.pk.edu.pl`), because sign-in looks up only those. The base role comes from the domain, as for any account; the admin role is an extra assignment on top.
- `ADMIN_PASSWORD`: required, never has a default and is never printed. Between 10 (the sign-up minimum) and 256 characters, in every environment.

It runs in one transaction and is safe to repeat. A new account is created verified, with an active `admin` assignment (`assigned_by` empty, scope empty). An existing verified account (e.g. from sign-up and e-mail verification) gets the assignment, and its password is never overwritten: change it through a password reset, not the seed. An existing unverified account is refused (exit code 1, nothing written), because anyone can sign up on someone else's PK address: remove it or verify it first. Demo accounts from the mobile app's mock data are never seeded.

```sh
ADMIN_EMAIL=admin@pk.edu.pl ADMIN_PASSWORD='<long secret>' npm run seed:admin
```

## HTTP endpoints

| Method & path | Access | Responses |
|---|---|---|
| `GET /health` | public | `200 {"status":"ok","database":"ok"}` or `503 {"status":"error","database":"unreachable"}` |
| `POST /auth/sign-up` | public | `201 {id, email, role, verified}`; `400 invalid-input`; `409 email-taken` |
| `POST /auth/sign-in` | public | `200 {token, user: {id, email, role}}`; `400 invalid-input`; `401 invalid-credentials`; `403 unverified`; `429 too-many-attempts` with `Retry-After` |
| `GET /auth/me` | any signed-in role | `200 {id, email, role}`; `401 unauthorized` |
| `POST /auth/sign-out` | any signed-in role | `204`, ends the current session; `401 unauthorized` |
| `POST /auth/sign-out-all` | any signed-in role | `204`, ends every session of the caller; `401 unauthorized` |
| `POST /admin/users/:id/sign-out` | admin | `204`, ends every session of that user; `401`; `403 forbidden`; `404 not-found` |

Every route declares who may call it in `config.access`; a route without a valid declaration stops the server at start. There are three forms:

- `'public'`: no token needed.
- A non-empty role list, for example `['admin']`: any signed-in account whose effective role is in the list.
- `{ action, resource? }`: an action id from the permission matrix. The guard allows or denies by the caller's role. For an action with an `allow-if-owner` cell the route must also give a `resource` loader, otherwise the server does not start. The loader returns facts about the thing touched and the pure `can` function decides.

Answers: `401 unauthorized` for a missing, unknown or expired token, a deleted account or an unverified one; `403 forbidden` for a valid account that may not do this. An action outside the matrix is `403` for every role. A resource that does not exist, one that belongs to someone else and one the caller may not touch all answer the same `403`, and the handler is not called. Every response carries the security headers. Details: [`architecture.md`](../docs/sections/accounts/architecture.md#route-access-backend-guard), the matrix in [`permissions.md`](../docs/sections/accounts/permissions.md), the threat table in [`security.md`](../docs/sections/accounts/security.md).

The protected calls send `Authorization: Bearer <token>`. The sign-out calls take no body: send no `Content-Type: application/json` header with an empty body, or the answer is `400 invalid-input`.

A session lasts 30 days from the last use and at most 90 days from sign-in.

## Not working yet

- There is no e-mail verification step, so accounts are verified only by the admin seed or by hand in the database.

## Directory layout

```
backend/
  migrations/         numbered .sql migrations (node-pg-migrate)
  scripts/            migrate.ts, reset.ts, seed.ts, seed-admin.ts
  src/
    accounts/         sign-up, sign-in, password hashing, attempt limit, role resolution
    auth/             route guard with default deny (guard.ts), pure permission matrix (permissions.ts)
    session/          session store interface and its PostgreSQL implementation
    app.ts            buildApp(deps) Fastify instance and error handler
    config.ts         env configuration and validation
    db.ts             pg Pool helper and SELECT 1 health probe
    env.ts            local .env loader (no override of host env vars)
    server.ts         HTTP server entrypoint and graceful shutdown
  test/
    support/          throwaway test database lifecycle, in-memory session store
    *.test.ts         unit and PostgreSQL integration tests
  .env.example        placeholder env template
  docker-compose.yml  local PostgreSQL 17 service
```
