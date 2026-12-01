# contract-integration todo

Epic: SCRUM-45 Phase 0: Shared groundwork, API contract and backend skeleton · Created 2026-11-30 by the bootstrap conversation.
Sources: SCRUM-48, SCRUM-46, SCRUM-45; `origin/feat/SCRUM-42-role-based-sign-in` (Kamil Klimas's backend skeleton reference); `ROADMAP.md` Phase 0, C1, C6; `docs/sections/contract-integration/AGENTS.md` and `docs/sections/contract-integration/architecture.md`.

## Current state
Ticket in progress: SCRUM-50 (all steps complete; ready for PR) · Branch: feat/SCRUM-50-university-schedule-groups-schema · Next step: SCRUM-49 (API contract)

## Steps

### SCRUM-48 Backend skeleton with PostgreSQL, migrations and CI
Backend directory and tooling aligned with SCRUM-46 decisions (PostgreSQL 17, Fastify v5 + TypeScript on Node 24, raw SQL with `pg` + `node-pg-migrate`, Neon + Render demo hosting) and built on the `backend/` conventions from Kamil Klimas's unmerged `origin/feat/SCRUM-42-role-based-sign-in` branch (without pulling in unfinished auth/accounts code).

- [x] SCRUM-48.1 Backend project skeleton, Docker Compose, ESLint and root exclusions
  - Files: `eslint.config.js`, `tsconfig.json`, `package.json`, `backend/package.json`, `backend/package-lock.json`, `backend/tsconfig.json`, `backend/eslint.config.js`, `backend/.gitignore`, `backend/.env.example`, `backend/docker-compose.yml`
  - Done when: `backend/` has Node 24 + TS + Fastify 5 + `pg` + `node-pg-migrate` + ESLint 9 configured and installed with `npm install`; `backend/docker-compose.yml` starts PostgreSQL 17 on `127.0.0.1:54330` reading `POSTGRES_PASSWORD` from `.env` with no hardcoded password; `backend/.env.example` contains placeholder values only; root `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass and skip `backend/`.
  - Depends on: none
- [x] SCRUM-48.2 Env loader, config validation, database pool and `GET /health` endpoint
  - Files: `backend/src/env.ts`, `backend/src/config.ts`, `backend/src/db.ts`, `backend/src/app.ts`, `backend/src/server.ts`, `backend/test/config.test.ts`
  - Done when: `loadConfig()` validates `DATABASE_URL` (with `PGHOST`/`PGPORT`/`PGUSER`/`PGPASSWORD`/`PGDATABASE` compatibility fallback) and optional `PORT`, throwing on missing or invalid config; `loadTestDatabaseUrl()` validates `TEST_DATABASE_URL` and refuses to match `DATABASE_URL`; `buildApp(deps)` exposes `GET /health` checking PostgreSQL (`SELECT 1`) and returning `200 { status: 'ok', database: 'ok' }` or `503 { status: 'error', database: 'unreachable' }`; `server.ts` loads local `.env` if present, refuses to start with missing config, and shuts down gracefully on `SIGTERM`/`SIGINT`; `npm run lint`, `npm run typecheck`, and `config.test.ts` pass.
  - Depends on: SCRUM-48.1
- [x] SCRUM-48.3 Migrations with `node-pg-migrate`, `db:reset`, `db:seed` and DB integration tests
  - Files: `backend/migrations/0001_init.sql`, `backend/scripts/migrate.ts`, `backend/scripts/reset.ts`, `backend/scripts/seed.ts`, `backend/test/support/test-db.ts`, `backend/test/health.test.ts`, `backend/test/db-scripts.test.ts`
  - Done when: `db:migrate` applies `.sql` migrations via `node-pg-migrate` idempotently; `db:reset` drops/recreates `public` schema (refusing `NODE_ENV=production`) and reapplies migrations; `db:seed` runs idempotently in a transaction after verifying migrations exist; integration tests run against isolated throwaway databases created via `TEST_DATABASE_URL` and cleaned up in `t.after()`; `npm run db:migrate`, `npm run db:reset`, `npm run db:seed`, `npm run lint`, `npm run typecheck`, and `npm test` all pass against Compose PostgreSQL 17.
  - Depends on: SCRUM-48.2
- [x] SCRUM-48.4 GitHub Actions CI for app and backend
  - Files: `.github/workflows/ci.yml`
  - Done when: `.github/workflows/ci.yml` runs on `pull_request` and pushes to `main` with two jobs: `app` (`npx expo lint`, `npx tsc --noEmit`, `npm test`) and `backend` (`postgres:17` service using `POSTGRES_HOST_AUTH_METHOD: trust` with no password in the workflow, running `npm run lint`, `npm run typecheck`, `npm run db:migrate`, and `npm test` against a separate `TEST_DATABASE_URL`); YAML syntax is valid and contains zero secrets.
  - Depends on: SCRUM-48.3
- [x] SCRUM-48.5 Backend README, `AGENTS.md` repository map and end-to-end verification
  - Files: `backend/README.md`, `AGENTS.md`, `docs/sections/contract-integration/architecture.md`, `docs/sections/contract-integration/contract-integration_todo.md`
  - Done when: `backend/README.md` goes from a fresh clone to PostgreSQL up and `GET /health` returning `200` in fewer than 5 commands and documents all scripts and env vars; root `AGENTS.md` lists `backend/`, its commands, backend DoD checks, and epic `SCRUM-45`; `docs/sections/contract-integration/architecture.md` records SCRUM-46 decisions; live check verifies the <5-command quick start, `dev` + `GET /health`, missing-config startup refusal, secret scan (no passwords/keys outside `.env.example` placeholder), and all root + backend DoD commands pass.
  - Depends on: SCRUM-48.4

### SCRUM-49 API contract and mock API
Steps will be added when that ticket starts.

### SCRUM-50 University, schedule, groups and import schema with demo plan seed
- [x] SCRUM-50.1 Migrations `0005_university_schedule.sql` and `0006_groups.sql`
  - Files: `backend/migrations/0005_university_schedule.sql`, `backend/migrations/0006_groups.sql`
  - Done when: `db:reset` + `db:migrate` runs clean; constraint tests pass
  - Depends on: SCRUM-48
- [x] SCRUM-50.2 Demo plan seed (`seed-plan.ts`) matching `mock-schedule.ts`
  - Files: `backend/scripts/seed-plan.ts`, `backend/package.json`
  - Done when: querying GL1+L3 plan returns same 14 classes as `src/data/mock-schedule.ts`
  - Depends on: SCRUM-50.1
- [x] SCRUM-50.3 Constraint and seed integration tests
  - Files: `backend/test/university-schema.test.ts`, `backend/test/groups-schema.test.ts`, `backend/test/seed-plan.test.ts`, `backend/test/db-scripts.test.ts`
  - Done when: `npm --prefix backend test` passes all constraint and seed cases against PostgreSQL 17
  - Depends on: SCRUM-50.1, SCRUM-50.2

### C1 API client layer and C6 feature-by-feature integration
Steps will be added when those tickets start.

## Open questions
- [x] Backend stack, migration runner, contract format, and demo hosting decisions (team, SCRUM-46)
  - Decided 2026-11-30: PostgreSQL 17, Fastify v5 (TypeScript / Node 24), raw SQL (`pg`) + `node-pg-migrate` with numbered `.sql` files, OpenAPI 3.1 (`contract/openapi.yaml`) + manual `*-types.ts` in the app, XLSX parser on backend, Neon (PostgreSQL 17) + Render (Web Service) for demo.
- [x] Coordination with Kamil Klimas's unmerged `origin/feat/SCRUM-42-role-based-sign-in` (user, SCRUM-48)
  - Decided 2026-11-30: build SCRUM-48 on his `backend/` conventions (Node 24, Fastify 5, `pg`, `node:test`, port `54330`, `buildApp(deps)` pattern) without pulling in unfinished auth/accounts code; switch migration runner from custom `scripts/migrate.ts` to `node-pg-migrate` per SCRUM-46 while keeping plain `.sql` files in `backend/migrations/`.
- [ ] Confirm GitHub branch protection / required CI checks on `main` once `.github/workflows/ci.yml` runs green on the SCRUM-48 PR (team, SCRUM-48)

## Handoff log
### 2026-11-30 · bootstrap
- Done: created `docs/sections/contract-integration/contract-integration_todo.md` with steps `SCRUM-48.1`–`SCRUM-48.5` from Jira `SCRUM-48` (epic `SCRUM-45`), the `SCRUM-46` architecture decisions, and Kamil Klimas's `backend/` skeleton conventions on `origin/feat/SCRUM-42-role-based-sign-in`.
- Next conversation needs to know: start with `SCRUM-48.1` (exclude `backend/` in root `eslint.config.js`, `tsconfig.json`, `package.json`, and scaffold `backend/` with `package.json`, `tsconfig.json`, `eslint.config.js`, `.gitignore`, `.env.example`, `docker-compose.yml`). Do not import auth/accounts modules from `origin/feat/SCRUM-42-role-based-sign-in`.
- Fragile / not covered: `origin/feat/SCRUM-42-role-based-sign-in` already contains an earlier `backend/` skeleton with a custom SQL migrator and hardcoded `planner-dev-only` defaults; after `SCRUM-48` merges to `main`, Kamil will merge `main` into `feat/SCRUM-42-role-based-sign-in` and reconcile `package.json`, `app.ts`, `server.ts`, and `001_accounts.sql` naming (`0002_accounts.sql` or compatible ordering with `node-pg-migrate`). On Windows, Docker Compose and loopback DB checks may require running outside the sandbox if Docker config access is blocked.

### 2026-11-30 · SCRUM-48.1
- Done: excluded `backend/` in root `eslint.config.js`, `tsconfig.json`, and `package.json` (`jest.testPathIgnorePatterns` and `jest.modulePathIgnorePatterns`); created `backend/package.json`, `backend/package-lock.json`, `backend/tsconfig.json`, `backend/eslint.config.js`, `backend/.gitignore`, `backend/.env.example` (placeholders only), and `backend/docker-compose.yml` (`postgres:17` on `127.0.0.1:54330`, reading `POSTGRES_PASSWORD` from `.env` with no hardcoded password); installed `fastify@^5.12.8`, `pg@^8.23.1`, `node-pg-migrate@^9.0.0`, `typescript@^6.0.3`, `tsx@^4.23.15`, `@types/node`, `@types/pg`, `eslint@^10.16.0`, `@eslint/js`, and `typescript-eslint`; verified `npx expo lint`, `npx tsc --noEmit`, `npm test` (22 suites, 227 tests), `npm --prefix backend run lint`, and `docker compose -f backend/docker-compose.yml --env-file backend/.env.example config --quiet`.
- Next conversation needs to know: proceed with `SCRUM-48.2` (`backend/src/env.ts`, `backend/src/config.ts`, `backend/src/db.ts`, `backend/src/app.ts`, `backend/src/server.ts`, and `backend/test/config.test.ts`). Note that `npm --prefix backend run typecheck` is not checked yet because `backend/src/`, `scripts/`, and `test/` have no `.ts` files until `SCRUM-48.2`.
- Fragile / not covered: live PostgreSQL container startup and `GET /health` DB checks happen in `SCRUM-48.3`/`SCRUM-48.5`. On Windows, `npx expo lint` required running outside the sandbox because `@expo/cli` writes telemetry under `%USERPROFILE%\.expo`.

### 2026-11-30 · SCRUM-48.2
- Done: created `backend/src/env.ts` (`loadLocalEnv()` using `process.loadEnvFile` when `.env` exists without overriding host env vars), `backend/src/config.ts` (`loadConfig()` validating `DATABASE_URL` with `PGHOST`/`PGPORT`/`PGUSER`/`PGPASSWORD`/`PGDATABASE` fallback and optional `PORT`, plus `loadTestDatabaseUrl()` validating `TEST_DATABASE_URL` and rejecting matches with the primary DB target), `backend/src/db.ts` (`createPool()`, `checkDatabaseConnection()`), `backend/src/app.ts` (`buildApp(deps)` with `GET /health` returning `200 { status: 'ok', database: 'ok' }` or `503 { status: 'error', database: 'unreachable' }`), `backend/src/server.ts` (loads `.env`, exits `1` on invalid/missing config, handles `SIGTERM`/`SIGINT`), and `backend/test/config.test.ts` (12 passing unit tests); verified `npm --prefix backend run lint`, `npm --prefix backend run typecheck`, `npm --prefix backend test`, `npm --prefix backend run start` failing with exit code 1 when config is missing, and root `npx expo lint`, `npx tsc --noEmit`, and `npm test` (22 suites, 227 tests).
- Next conversation needs to know: proceed with `SCRUM-48.3` (`backend/migrations/0001_init.sql`, `backend/scripts/migrate.ts`, `backend/scripts/reset.ts`, `backend/scripts/seed.ts`, `backend/test/support/test-db.ts`, `backend/test/health.test.ts`, `backend/test/db-scripts.test.ts`). Reuse `loadLocalEnv()`, `loadConfig()`, `loadTestDatabaseUrl()`, `createPool()`, and `buildApp()` from `SCRUM-48.2`.
- Fragile / not covered: `GET /health` and `checkDatabaseConnection` have only been tested against a stubbed `Queryable` so far; live PostgreSQL 17 connection and migration/reset/seed scripts are covered in `SCRUM-48.3`.

### 2026-11-30 · SCRUM-48.3
- Done: created `backend/migrations/0001_init.sql` (`app_meta` table with `-- Up Migration` / `-- Down Migration`), `backend/scripts/migrate.ts` (`runMigrations` using `node-pg-migrate` `runner` with `.sql` filter and `pgmigrations` table), `backend/scripts/reset.ts` (`assertResetAllowed` refusing `NODE_ENV=production`, dropping/recreating `public` schema in a transaction and reapplying migrations), `backend/scripts/seed.ts` (`seedDatabase` checking `public.pgmigrations` exists and has applied migrations, then inserting initial `app_meta` row idempotently in a transaction), `backend/test/support/test-db.ts` (throwaway database lifecycle via `TEST_DATABASE_URL` and `DROP DATABASE ... WITH (FORCE)` in `t.after()`), `backend/test/health.test.ts` (3 live PostgreSQL `GET /health` tests), and `backend/test/db-scripts.test.ts` (6 tests for `runMigrations`, `resetDatabase`, and `seedDatabase`); verified `db:migrate`, `db:seed` (twice for idempotency), `db:reset`, `npm --prefix backend run lint`, `npm --prefix backend run typecheck`, `npm --prefix backend test` (21/21 passing), and root `npx expo lint`, `npx tsc --noEmit`, `npm test` (22 suites, 227 tests) against Compose PostgreSQL 17.
- Next conversation needs to know: proceed with `SCRUM-48.4` (`.github/workflows/ci.yml` with `app` and `backend` jobs, using `postgres:17` service with `POSTGRES_HOST_AUTH_METHOD: trust` and separate `TEST_DATABASE_URL`). Note that `backend/scripts/migrate.ts` uses `runner({ databaseUrl, ... })` and `test-db.ts` connects to `/postgres` on the `TEST_DATABASE_URL` host to create/drop throwaway databases, so CI's `TEST_DATABASE_URL` user needs `CREATEDB` / superuser (default `postgres` user in the `postgres:17` service image has it).
- Fragile / not covered: on Windows, Docker Compose and loopback DB access (`127.0.0.1:54330`) as well as `npx expo lint` required running outside the sandbox; local `backend/.env` was copied from `backend/.env.example` (gitignored) for Compose verification.

### 2026-11-30 · SCRUM-48.4
- Done: created `.github/workflows/ci.yml` triggering on `pull_request` and `push` to `main` with `permissions: contents: read` and two jobs: `app` (Node 24, `npm ci`, `npx expo lint`, `npx tsc --noEmit`, `npm test`) and `backend` (`postgres:17` service with `POSTGRES_USER: postgres`, `POSTGRES_DB: planner`, `POSTGRES_HOST_AUTH_METHOD: trust`, Node 24, `npm ci`, `npm run lint`, `npm run typecheck`, `npm run db:migrate` against `DATABASE_URL`, and `npm test` against separate `TEST_DATABASE_URL`); verified YAML syntax, zero secret/password literals in workflow, root `npx expo lint`, `npx tsc --noEmit`, `npm test` (22 suites, 227 tests), and backend `lint`, `typecheck`, `test` (21/21 tests).
- Next conversation needs to know: proceed with `SCRUM-48.5` (`backend/README.md`, root `AGENTS.md` repository map + backend commands + epic `SCRUM-45`, `docs/sections/contract-integration/architecture.md` recording SCRUM-46 decisions, and live end-to-end verification of the <5-command fresh-clone flow, `dev` + `GET /health`, missing-config startup refusal, and secret scan).
- Fragile / not covered: `.github/workflows/ci.yml` has not been executed on a GitHub runner yet; actual runner verification happens when the `SCRUM-48` PR is opened (also remember the open question to confirm required CI status checks on `main` once the PR run is green).

### 2026-11-30 · SCRUM-48.5
- Done: created `backend/README.md` (4-command fresh-clone quick start to PostgreSQL 17 healthy + `GET /health` `200`, env vars table, scripts reference, migration & throwaway test DB notes); updated root `AGENTS.md` (exists vs planned, repository map with `backend/` and `.github/workflows/ci.yml`, backend commands, backend DoD checks, and epic `SCRUM-45` in the sections table); updated `docs/sections/contract-integration/architecture.md` with SCRUM-46 and SCRUM-48 decisions; ran end-to-end verification: `docker compose -f backend/docker-compose.yml up -d --wait`, `npm --prefix backend run dev` + `GET http://127.0.0.1:3000/health` (`200 {"status":"ok","database":"ok"}`), missing-config startup refusal (`exit 1`), secret scan across tracked files (only `.env.example` `change-me` placeholder and synthetic test fixtures), `db:migrate`, `db:seed`, `db:reset`, `npm --prefix backend run lint`, `npm --prefix backend run typecheck`, `npm --prefix backend test` (21/21), `npx expo lint`, `npx tsc --noEmit`, and `npm test` (22 suites, 227 tests).
- Next conversation needs to know: all steps of `SCRUM-48` (`SCRUM-48.1`–`SCRUM-48.5`) are complete; once the `SCRUM-48` PR runs CI green and merges to `main`, start `SCRUM-49` (OpenAPI 3.1 contract in `contract/openapi.yaml`) and confirm branch protection / required checks on `main`.
- Fragile / not covered: `.github/workflows/ci.yml` still needs its first live GitHub Actions run on the `SCRUM-48` PR; on Windows, `npx expo lint`, Docker Compose, and loopback PostgreSQL/HTTP checks (`127.0.0.1:54330` / `:3000`) require running outside the sandbox.

### 2026-11-30 · SCRUM-48 (CI app typecheck fix)
- Done: added `npx expo customize tsconfig.json` (`Generate Expo TypeScript types`) to the `app` job in `.github/workflows/ci.yml` after the first PR run failed on `npx tsc --noEmit` with `TS2882: Cannot find module or type declarations for side-effect import of '@/global.css'` because `expo-env.d.ts` and `.expo/types/router.d.ts` are gitignored on fresh clones.
- Next conversation needs to know: re-push `feat/SCRUM-48-backend-skeleton-PostgreSQL-migrations-CI` and confirm both `CI / App` and `CI / Backend` pass on the PR.
- Fragile / not covered: fresh clones running `npx tsc --noEmit` locally before running `npx expo start` or `npx expo customize tsconfig.json` will hit the same missing `expo-env.d.ts`.

### 2026-12-01 · SCRUM-50
- Done: created `backend/migrations/0005_university_schedule.sql` (faculty, field_of_study, cohort with `UNIQUE NULLS NOT DISTINCT`, student_group with same-cohort parent FK, subject, room, lecturer, plan_import, class_series with `cohort_id` + composite FKs + partial unique `source_key`, class_occurrence) and `backend/migrations/0006_groups.sql` (group_membership with composite FK + unique `(user_id, cohort_id, group_kind)`, group_change_request with same-cohort/kind composite FKs + `ON DELETE CASCADE`, plan_entry with `entry_type` and time-range checks); created idempotent `backend/scripts/seed-plan.ts` + `db:seed-plan` script in `backend/package.json` matching `src/data/mock-schedule.ts` (14 classes for CS year 2, GL1–GL3 + GL7, L1–L4, C1–C2, full `source_*` snapshot); created `backend/test/university-schema.test.ts`, `backend/test/groups-schema.test.ts`, `backend/test/seed-plan.test.ts`, and updated `backend/test/db-scripts.test.ts` expected migrations list; verified `db:reset`, `db:seed-plan`, `npm --prefix backend run lint`, `npm --prefix backend run typecheck`, and `npm --prefix backend test` against PostgreSQL 17.
- Next conversation needs to know: all steps of `SCRUM-50` are complete; open PR to `main` and proceed with `SCRUM-49` (OpenAPI 3.1 contract).
- Fragile / not covered: `db:seed` still seeds only `app_meta`, while the demo plan seed runs via `db:seed-plan`; `db:seed` / `db:seed-plan` integration can be unified later if needed.
