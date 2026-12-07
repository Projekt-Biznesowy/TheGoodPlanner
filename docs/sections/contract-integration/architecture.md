# Contract and integration: architecture

## Purpose

Frontend and backend are built in parallel by different people. One agreed contract lets the app run on a mock until each backend feature is ready, and lets each feature switch to the real backend without touching screens (ROADMAP "Rules for working in parallel").

## Client layer

```
screen ──► state provider ──► src/services/<domain>.ts (entry point)
                                   │ exports one implementation of the contract
                                   ├── <domain>-mock.ts        (today)
                                   └── <domain>-http.ts        (after C6 for that domain)
                                            │
                                     shared HTTP client: base URL, session token,
                                     error format → typed result, plan hash header
```

- `auth.ts` → `auth-mock.ts` is the existing example: screens import only `authService` and its types.
- The shared HTTP client is the only place that knows the base URL, attaches the token and maps the error format. Domains do not call `fetch` themselves.
- Results are typed unions (`{ ok: true, ... } | { ok: false, error }`), as `AuthResult` does, so screens handle failures explicitly.

## Phase 0 contract

| Part | Content | Source |
|---|---|---|
| Data model | MVP subset of the Confluence ERD, with names in the language of the backend code | Confluence ERD, ROADMAP |
| Permission matrix | role × action for every MVP action | SCRUM-41 draft |
| Endpoints | method, path, request and response with examples, per domain | domain owners |
| Error format | one shape for all endpoints | this section |
| Fixtures | real PK XLSX plans | plan-import (SCRUM-39) |

The contract format is **OpenAPI 3.1** (`contract/openapi.yaml`, `SCRUM-83` under epic `SCRUM-82` / Phase 0 `SCRUM-45`; `SCRUM-49` covers the initial users database and sign-in integration), paired with manual TypeScript contract types (`src/services/*-types.ts`) in the Expo app (decided in SCRUM-46).

## Backend & infrastructure decisions (SCRUM-46, SCRUM-48, SCRUM-49)

- **Runtime & framework:** Node.js 24, TypeScript, and Fastify v5 in `backend/` using the `buildApp(deps)` dependency-injection pattern for unit and integration testing.
- **Database & migrations:** PostgreSQL 17 (run locally via `backend/docker-compose.yml` on `127.0.0.1:54330`), raw SQL via `pg`, and `node-pg-migrate` applying numbered `.sql` files in `backend/migrations/`.
- **Accounts schema (`0002`–`0004`, SCRUM-42, SCRUM-49):** five tables (`app_user`, `role_assignment`, `session`, `email_domain_role`, `email_verification`). `app_user` keeps `base_role` (`SCRUM-42`/`SCRUM-50` compatibility), renames `verified_at` → `email_verified_at`, and enforces lowercase e-mail (`CHECK (email = lower(email))` + unique lower index). `email_domain_role` seeds `student.pk.edu.pl` → `student`, `doktorant.pk.edu.pl` → `student`, and `pk.edu.pl` → `lecturer` and drives `POST /auth/sign-up`, `POST /auth/sign-in`, and `seed:admin`. `email_verification` stores 32-byte `bytea` `code_hash` and `purpose` (`email_verify` | `password_reset`) for upcoming verification/reset endpoints.
- **Seeding:** `db:seed` (`backend/scripts/seed.ts`) is dev/test-only (refuses `NODE_ENV=production`) and reads a single `SEED_DEMO_PASSWORD` env var (no hardcoded default, 10–256 chars) to idempotently seed `app_meta`, baseline `email_domain_role` rows, and one verified demo account per role (`student`, `starosta`, `lecturer`, `admin`). `seed:admin` remains the production first-admin bootstrap script.
- **Test isolation:** Node's built-in `node:test` runner executes unit tests and PostgreSQL integration tests that provision throwaway databases from `TEST_DATABASE_URL` (validated not to match `DATABASE_URL`).
- **XLSX parsing:** PK plan XLSX parsing runs on the backend.
- **Demo hosting:** Neon (PostgreSQL 17) and Render (Web Service).
- **CI:** GitHub Actions (`.github/workflows/ci.yml`) runs `npx expo lint`, `npx tsc --noEmit`, and `npm test` for the app, and `lint`, `typecheck`, `db:migrate`, a `db:reset` + `db:seed` smoke test (with a synthetic CI-only `SEED_DEMO_PASSWORD`), and `npm test` against a `postgres:17` service for the backend.

## Integration order (C6)

login → plan → groups → change notices → push → export. Each switch happens only when both sides of that feature are merged.

## Open questions

- ~~Backend stack and hosting for the demo (the Confluence technology table predates the Expo decision).~~ Decided 2026-11-30 (SCRUM-46): Node 24 + Fastify v5 + TypeScript + `pg` + `node-pg-migrate` + PostgreSQL 17; Neon + Render for demo hosting.
- ~~Contract format and whether frontend types are generated from it or written by hand.~~ Decided 2026-11-30 (SCRUM-46): OpenAPI 3.1 (`contract/openapi.yaml`) with manual `*-types.ts` types in `src/services/`.
- ~~CI provider setup (GitHub Actions is the natural fit for the GitHub repository; to be confirmed by the team).~~ Decided 2026-11-30 (SCRUM-48): GitHub Actions in `.github/workflows/ci.yml` (`app` and `backend` jobs). Branch protection / required checks on `main` are tracked in `contract-integration_todo.md`.
