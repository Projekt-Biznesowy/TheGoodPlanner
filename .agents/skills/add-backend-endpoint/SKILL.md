---
name: add-backend-endpoint
description: Add a Fastify v5 backend endpoint with a numbered SQL migration (PostgreSQL 17), default-deny permission declaration, OpenAPI 3.1 contract update, and node:test coverage.
---

# Skill: `add-backend-endpoint`

## 1. Purpose and when to use
Use this skill when implementing a new endpoint in `backend/src/` (e.g. change notices, room proposals, Teams links), modifying the PostgreSQL schema, or updating the API contract.

## 2. Required context before starting
1. Read the relevant section's `AGENTS.md`, `architecture.md`, and the active state/open steps of `<section>_todo.md` (`AGENTS.md` is already loaded in root context; read `history.md` only when tracing past decisions).
2. Read [`docs/database/AGENTS.md`](../../../docs/database/AGENTS.md) and verify physical tables, columns, and enums against `backend/migrations/*.sql`.
3. Check [`contract/openapi.yaml`](../../../contract/openapi.yaml) (Plan API: imports, plans, groups, group-change-requests, change-notices; auth/starosta endpoints are documented in [`backend/README.md`](../../../backend/README.md)) and [`docs/sections/accounts/permissions.md`](../../../docs/sections/accounts/permissions.md).

## 3. Step-by-step procedure
1. **Update the API contract (`contract/openapi.yaml`):**
   - Define the path, HTTP method, response codes (`200`/`201`, `400`, `401`, `403`, `404`, `409`), headers (`ETag`, `X-Plan-Version`, `X-Plan-Hash`), and error format `{ "error": "<code>" }`.
2. **Add a SQL migration (if needed):**
   - Create the next numbered file `backend/migrations/NNNN_<description>.sql` (never edit already-applied migrations).
   - Stay consistent with `backend/migrations/*.sql` and [`docs/database/AGENTS.md`](../../../docs/database/AGENTS.md).
3. **Implement pure domain logic and repository (`backend/src/<module>/`):**
   - Put business rules and validations in pure modules so they can be unit tested cleanly.
   - Use parameterized `pg` queries only (`$1, $2, ...`) — never string concatenation.
   - Wrap official plan mutations in a **single SQL transaction** that increments `cohort.plan_version`, recomputes `cohort.plan_hash`, and writes `notification` + `outbox_event` atomically when applicable.
4. **Register the Fastify route with default-deny authorization:**
   - Every route must explicitly declare `config.access` (`'public'`, a role list, or `{ action, resource }`) using `backend/src/auth/guard.ts` and `backend/src/auth/permissions.ts`.
   - Check resource ownership: accessing another user's or a nonexistent resource must return the same `403`.
5. **Write tests in `backend/test/` using `node:test` and `app.inject()`:**
   - Cover happy path, input validation (`400`), missing session (`401`), every forbidden role and foreign resource (`403`), conflicts/idempotency (`409`), and transaction atomicity on failure.

## 4. Rules and common pitfalls
- Never import code between `src/` (frontend) and `backend/`.
- Never log secrets (passwords, tokens, verification codes, or raw sensitive request bodies).
- Use `FOR UPDATE` / `FOR SHARE` locks inside transactions for concurrent mutations (e.g. one-time group choice or plan version bumps).
- Add backend dependencies with `npm install <package>` inside `backend/`, never `npx expo install`.

## 5. Verification checklist (DoD)
- [ ] `contract/openapi.yaml` updated and aligned with endpoint payloads and headers.
- [ ] Route explicitly declares `config.access` (default deny) and has `401`/`403` role and ownership tests.
- [ ] SQL queries are parameterized; plan mutations bump `plan_version` and `plan_hash` transactionally.
- [ ] Passing (with PostgreSQL running for tests): `npm --prefix backend run lint`, `npm --prefix backend run typecheck`, `npm --prefix backend test`.
