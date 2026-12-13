# TheGoodPlanner Backend

Node.js 24 + TypeScript + Fastify v5 API backend with PostgreSQL 17 (`pg` and `node-pg-migrate`). Passwords are hashed with `argon2` (argon2id).

## Prerequisites

- Node.js `>=24` and npm
- Docker with Docker Compose
- Python 3.13, only for the PDF reader (`pdf-reader/`, see below)

Packages are added with plain `npm install <package>` inside `backend/`. The root rule "use `npx expo install`" resolves Expo SDK versions and does not apply to a Node server.

## Quick start (fresh clone)

Run these commands from the repository root:

1. Create your local environment file from the template (PowerShell: `Copy-Item backend\.env.example backend\.env`):

   ```sh
   cp backend/.env.example backend/.env
   ```

   Then put a value after `CODE_HMAC_KEY=` in `backend/.env` (the server refuses to start without it; the generator command is in the table below).

2. Install backend dependencies:

   ```sh
   npm --prefix backend install
   ```

3. Start PostgreSQL 17 and the Mailpit inbox in Docker Compose and wait until both are healthy:

   ```sh
   docker compose -f backend/docker-compose.yml up -d --wait
   ```

4. Apply database migrations (and optionally seed dev/test demo accounts with `npm --prefix backend run db:seed` after setting `SEED_DEMO_PASSWORD`):

   ```sh
   npm --prefix backend run db:migrate
   ```

5. Start the backend server:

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

## PDF reader (Python 3.13)

PDF plan import runs the pdfplumber reader in `pdf-reader/` as a child process. Set it up once (the paths are from the repository root; on Linux and macOS use `python3.13` and `.venv/bin/python`):

```sh
py -3.13 -m venv backend/pdf-reader/.venv
backend/pdf-reader/.venv/Scripts/python -m pip install -r backend/pdf-reader/requirements.txt
```

`npm run dev:all` from the repository root does this when the venv is missing or `requirements.txt` changed, and also starts PostgreSQL, applies migrations, and runs the backend and the Expo web app together (it needs `CORS_ORIGINS=http://localhost:8081` in `backend/.env`). Reader usage and tests: `pdf-reader/README.md`.

## Environment variables

Configuration is loaded by [`src/env.ts`](./src/env.ts) (which reads `backend/.env` when present without overriding variables already set in the shell) and validated by [`src/config.ts`](./src/config.ts). The server refuses to start (exit code `1`) if required configuration is missing or invalid.

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `3000` | HTTP listen port (`1`–`65535`). |
| `CORS_ORIGINS` | No | none | Comma-separated exact origins (`scheme://host[:port]`, no path, no `*`) allowed to call the API from a browser, e.g. `http://localhost:8081` for Expo web. Empty or unset allows no origin. The phone app sends no `Origin` and is unaffected. |
| `CODE_HMAC_KEY` | Yes (server) | — | Server secret for hashing one-time e-mail codes: 64 hex characters (32 bytes). The server refuses to start without it. Generate with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Changing it invalidates every code that is still live. Not needed for `db:*` scripts or tests. |
| `SMTP_URL` | Yes (server) | — | SMTP connection URL (`smtp://` or `smtps://`) the server sends one-time codes through. In development it points at the Mailpit container, e.g. `smtp://planner:change-me@127.0.0.1:54331`. With `NODE_ENV=production` the host must not be `localhost`, `127.0.0.1`, `::1` or `mailpit`. Error messages never echo the URL. Not needed for `db:*` scripts or tests. |
| `MAIL_FROM` | Yes (server) | — | Sender address of the codes, e.g. `TheGoodPlanner <no-reply@thegoodplanner.test>`; one line. The server refuses to start without it. |
| `DATABASE_URL` | Yes* | — | Primary PostgreSQL connection URL (`postgres://` or `postgresql://`, with host and database name). |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | Yes* | — | Libpq-style fallback used when `DATABASE_URL` is not set; if any is set, all five are required. |
| `TEST_DATABASE_URL` | For tests | — | PostgreSQL URL used by `npm test` to create and drop isolated throwaway databases. Must not point to the same host, port, and database as `DATABASE_URL` / `PG*`. |
| `POSTGRES_USER` | Compose | `planner` | PostgreSQL user created by `docker-compose.yml`. |
| `POSTGRES_PASSWORD` | Compose | — | PostgreSQL password required by `docker-compose.yml` (no fallback default). |
| `POSTGRES_DB` | Compose | `planner` | Default database created by `docker-compose.yml`. |
| `NODE_ENV` | No | — | When set to `production`, `npm run db:reset` and `npm run db:seed` refuse to run. |
| `SEED_DEMO_PASSWORD` | For `db:seed` | — | Shared password (`10`–`256` characters) used by `npm run db:seed` for the four dev/test demo accounts. Has no fallback default and is never printed; use `seed:admin` in production. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | For `seed:admin` | — | First admin account, see below. Set them in the shell, never in a committed file. |
| `PDF_READER_PYTHON` | No | `backend/pdf-reader/.venv/...` | Optional override path to the Python 3.13 interpreter with `pdfplumber` used by `POST /imports/pdf`. |
| `PDF_READER_TIMEOUT_MS` | No | `20000` | Hard timeout in milliseconds (`1`–`300000`) for one PDF reader subprocess run. |
| `PDF_READER_REQUIRED` | For CI | — | When set (`1`), Node PDF reader tests fail instead of skipping if the Python venv is missing. |

\* Either `DATABASE_URL` or the full set of `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` must be provided.

## Development inbox (Mailpit)

The server sends e-mail only through SMTP. In development the SMTP server is [Mailpit](https://mailpit.axllent.org/), a container that accepts any message and keeps it in memory; nothing leaves your machine and nothing is written to the backend log.

```sh
docker compose -f backend/docker-compose.yml up -d --wait mailpit
```

- SMTP: `127.0.0.1:54331` (set `SMTP_URL` and `MAIL_FROM` from `.env.example`).
- Inbox (web UI): http://127.0.0.1:54332. A sign-up code appears there as a Polish message with the 6-digit code.
- Both ports are bound to `127.0.0.1` only. `docker compose down` clears the inbox.

## Scripts

Run inside `backend/` (or from the repository root with `npm --prefix backend run <script>`):

| Script | Command | Description |
|---|---|---|
| `dev` | `tsx watch src/server.ts` | Start the Fastify server with file watching. |
| `start` | `tsx src/server.ts` | Start the Fastify server without watching. |
| `db:migrate` | `tsx scripts/migrate.ts` | Apply pending `.sql` migrations from `migrations/` using `node-pg-migrate` (`public.pgmigrations`). |
| `db:reset` | `tsx scripts/reset.ts` | Drop and recreate the `public` schema, then reapply all migrations. Refuses to run when `NODE_ENV=production`. |
| `db:seed` | `tsx scripts/seed.ts` | Idempotently insert `app_meta`, baseline `email_domain_role` rows, demo dean group `GL1`, and one verified demo account per role using `SEED_DEMO_PASSWORD`. Refuses to run when `NODE_ENV=production`. |
| `db:seed-plan` | `tsx scripts/seed-plan.ts` | Idempotently seed sample semester timetable/plan data for local development. |
| `seed:admin` | `tsx scripts/seed-admin.ts` | Create the first admin account, see below. |
| `lint` | `eslint .` | Run ESLint across backend TypeScript files. |
| `typecheck` | `tsc --noEmit` | Run strict TypeScript typechecking. |
| `test` | `node --import tsx --test --test-timeout=30000 --test-concurrency=1 "test/**/*.test.ts"` | Run unit tests and PostgreSQL integration tests. |

## Database & migrations

- **Local PostgreSQL 17** runs via [`docker-compose.yml`](./docker-compose.yml) on `127.0.0.1:54330` with persistent volume `planner-db`.
- **Migrations** live in [`migrations/`](./migrations) as numbered SQL files (for example `0001_init.sql`) containing `-- Up Migration` and `-- Down Migration` markers for `node-pg-migrate`. All pending migrations run in one transaction, so a file must not contain its own `BEGIN`/`COMMIT` or `CONCURRENTLY` statements.
- **Tests** use `TEST_DATABASE_URL` (separate from `DATABASE_URL`). Each integration test creates a throwaway database via the `/postgres` admin database on the `TEST_DATABASE_URL` server, runs migrations on it, and drops it with `DROP DATABASE ... WITH (FORCE)` in `t.after()`. Make sure the `TEST_DATABASE_URL` role has `CREATEDB` privileges (the default `planner` role in Docker Compose and `postgres` in CI both do).

### Accounts schema (`0002`–`0004`, `0010`)

| Table | Purpose | Key columns & constraints |
|---|---|---|
| `app_user` | Registered user accounts | `id`, lowercase `email` (`CHECK (email = lower(email))` + unique index on `lower(email)`), `$argon2id$` `password_hash`, `base_role` (`student` \| `lecturer`), `email_verified_at`, `created_at` |
| `email_domain_role` | PK e-mail domain → base role mapping | `id`, lowercase unique `domain`, `role` (`student` \| `lecturer`); seeded with `student.pk.edu.pl` → `student`, `doktorant.pk.edu.pl` → `student`, `pk.edu.pl` → `lecturer` |
| `email_verification` | OTP hashes for e-mail verification and password reset | `id`, `user_id` (`ON DELETE CASCADE`), `purpose` (`email_verify` \| `password_reset`), 32-byte `bytea` `code_hash`, `attempts`, `max_attempts`, `expires_at`, `used_at`, `created_at` |
| `session` | Server-side opaque session hashes | `id`, 32-byte SHA-256 `token_hash`, `user_id` (`ON DELETE CASCADE`), `created_at`, `last_used_at`, `expires_at`, `revoked_at` |
| `role_assignment` | Elevated role grants (`starosta`, `admin`) | `id`, `user_id` (`ON DELETE CASCADE`), `role`, `student_group_id` (FK `student_group`, required for `starosta`, empty for `admin`; replaced the text `scope` in `0010`), `assigned_by`, `active`, `revoked_by`, `revoked_at` (both set only on an inactive row), `created_at`; at most one active admin row per user, one active starosta per group and one active group per starosta (partial unique indexes) |

## Seeding dev demo accounts (`db:seed`)

`npm run db:seed` prepares a local/CI development database after migrations. It refuses to run when `NODE_ENV=production`, requires `SEED_DEMO_PASSWORD` (`10`–`256` characters, never defaulted in code and never printed), and idempotently seeds `app_meta`, the baseline `email_domain_role` rows, and four verified demo accounts (`email_verified_at` set, `$argon2id$` password hashes):

- `student.demo@student.pk.edu.pl` (`student`)
- `starosta.demo@student.pk.edu.pl` (`starosta` via an active `role_assignment` for the demo dean group `GL1`)
- `lecturer.demo@pk.edu.pl` (`lecturer`)
- `admin.demo@pk.edu.pl` (`admin` via an active `role_assignment` with no group)

It also creates the demo dean group `GL1` (faculty `WIiM`, Informatyka, cohort 2026/2027 semester 3, the same keys as `db:seed-plan`) if it is missing.

## Seeding the first admin

`npm run seed:admin` creates the first admin account or gives the admin role to an existing verified one. It reads two variables from the environment:

- `ADMIN_EMAIL`: required; must be a PK address whose domain exists in `email_domain_role` (by default `pk.edu.pl`, `student.pk.edu.pl`, or `doktorant.pk.edu.pl`), because sign-in resolves domains from that table. The base role comes from `email_domain_role`, as for any account; the admin role is an extra assignment on top.
- `ADMIN_PASSWORD`: required, never has a default and is never printed. Between 10 (the sign-up minimum) and 256 characters, in every environment.

It runs in one transaction and is safe to repeat. A new account is created verified, with an active `admin` assignment (`assigned_by` empty, scope empty). An existing verified account (e.g. from sign-up and e-mail verification) gets the assignment, and its password is never overwritten: change it through a password reset, not the seed. An existing unverified account is refused (exit code 1, nothing written), because anyone can sign up on someone else's PK address: remove it or verify it first. `seed:admin` is safe in production and never seeds dev demo accounts (use `db:seed` for dev/test demo accounts).

```sh
ADMIN_EMAIL=admin@pk.edu.pl ADMIN_PASSWORD='<long secret>' npm run seed:admin
```

## HTTP endpoints

| Method & path | Access | Responses |
|---|---|---|
| `GET /health` | public | `200 {"status":"ok","database":"ok"}` or `503 {"status":"error","database":"unreachable"}` |
| `POST /auth/sign-up` | public | `201 {status: 'pending-verification', email, role, expiresInSeconds, resendAfterSeconds}` and a 6-digit code by e-mail; `400 invalid-input` or `unsupported-domain`; `409 email-taken`; `429 resend-cooldown` with `retryAfterSeconds` and `Retry-After` |
| `POST /auth/verify-email` | public | body `{email, code, password}`; `200 {token, user: {id, email, role}}`; `400 invalid-input`, `invalid-code`, `code-expired`, `code-blocked`; `429 too-many-attempts` with `Retry-After` |
| `POST /auth/resend-code` | public | body `{email, purpose}` (`email-verify` or `password-reset`); `200 {email, expiresInSeconds, resendAfterSeconds}` for every address; `400 invalid-input`; `429 resend-cooldown` with `retryAfterSeconds` and `Retry-After` |
| `POST /auth/password-reset/request` | public | body `{email}`; same answers as `resend-code` with `password-reset` |
| `POST /auth/password-reset/confirm` | public | body `{email, code, newPassword}`; `200 {ok: true}`, revokes every session of the account and verifies it; `400 invalid-input`, `invalid-code`, `code-expired`, `code-blocked`; `429 too-many-attempts` with `Retry-After` |
| `POST /auth/sign-in` | public | `200 {token, user: {id, email, role}}`; `400 invalid-input`; `401 invalid-credentials`; `403 unverified`; `429 too-many-attempts` with `Retry-After` |
| `GET /auth/me` | any signed-in role | `200 {id, email, role}`; `401 unauthorized` |
| `POST /auth/sign-out` | any signed-in role | `204`, ends the current session; `401 unauthorized` |
| `POST /auth/sign-out-all` | any signed-in role | `204`, ends every session of the caller; `401 unauthorized` |
| `POST /admin/users/:id/sign-out` | admin | `204`, ends every session of that user; `401`; `403 forbidden`; `404 not-found` |
| `GET /admin/starostas` | admin (action `assign-starosta`) | `200 {groups: [{groupId, cohortId, deanGroup, starosta: {userId, email, assignedBy, assignedByEmail, assignedAt} \| null}]}`; `401`; `403 forbidden` |
| `POST /admin/starostas` | admin (action `assign-starosta`) | body `{email, deanGroup, groupId?}` (`groupId` picks one of the dean groups sharing the code); `201` the group with its new starosta; `400 invalid-input`; `401`; `403 forbidden`; `404 no-account`, `unknown-group`; `422 not-verified-student`, `target-is-admin`, `not-dean-group`, `ambiguous-group`; `409 group-taken`, `already-starosta` (with `otherGroup`) |
| `DELETE /admin/starostas/:deanGroup` | admin (action `assign-starosta`) | query `?groupId=` (optional, as for assign); `200 {groupId, cohortId, deanGroup, userId, revokedBy, revokedAt}`; `400 invalid-input`; `401`; `403 forbidden`; `404 unknown-group`, `no-active-starosta`; `422 not-dean-group`, `ambiguous-group` |
| `GET /groups` | any signed-in role | query `?cohortId=&kind=&parentGroupId=`; `200 {cohortId, groups}` (falls back to caller's `group_membership` cohort when `cohortId` omitted); `400 invalid-input`; `401 unauthorized`; `404 not-found` |
| `PUT /users/me/groups` | `student`, `starosta` | body `{cohortId, deanGroupId, labGroupId?, exerciseGroupId?, languageGroupId?}`; one-time save (`app_user FOR UPDATE` + `choose-own-groups`); `200 {choice, planVersion, planHash}`; `400 invalid-input`; `401 unauthorized`; `403 forbidden`; `404 not-found`; `409 already-chosen` |
| `GET /plans/version` | any signed-in role (`read-own-plan`) | `200 {cohortId, planVersion, planHash, updatedAt}` with `X-Plan-Version` and `X-Plan-Hash`; `401 unauthorized`; `403 forbidden`; `409 groups-not-chosen` |
| `GET /plans/my` | any signed-in role (`read-own-plan`) | query `?weekStart=` or `?from=&to=`, optional `If-None-Match`; `200` full effective plan (`cohort`, `groups`, `semester`, `occurrences`, `personalization`) or `304 Not Modified`, emitting `ETag`, `X-Plan-Version`, `X-Plan-Hash`; `400 invalid-input`; `401 unauthorized`; `403 forbidden`; `409 groups-not-chosen` |
| `POST /imports/xlsx` | admin (action `import-plan`) | multipart `cohortId` + `file` (`.xlsx`/`.xls`, ≤ 10 MB, ZIP/OLE2 magic bytes); `201` import report with `X-Plan-Version` and `X-Plan-Hash` (`status: ERROR` with `newCount: 0` when no valid class is parsed); `400 invalid-input`; `401`; `403 forbidden`; `404 not-found`; `413 file-too-large`; `422 invalid-xlsx` |
| `POST /imports/pdf` | admin (action `import-plan`) | multipart `cohortId`, `layout` (`grid` one file, `cards` 1-7 files) and `file` parts (10 MB each, `%PDF`); `201` import report as for XLSX (`status: ERROR` with `newCount: 0` when no class is read); `400 invalid-input` (also two identical files); `401`; `403 forbidden`; `404 not-found`; `413 file-too-large`; `422 invalid-pdf`, `pdf-no-text-layer`, `pdf-unknown-layout`, `pdf-reader-timeout`; `500 internal`; `503 unavailable` (2 readers already running) |

Every route declares who may call it in `config.access`; a route without a valid declaration stops the server at start. There are three forms:

- `'public'`: no token needed.
- A non-empty role list, for example `['admin']`: any signed-in account whose effective role is in the list.
- `{ action, resource? }`: an action id from the permission matrix. The guard allows or denies by the caller's role. For an action with an `allow-if-owner` cell the route must also give a `resource` loader, otherwise the server does not start. The loader returns facts about the thing touched and the pure `can` function decides.

Answers: `401 unauthorized` for a missing, unknown or expired token, a deleted account or an unverified one; `403 forbidden` for a valid account that may not do this. An action outside the matrix is `403` for every role. A resource that does not exist, one that belongs to someone else and one the caller may not touch all answer the same `403`, and the handler is not called. Every response carries the security headers. Details: [`architecture.md`](../docs/sections/accounts/architecture.md#route-access-backend-guard), the matrix in [`permissions.md`](../docs/sections/accounts/permissions.md), the threat table in [`security.md`](../docs/sections/accounts/security.md).

The protected calls send `Authorization: Bearer <token>`. The sign-out calls take no body: send no `Content-Type: application/json` header with an empty body, or the answer is `400 invalid-input`.

A session lasts 30 days from the last use and at most 90 days from sign-in.

The starosta endpoints take the assigner and revoker from the session, never from the body. Revoking keeps the row (`active = false`) and does not end the user's sessions: the role is read on every request, so the next request already has the base role. Details and the differences from the app contract: [`starosta-endpoints.md`](../docs/sections/accounts/starosta-endpoints.md#starosta-role-endpoints-scrum-55).

## Not working yet

- No production mail provider is configured: `SMTP_URL` must be set by whoever deploys, and the server refuses local hosts when `NODE_ENV=production`.
- Sign-in, resend and reset limits are kept in server memory: a restart resets them and each instance counts on its own. Behind a reverse proxy set `trustProxy` first, otherwise every client shares one IP counter.
- No account expiry for unverified sign-ups, no group seat-capacity enforcement (`capacity: null, full: false` until `SCRUM-92`), and no endpoints yet for group change requests, lecturer/group/field plans (`SCRUM-85`), change notices (`SCRUM-86`), room proposals, notifications/push, or backend account deletion.
- No domain endpoint uses the starosta scope yet; it is proved only on a test-only route. The app's admin panel still runs on its mock (pending frontend integration).
- A dean group code shared by dean groups of several cohorts answers `422 ambiguous-group` unless the request adds the `groupId` from `GET /admin/starostas`. `GET /admin/starostas` lists every dean group of every cohort with no filter. Codes are case-sensitive.
- There is no endpoint to assign or revoke the admin role; further admins come from `seed:admin`.
- Unmatched routes return Fastify's default 404 shape (`{ message, error: 'Not Found', statusCode: 404 }`); all matched endpoints return `{ error: '<code>' }`.

Differences between the auth endpoints and the app's `src/services/auth-types.ts` are listed in the contract note in [`password-reset-and-endpoints.md`](../docs/sections/accounts/password-reset-and-endpoints.md#contract-note-for-c6-and-kacper-korpacki).

## Directory layout

```
backend/
  migrations/         numbered .sql migrations (node-pg-migrate, 0001..0010)
  pdf-reader/         Python 3.13 pdfplumber CLI (read_pdf.py, grid/card readers, tests)
  scripts/            migrate.ts, reset.ts, seed.ts, seed-plan.ts, seed-admin.ts
  src/
    accounts/         sign-up, sign-in, password hashing, attempt limit, role resolution, starosta assignment
    auth/             route guard with default deny (guard.ts), pure permission matrix (permissions.ts)
    groups/           group list and one-time group choice (group-rules.ts, groups-repo.ts, routes.ts)
    imports/          admin-only XLSX/XLS and PDF plan import (plan-parser.ts, pdf-reader-runner.ts, pdf-reader-map.ts, import-repo.ts, routes.ts)
    mail/             Mailer interface, SMTP implementation (nodemailer), code e-mail text
    plans/            effective personal plan and version check (plan-expander.ts, plan-repo.ts, routes.ts)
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
  docker-compose.yml  local PostgreSQL 17 and Mailpit services
```
