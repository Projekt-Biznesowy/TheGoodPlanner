# Contract and integration: architecture

## Purpose

Frontend and backend are built in parallel by different people. One agreed contract lets the app run on a mock until each backend feature is ready, and lets each feature switch to the real backend without touching screens (ROADMAP "Rules for working in parallel").

## Client layer

```
screen ──► state provider ──► src/services/<domain>.ts (entry point)
                                   │ exports one implementation of the contract
                                   ├── <domain>-mock.ts        (remaining domains + auth fallback when EXPO_PUBLIC_API_URL is unset)
                                   └── <domain>-http.ts        (auth: src/services/auth-http.ts via EXPO_PUBLIC_API_URL)
                                            │
                                     src/services/http-client.ts:
                                     EXPO_PUBLIC_API_URL, bearer token, conditional Content-Type,
                                     AbortController timeout, Retry-After / ETag / X-Plan-Hash,
                                     onUnauthorized hook, typed HttpResult<T> (never throws)
```

- `auth.ts` → `isMockAuth() ? mockAuthService : httpAuthService`: screens and state import only `authService`, `isDemoSignInAvailable`, and `auth-types.ts`. When `EXPO_PUBLIC_API_URL` is unset or blank, the app runs on `auth-mock.ts` with `"KONTA DEMO"` enabled (`AC2`); when configured, it uses `auth-http.ts` with `signInDemo` omitted (`AC1`).
- The shared HTTP client (`src/services/http-client.ts`) is the only place that reads `process.env.EXPO_PUBLIC_API_URL`, attaches `Authorization: Bearer <token>`, omits `Content-Type: application/json` on `GET` and bodyless `POST` requests (such as `POST /auth/sign-out`, which Fastify rejects with `400 invalid-input` if `Content-Type: application/json` is sent without a body), parses `Retry-After` / `ETag` / `X-Plan-Hash`, and maps network, timeout, 5xx, malformed-JSON, and 4xx `{ error }` failures into `HttpResult<T>` without throwing.
- `src/services/auth-http.ts` (`createAuthHttp`) implements `AuthService` against `/auth/sign-up`, `/auth/verify-email`, `/auth/resend-code`, `/auth/sign-in`, `/auth/me`, `/auth/sign-out`, `/auth/password-reset/request`, and `/auth/password-reset/confirm`, maps `{ token, user }` and bare `/auth/me` `{ id, email, role }` (`profileSource: 'minimal'`) to `AuthSession` / `AuthUser`, hydrates `name` and `field` from in-memory `src/state/pending-verification.ts` or the e-mail local part (`deriveNameFromEmail`), and persists `saveGroupChoice` locally until C6 groups integration.
- Results are typed unions (`{ ok: true, ... } | { ok: false, error }`), including `AuthTransportError = 'network-error' | 'server-error'`, so screens handle every failure explicitly without uncaught exceptions (`AC3`).
- **Backend-down fallback:** When the backend is unreachable or returns 5xx, auth screens display Polish `AUTH_ERRORS.networkError` / `AUTH_ERRORS.serverError` messages (`src/data/auth-messages.ts`) without crashing. An already signed-in session restored from device storage stays active (`src/state/session-lifecycle.ts` expires the session only on `result.error === 'unauthorized'`, never on `network-error`/`server-error`), keeping the offline schedule readable.
- **Local setup for web/app testing:** Copy `backend/.env.example` to `backend/.env` and set `CODE_HMAC_KEY`, `SMTP_URL`, `MAIL_FROM`, and `CORS_ORIGINS=http://localhost:8081`, install backend dependencies (`npm --prefix backend install`), start PostgreSQL 17 and Mailpit (`docker compose -f backend/docker-compose.yml up -d --wait`), apply migrations (`npm --prefix backend run db:migrate`), run `npm --prefix backend run dev`, and start Expo with `EXPO_PUBLIC_API_URL=http://localhost:3000` (see [SETUP.md](../../../SETUP.md) for the complete walkthrough). Read 6-digit verification and password-reset codes from Mailpit at `http://127.0.0.1:54332`. Note: `http-client.ts` requires `https://` for requests carrying passwords or tokens in production builds and restricts cleartext HTTP credentials in dev builds to loopback (`localhost`, `127.0.0.1`, `::1`) and `http://192.168.x.x:3000`.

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

login (done, `SCRUM-56`) → plan → groups → change notices → push → export. Each switch happens only when both sides of that feature are merged.

## Open questions

- ~~Backend stack and hosting for the demo (the Confluence technology table predates the Expo decision).~~ Decided 2026-11-30 (SCRUM-46): Node 24 + Fastify v5 + TypeScript + `pg` + `node-pg-migrate` + PostgreSQL 17; Neon + Render for demo hosting.
- ~~Contract format and whether frontend types are generated from it or written by hand.~~ Decided 2026-11-30 (SCRUM-46): OpenAPI 3.1 (`contract/openapi.yaml`) with manual `*-types.ts` types in `src/services/`.
- ~~CI provider setup (GitHub Actions is the natural fit for the GitHub repository; to be confirmed by the team).~~ Decided 2026-11-30 (SCRUM-48): GitHub Actions in `.github/workflows/ci.yml` (`app` and `backend` jobs). Branch protection / required checks on `main` are tracked in `contract-integration_todo.md`.
