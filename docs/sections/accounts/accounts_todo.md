# accounts todo

Epic: SCRUM-36 Accounts, roles and authorization · Created 2026-11-24 by the bootstrap conversation.
Sources: SCRUM-36, SCRUM-41, SCRUM-42, SCRUM-54, SCRUM-52 (referenced), SCRUM-33, SCRUM-31; Confluence "atrybuty jakosciowe", "18.11", "Model danych (ERD)", "Otwarte kwestie i ryzyka".

## Current state
Ticket in progress: SCRUM-54 · Branch: feat/SCRUM-54-email-verification-and-session (created 2026-12-01 from up-to-date main at b41461b) · Next step: SCRUM-54.1

~~Ticket in progress: SCRUM-41 (all steps done, findings await team acceptance) · Branch: spike/SCRUM-41-auth-approach (created 2026-11-24 from `chore/agent-workflow-and-english-names`, because the section docs are not on `main` yet) · Next step: the user posts `spikes/SCRUM-41-auth/findings.md` to Jira; SCRUM-42 steps are written after the team accepts it~~ (2026-11-24: superseded, the user started SCRUM-42 locally before the team accepted the findings, to meet the deadline)

~~Ticket in progress: SCRUM-42 · Branch: feat/SCRUM-42-role-based-sign-in (pushed, draft PR #14, `main` with SCRUM-48 merged in on 2026-11-30) · Next step: SCRUM-42.13 (endpoint description and draft Jira comment); its dependency on SCRUM-42.11 is gone, because that step moved to SCRUM-52. ~~SCRUM-42.12 (session store and sign-out) on the `session` table from SCRUM-42.14~~ (2026-11-30: done). The user decided on 2026-11-30 to write that table here; Kacper Korpacki, who has SCRUM-49, still needs to be told. The ticket (updated 2026-11-27) confirms the server-side session and moves the e-mail code (SCRUM-42.11) to SCRUM-52.~~ (2026-12-01: PR #14 merged to main; starting SCRUM-54)

~~Ticket in progress: SCRUM-42 · Branch: feat/SCRUM-42-role-based-sign-in (created 2026-11-24 from `chore/agent-workflow-and-english-names`; local only, nothing is pushed until PR #10 is merged) · Next step: SCRUM-42.11 and SCRUM-42.12, both blocked until the team accepts the SCRUM-41 findings; SCRUM-42.13 after them. SCRUM-41 is done but its findings (PR #11, draft) are not accepted yet; steps that need them say so in "Depends on".~~ (2026-11-30: outdated, see above)

Hard stop moved by the user from 2026-11-20 to 2026-11-24 (same day as this file); the Jira due date still says 2026-11-20 and the user updates it.

## Steps

### SCRUM-41 Authorization approach: login method, account verification and roles
All files live in `spikes/SCRUM-41-auth/`. Nothing goes into `src/` or the backend. The POC is throwaway code; only the findings, the permission matrix and the recorded library choices carry over to SCRUM-42.

POC stack (decided 2026-11-24, see Open questions): Node 24 + TypeScript run with `tsx`, Fastify, PostgreSQL 17 in Docker Compose with the `pg` driver, `argon2` (argon2id) for password hashes, `jose` for JWT, `node:test` with `app.inject()`. Own `package.json` and `package-lock.json` in the spike folder.

- [x] SCRUM-41.1 Login methods compared (ticket question 1)
  - Files: `spikes/SCRUM-41-auth/research.md`
  - Done when: `research.md` has one table row per method (own accounts with a PK e-mail code, eHMS, USOS, Microsoft Entra ID for the PK Office 365 tenant, Google) with: what it needs (keys, app registration, university approval), whether it tells us the role or the groups, cost, the Expo library it would use; every cell has a public source link or says "no public source"; question 1 is answered with a recommendation.
  - Depends on: none
- [x] SCRUM-41.2 Role source, starosta and admin (ticket questions 2 and 3)
  - Files: `spikes/SCRUM-41-auth/research.md`
  - Done when: `research.md` lists the PK e-mail domains for students, doctoral students and staff, each marked "confirmed" (public PK page linked) or "unconfirmed"; says which role each domain gives, including what a `@doktorant.pk.edu.pl` account gets; says how the starosta gets the role (admin assignment in `przypisanie_roli`, scope group or year) and answers question 3 (one seeded admin account versus an admin role on a normal account) with the reason.
  - Depends on: none
- [x] SCRUM-41.3 POC skeleton: database, schema, seeded accounts
  - Files: `spikes/SCRUM-41-auth/package.json`, `spikes/SCRUM-41-auth/package-lock.json`, `spikes/SCRUM-41-auth/tsconfig.json`, `spikes/SCRUM-41-auth/docker-compose.yml`, `spikes/SCRUM-41-auth/.gitignore`, `spikes/SCRUM-41-auth/README.md`, `spikes/SCRUM-41-auth/src/schema.sql`, `spikes/SCRUM-41-auth/src/db.ts`, `spikes/SCRUM-41-auth/src/seed.ts`; root `eslint.config.js`, `tsconfig.json`, `package.json` (only to exclude `spikes/` from root lint, typecheck and Jest)
  - Done when: from a clean checkout the README commands (`docker compose up -d`, `npm install`, `npm run seed`) create one student and one admin account, and `SELECT email, password_hash FROM app_user` shows argon2id hashes, never plain text; the README states why dependencies use `npm install` here and not `npx expo install`; root `npx expo lint`, `npx tsc --noEmit` and `npm test` stay green and do not pick up the spike.
  - Depends on: none
- [x] SCRUM-41.4 POC login and server-side session
  - Files: `spikes/SCRUM-41-auth/src/app.ts`, `spikes/SCRUM-41-auth/src/session-server.ts`, `spikes/SCRUM-41-auth/test/session-server.test.ts`
  - Done when: `npm test` in the spike passes for: correct credentials return a token and the role; a wrong password and an unknown e-mail return the same 401 body; the admin token gets 200 on the admin-only endpoint and the student token gets 403; no token gets 401; after logout or after the role is revoked in the database the same token gets 401 or 403 on the next request. The token is random and only its hash is stored in the sessions table.
  - Depends on: SCRUM-41.3
- [x] SCRUM-41.5 POC JWT variant on the same endpoint
  - Files: `spikes/SCRUM-41-auth/src/session-jwt.ts`, `spikes/SCRUM-41-auth/test/session-jwt.test.ts`
  - Done when: the same test cases as SCRUM-41.4 pass with a signed JWT carrying the role; one extra test shows what happens when the admin role is revoked while the JWT is still valid (expected: still 200 until expiry), so the revocation trade-off is shown by code.
  - Depends on: SCRUM-41.4
- [x] SCRUM-41.6 Session answer (ticket question 4)
  - Files: `spikes/SCRUM-41-auth/research.md`
  - Done when: `research.md` compares the two POC variants (revocation of a session and of a role, database reads per request, expiry and refresh, what the client stores) and answers question 4: token type, where the app keeps it (`expo-secure-store` on the phone, `localStorage` on web as in `session-storage.web.ts`, with the web risk stated), the token lifetime, and how long the app works offline (the stored plan needs no token; what happens to an expired token when the network comes back).
  - Depends on: SCRUM-41.5
- [x] SCRUM-41.7 Draft permission matrix (role × MVP action)
  - Files: `spikes/SCRUM-41-auth/permissions.md`
  - Done when: `permissions.md` has one row per MVP action from the ROADMAP MVP flow (import plan, choose groups, read own plan, submit a change notice, approve a group change, propose a room, assign or revoke starosta, and the others the ROADMAP lists) and one column per role (`student`, `starosta`, `lecturer`, `admin`); every cell is allow, deny or allow-if-owner with the ownership rule named; unlisted actions are denied by default.
  - Depends on: SCRUM-41.2
- [x] SCRUM-41.8 Findings draft and section architecture update
  - Files: `spikes/SCRUM-41-auth/findings.md`, `docs/sections/accounts/architecture.md`
  - Done when: `findings.md` is a paste-ready Jira comment with the answers to questions 1–4, the recommendation, the permission matrix link, the list of changes the recommendation forces on the done SCRUM-43 and SCRUM-44 frontend (for example an e-mail code step missing from `AuthService`), and draft follow-up tickets; the "Target" table and "Open questions" in `architecture.md` record the outcome and the JWT versus server session conflict is closed there.
  - Depends on: SCRUM-41.1, SCRUM-41.6, SCRUM-41.7

### SCRUM-42 Sign in with a role-based account (backend)
~~Steps are added after the SCRUM-41 findings are accepted, one acceptance criterion per step (section `AGENTS.md`). The backend directory does not exist yet; its name is fixed by this ticket.~~ (2026-11-24: steps written before acceptance at the user's request; the steps that depend on it are marked.)

Acceptance criteria: (AC1) a verified user signs in and gets a session token and their role; (AC2) wrong credentials get one general error that does not reveal whether the e-mail exists, and repeated attempts are limited; (AC3) a student token on a lecturer or admin endpoint gets 403; (AC4) passwords are stored only as salted hashes. The admin account comes from a seed script.

Backend stack (proposed by the user 2026-11-24, team asked, see Open questions): Node 24 + TypeScript, Fastify, PostgreSQL 17 in Docker Compose with `pg`, `argon2` (argon2id), `node:test` with `app.inject()`. The backend has its own `package.json` with `npm install` (the root `npx expo install` rule resolves Expo SDK versions and does not apply to a Node server). Nothing is copied from `spikes/SCRUM-41-auth/` without a test of its own; the spike is throwaway code.

Order: steps .1–.10 do not depend on the team's decision on the SCRUM-41 findings. The session sits behind the `SessionStore` interface from .5, so login and the role guard are tested with an in-memory store, and .12 adds the real implementation. If the team picks JWT instead of the server session, only .12 changes. The guard reads the role from the database on every request and never from the token, so revoking a role works with either session type.

- [x] SCRUM-42.1 Backend directory and skeleton
  - Files: `backend/package.json`, `backend/package-lock.json`, `backend/tsconfig.json`, `backend/docker-compose.yml`, `backend/.gitignore`, `backend/README.md`, `backend/src/app.ts`, `backend/src/server.ts`, `backend/src/config.ts`, `backend/test/health.test.ts`; root `AGENTS.md` (repository map and commands), root `eslint.config.js`, `tsconfig.json`, `package.json` (only to exclude `backend/` from root lint, typecheck and Jest)
  - Done when: `buildApp(deps)` returns a Fastify instance without opening a port; `npm test` in `backend/` passes a `GET /health` → 200 test through `app.inject()`; `docker compose up -d` in `backend/` starts Postgres on a port that does not clash with the spike's 54329; `config.ts` reads the connection settings only from environment variables and fails on start when one is missing; the README lists the commands and the variable names (no `.env` file in the repo); root `npx expo lint`, `npx tsc --noEmit` and `npm test` stay green and do not pick up `backend/`.
  - Depends on: none (directory name: see Open questions)
- [x] SCRUM-42.2 Database schema and migrations: accounts and role assignments
  - Files: `backend/migrations/001_accounts.sql`, `backend/src/db.ts`, `backend/scripts/migrate.ts`, `backend/test/migrate.test.ts`
  - Done when: `npm run migrate` on an empty database creates `app_user` (id, e-mail unique after lower-casing, `password_hash`, `base_role` limited to `student` or `lecturer`, `verified_at`, `created_at`) and `role_assignment` (user, role limited to `starosta` or `admin`, scope, `assigned_by`, `active`), as in the Confluence ERD tables `uzytkownik` and `przypisanie_roli`; running it a second time changes nothing; the test runs against the Compose database and checks both tables and the constraints (a duplicate e-mail in another letter case is rejected).
  - Depends on: SCRUM-42.1
- [x] SCRUM-42.3 Password hashing with argon2id (AC4, the hashing part)
  - Files: `backend/src/accounts/password.ts`, `backend/test/password.test.ts`; `docs/sections/accounts/architecture.md` (argon2id parameters and why)
  - Done when: `hashPassword` returns a string that starts with `$argon2id$`, never contains the password, and differs for two calls with the same password (a random salt); `verifyPassword` returns true for the right password and false for a wrong one; the parameters (memory, iterations, parallelism) come from the OWASP Password Storage Cheat Sheet and are recorded in `architecture.md`.
  - Depends on: SCRUM-42.1
- [x] SCRUM-42.4 Sign-up with the role taken from the e-mail domain (AC4 in the database)
  - Files: `backend/src/accounts/email-domains.ts`, `backend/src/accounts/accounts-repo.ts`, `backend/src/accounts/routes.ts`, `backend/test/sign-up.test.ts`
  - Done when: `POST /auth/sign-up` with `{ email, password }` creates an unverified account and answers 201 without a token; the role comes only from the server-side domain table (`student.pk.edu.pl` → `student`, `pk.edu.pl` → `lecturer`), and a `role` field sent by the client is ignored; a domain outside the table → 400 `invalid-input`; a taken e-mail → 409 `email-taken`; error codes match `AuthResult` in `src/services/auth-types.ts`; the test reads the row and finds an argon2id hash and no plain-text password; the request body never appears in the logs (Fastify redaction tested).
  - Depends on: SCRUM-42.2, SCRUM-42.3 (`doktorant.pk.edu.pl` is not in the table until the team accepts it, see Open questions)
- [x] SCRUM-42.5 `SessionStore` interface and an in-memory store for tests
  - Files: `backend/src/session/session-store.ts`, `backend/test/support/memory-session-store.ts`, `backend/test/memory-session-store.test.ts`
  - Done when: the interface has `issue(userId)` → token, `resolve(token)` → user id or nothing, `revoke(token)`; `buildApp` receives the store through `deps`; the in-memory store lives only under `test/` and passes its own test (issued token resolves, revoked and unknown tokens do not).
  - Depends on: SCRUM-42.1
- [x] SCRUM-42.6 Sign-in for a verified account (AC1)
  - Files: `backend/src/accounts/routes.ts`, `backend/src/accounts/effective-role.ts`, `backend/test/sign-in.test.ts`, `backend/test/effective-role.test.ts`
  - Done when: `POST /auth/sign-in` for a verified account with the right password answers 200 with `{ token, user: { id, email, role } }`; the role is the account's base role unless an active `role_assignment` row raises it (`admin` before `starosta` before the base role; an inactive row is ignored), and this rule is a pure function with its own test; an unverified account with the right password gets 403 `unverified` and no token; tests mark accounts as verified directly in the database, because the code step is SCRUM-42.11.
  - Depends on: SCRUM-42.4, SCRUM-42.5
- [x] SCRUM-42.7 One general error for a wrong e-mail and a wrong password (AC2, the first part)
  - Files: `backend/src/accounts/routes.ts`, `backend/test/sign-in-errors.test.ts`
  - Done when: an unknown e-mail, a known e-mail with a wrong password and a malformed e-mail give the same status (401) and a byte-identical body (`invalid-credentials`); for an unknown e-mail the server still runs an argon2 verify against a fixed dummy hash, so the response time does not show whether the account exists, and a test checks that the verify runs on both paths.
  - Depends on: SCRUM-42.6
- [x] SCRUM-42.8 Limit on sign-in attempts (AC2, the second part)
  - Files: `backend/src/accounts/attempt-limiter.ts`, `backend/src/accounts/routes.ts`, `backend/test/attempt-limiter.test.ts`, `backend/test/sign-in-limit.test.ts`; `docs/sections/accounts/architecture.md` (the limits and why)
  - Done when: failed attempts are counted per lower-cased e-mail and per IP, whether or not the account exists; after the limit (proposed 5 failures per e-mail in 15 minutes) the next attempt, even with the right password, gets 429 with the same body for an existing and a non-existing e-mail; a successful sign-in resets the e-mail counter; the clock is injected, so the test moves time forward instead of waiting; the limiter is a pure module with its own tests.
  - Depends on: SCRUM-42.7 (counter store: see Open questions)
- [x] SCRUM-42.9 Role guard with default deny: 401 and 403 (AC3)
  - Files: `backend/src/auth/guard.ts`, `backend/src/app.ts`, `backend/test/guard.test.ts`, `backend/test/route-access.test.ts`
  - Done when: every route declares its access (`public` or a list of roles) and `buildApp` fails on start when a route declares none (the test registers such a route and expects the failure); with no token or an unknown token a protected route gets 401; a `student` token on a route for `lecturer` and `admin` gets 403, and a `lecturer` and an `admin` token get 200 (test-only routes, no new product endpoints); the role is read from the database on each request, so a test that deactivates an `admin` assignment gets 403 on the next request with the same token; `GET /auth/me` (any signed-in role) returns the current user and role.
  - Depends on: SCRUM-42.6
- [x] SCRUM-42.10 Seed script for the first admin
  - Files: `backend/scripts/seed-admin.ts`, `backend/test/seed-admin.test.ts`, `backend/README.md`
  - Done when: `npm run seed:admin` reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` only from the environment and creates a verified account with an active `admin` assignment (`assigned_by` empty, meaning the seed); a second run changes nothing and creates no duplicate; with `NODE_ENV=production` it refuses a missing password or one shorter than the sign-up minimum; the password is never printed; no demo accounts from `src/data/mock-accounts.ts` are seeded (section rule); the test signs in as the seeded admin and gets 200 on an admin-only test route.
  - Depends on: SCRUM-42.2, SCRUM-42.3, SCRUM-42.6 (the e-mail variables come from the SCRUM-41 findings; seeding the admin itself is already in the ticket)
- [ ] SCRUM-42.11 E-mail verification code
  - Files: `backend/migrations/002_verification_code.sql`, `backend/src/accounts/verification.ts`, `backend/src/mail/mailer.ts`, `backend/src/mail/console-mailer.ts`, `backend/src/accounts/routes.ts`, `backend/test/verification.test.ts`
  - Done when: sign-up sends a one-time code through the `Mailer` interface (development: `console-mailer` writes it to the log, never in production); only a hash of the code is stored, with an expiry and an attempt counter; `POST /auth/verify` with `{ email, code }` sets `verified_at`; a wrong, expired or used code gives one general error; after verification, sign-in from SCRUM-42.6 passes without editing the database.
  - Depends on: SCRUM-42.4, the team's acceptance of the SCRUM-41 findings (the code step widens AC1) and the mail-provider question
- [x] SCRUM-42.12 Server-side session in PostgreSQL behind `SessionStore` and sign-out
  - Files: ~~`backend/migrations/003_session.sql`~~ (2026-11-30: done in SCRUM-42.14), `backend/src/session/pg-session-store.ts`, `backend/src/server.ts`, `backend/src/accounts/routes.ts`, `backend/test/pg-session-store.test.ts`, `backend/test/sign-out.test.ts`
  - Done when: the token is 32 random bytes and the `session` table holds only its SHA-256 hash; a session lasts 30 days sliding (extended at most once a day) with a 90-day cap, with the clock injected in tests; `POST /auth/sign-out` revokes the token and the next request with it gets 401; an expired token gets 401; `server.ts` wires `pg-session-store` and no other file imports it; the SCRUM-42.6 and SCRUM-42.9 tests pass unchanged with the Postgres store.
  - Depends on: SCRUM-42.5, SCRUM-42.9, the team's acceptance of the SCRUM-41 findings (server session instead of the ticket's JWT default; lifetimes)
- [ ] SCRUM-42.13 API description for the contract and a draft Jira comment
  - Files: `docs/sections/accounts/architecture.md`
  - Done when: `architecture.md` lists every auth endpoint with its request, response and error codes, maps them to `AuthService` and `AuthResult`, and lists the differences that the contract-integration section must resolve (no code step and a role field in `SignUpInput` in the app's contract); the user has a paste-ready comment for SCRUM-42 that checks each acceptance criterion against a named test. `src/` is not changed.
  - Depends on: SCRUM-42.11, SCRUM-42.12
- [x] SCRUM-42.14 Session table (split out of SCRUM-42.12 on 2026-11-30 at the user's request)
  - Files: `backend/migrations/0003_session.sql`, `backend/test/session-schema.test.ts`, `backend/test/db-scripts.test.ts`; `docs/sections/accounts/architecture.md`
  - Done when: `db:migrate` creates `session` (token hash of 32 bytes, unique; user; created, last used, expiry and revoked times); deleting a user deletes the sessions; the migration rolls back and applies again.
  - Depends on: SCRUM-42.2
- [x] SCRUM-42.15 Reject empty sign-in fields (review finding on PR #14)
  - Files: `backend/src/accounts/routes.ts`, `backend/test/sign-in-errors.test.ts`
  - Done when: an empty or blank e-mail or an empty password gets 400 `invalid-input`, runs no password verify and does not count toward the attempt limit. This narrows SCRUM-42.7, where an empty e-mail got 401: the answer does not depend on any account, so it reveals nothing.
  - Depends on: SCRUM-42.8

### SCRUM-54 E-mail verification step and safe session handling in the app (on the mock)
Brings the frontend auth contract, mock, onboarding/reset screens and session lifecycle in line with SCRUM-41 (still on the mock). In this sprint Kacper Korpacki is the only person who changes `src/services/auth-types.ts`. SCRUM-52 (backend e-mail codes & reset endpoints) is not started yet, so the mock models the agreed rules from SCRUM-41, SCRUM-42 and the SCRUM-49 `email_verification` schema (6-digit code, 15-minute expiry, 5 max attempts, purposes `email-verify` and `password-reset`).

Acceptance criteria:
- (AC1) New account with `student.pk.edu.pl` opens the verification code screen; correct code signs in and leads to `/group-choice`.
- (AC2) Five wrong codes on the code screen block further attempts with a clear Polish message.
- (AC3) New account with `doktorant.pk.edu.pl` gets the `student` role (derived from the e-mail domain, not a role selector).
- (AC4) When the service answers 401 for a signed-in user, the app opens the login screen while keeping the stored plan on the device; returning online checks the session with "who am I" (`getCurrentUser`).
- (AC5) When built against the backend instead of the mock, demo sign-in and the `"KONTA DEMO"` box are not available.
- (AC6) `npx expo lint`, `npx tsc --noEmit` and `npm test` pass, and all touched/new screens look right in light and dark mode.
- (AC7) Sign-up, password reset and auth error messages never mention a link and ask for the 6-digit code sent to the university e-mail.

- [ ] SCRUM-54.1 Domain-derived role rules, 6-digit code validation, and code-based Polish copy
  - Files: `src/data/auth-rules.ts`, `src/data/auth-messages.ts`, `src/data/__tests__/auth-rules.test.ts`
  - Done when: `EMAIL_DOMAIN_ROLES` maps `student.pk.edu.pl` → `student`, `doktorant.pk.edu.pl` → `student`, `pk.edu.pl` → `lecturer`; pure `roleForEmail(email)` rejects non-PK and look-alike domains (AC3); `validateSignUp` validates PK domain via `roleForEmail` without requiring a chosen role (keeping an optional ignored `role` parameter only until `SCRUM-54.2`/`SCRUM-54.4` remove it so `tsc` stays green); constants (`VERIFICATION_CODE_LENGTH = 6`, `MAX_CODE_ATTEMPTS = 5`, `CODE_TTL_SECONDS = 900`, `RESEND_COOLDOWN_SECONDS = 60`) and pure validators (`normalizeVerificationCode`, `validateVerificationCode`, `validateNewPassword`, `validatePasswordResetConfirm`) are unit tested; `REQUEST_FAILED.passwordReset` is `'Nie udało się wysłać kodu. Spróbuj ponownie.'` and Polish error copy covers wrong, expired and blocked codes, non-PK domain, unverified account, too-many-attempts and resend cooldown with zero mentions of "link" (AC7); `npx expo lint`, `npx tsc --noEmit` and `npm test` pass.
  - Depends on: none
- [ ] SCRUM-54.2 Auth contract (`auth-types.ts`), mock-only demo gate (`auth.ts`), and verification/reset/session mock (`auth-mock.ts`)
  - Files: `src/services/auth-types.ts`, `src/services/auth.ts`, `src/services/auth-mock.ts`, `src/services/__tests__/auth-mock.test.ts` (plus minimal compile-safe adjustments in `src/state/session.tsx` for optional `signInDemo` and `src/app/sign-up.tsx` for the updated `SignUpInput`/`SignUpResult` until `.3`/`.4`)
  - Done when: `SignUpInput` has no `role`; `signUp` returns a pending-verification result (no session) with `unsupported-domain`, `email-taken` and `invalid-input` errors; `AuthService` adds `verifyEmail`, `resendCode`, `confirmPasswordReset`, `getCurrentUser` ("who am I") and makes `signInDemo` optional (implemented only by `auth-mock.ts`); `auth.ts` exports a backend-vs-mock gate (`isDemoSignInAvailable` / `isMockAuth`, false when `EXPO_PUBLIC_API_URL` is set or `signInDemo` is absent, AC5); `createAuthMock` supports injected clock and deterministic mock code, enforces 6-digit verification, 15-minute expiry (`code-expired`), 5 wrong attempts lockout (`code-blocked`, AC2), resend cooldown, `doktorant.pk.edu.pl` → `student` (AC3), `unverified` sign-in error, password reset confirmation revoking active tokens, and `getCurrentUser` returning `unauthorized` (401) for unknown/revoked tokens; `auth-mock.test.ts` tests every flow and error; `npx expo lint`, `npx tsc --noEmit` and `npm test` pass.
  - Depends on: SCRUM-54.1
- [ ] SCRUM-54.3 Safe session handling: 401 sign-out keeping stored plan and online reconnect "who am I" check
  - Files: `src/state/session-lifecycle.ts`, `src/state/__tests__/session-lifecycle.test.ts`, `src/state/session.tsx`
  - Done when: pure lifecycle helpers and `SessionProvider` handle any 401 / `unauthorized` result by clearing only the persisted auth session (`clearSession()` → `<Stack.Protected>` opens `/`), setting a one-shot `sessionExpired` notice, and never clearing `planStorageService`, `ScheduleProvider`, `PlanPersonalizationProvider` or `PreferencesProvider` (AC4); `SessionProvider` uses `useNetworkStatus()` (`src/hooks/use-network-status.ts`) so offline startup keeps the restored session without flashing login, while returning online (or initial online start with a stored token) calls `authService.getCurrentUser(token)` — updating `user` on 200, signing out safely on 401 while keeping the plan, ignoring stale in-flight responses, and preserving the session on network failure; `useSession()` exposes `demoSignInAvailable`, `handleUnauthorized`, `sessionExpired` and `clearSessionExpired`; `session-lifecycle.test.ts` covers all transitions and proves stored plan data survives 401; `npx expo lint`, `npx tsc --noEmit` and `npm test` pass.
  - Depends on: SCRUM-54.2
- [ ] SCRUM-54.4 Domain-derived sign-up screen and 6-digit e-mail verification screen
  - Files: `src/hooks/use-countdown.ts`, `src/hooks/__tests__/use-countdown.test.ts`, `src/app/sign-up.tsx`, `src/app/verify-email.tsx`, `src/app/_layout.tsx`
  - Done when: `sign-up.tsx` removes the `ROLE_CARDS` selector, derives the role live from `roleForEmail(email)` (`student.pk.edu.pl` and `doktorant.pk.edu.pl` show `"Kierunek i rocznik"` and register as `student`; `pk.edu.pl` registers as `lecturer`, AC3), uses the code copy (`"Rolę potwierdzimy kodem wysłanym na mail uczelniany."`, zero mentions of a link, AC7), shows domain/taken errors inline, and routes pending verification to `/verify-email`; `_layout.tsx` registers `verify-email` inside `<Stack.Protected guard={access.auth}>`; `verify-email.tsx` follows the `StepHeader` ("step 1 of 2" style) of `sign-up.tsx` with theme tokens (light & dark mode, AC6), 6-digit code input, 15-minute validity note, resend button with countdown via `useCountdown`, inline errors for wrong/expired codes, blocks further attempts with a clear message after 5 wrong tries (AC2), and signs in via `signInWithSession` on valid code so a new student lands on `/group-choice` (AC1); `npx expo lint`, `npx tsc --noEmit` and `npm test` pass.
  - Depends on: SCRUM-54.3
- [ ] SCRUM-54.5 Login screen demo-box gate and 6-digit password reset confirmation flow
  - Files: `src/app/index.tsx`
  - Done when: `"KONTA DEMO"` box and demo buttons render only when `demoSignInAvailable` is true and are completely unavailable when built against the backend (AC5); a session-expired notice renders when redirected from a 401 (AC4); an `unverified` sign-in error offers direct navigation to `/verify-email` for that e-mail; password reset uses code copy only (`"Wyślemy na niego kod do ustawienia nowego hasła."`, button `"Wyślij kod"`, confirmation `"Kod wysłany"` + `"Kod działa przez 15 minut."`, zero mentions of a link, AC7) and includes the code + resend countdown (`useCountdown`) + new-password confirmation step calling `authService.confirmPasswordReset` with wrong/expired/5-attempt-blocked handling (AC2) and success state back to login; light and dark mode use theme tokens only (AC6); `npx expo lint`, `npx tsc --noEmit` and `npm test` pass.
  - Depends on: SCRUM-54.3, SCRUM-54.4
- [ ] SCRUM-54.6 Architecture update, AC & light/dark verification, and PR handoff
  - Files: `docs/sections/accounts/architecture.md`, `docs/sections/accounts/accounts_todo.md`
  - Done when: `architecture.md` ("Current state (frontend, on the mock)") documents the updated `AuthService` contract (with a note for the team on `src/services/auth-types.ts` changes), the 3-domain table (`doktorant.pk.edu.pl` included), `/verify-email`, mock-only demo gate, and 401 + reconnect `"who am I"` session flow; grep across `src/app/index.tsx`, `src/app/sign-up.tsx`, `src/app/verify-email.tsx` and `src/data/auth-messages.ts` confirms zero user-facing mentions of "link" (AC7); all 7 acceptance criteria (AC1–AC7) and light/dark mode are verified; `npx expo lint`, `npx tsc --noEmit` and `npm test` pass; pull request proposal and Jira/team contract note are drafted.
  - Depends on: SCRUM-54.1, SCRUM-54.2, SCRUM-54.3, SCRUM-54.4, SCRUM-54.5

### K2 Admin assigns and revokes the starosta role
No Jira ticket yet.

## Open questions
- [x] The SCRUM-41 hard stop (2026-11-20) has passed and the ticket is In Progress: move it, take the ticket's default, or do research only (user, Jira SCRUM-41)
  - Decided 2026-11-24: moved to 2026-11-24; the full spike is done today. The user updates the Jira due date.
- [x] POC language (user, SCRUM-41)
  - Decided 2026-11-24: Node + TypeScript, the same language as the app and the likely backend, so library findings carry over.
- [x] POC framework and test runner (user, SCRUM-41)
  - Decided 2026-11-24: Fastify (schema validation built in, `app.inject()` tests without opening a port) and `node:test` (no extra runner, no clash with the app's jest-expo config).
- [x] Where the POC stores accounts and sessions (user, SCRUM-41)
  - Decided 2026-11-24: the user asked for what fits deployment best. PostgreSQL in Docker Compose, the target database of the Confluence ERD, so the server-session variant shows the real per-request read and the compose file can be reused by the backend.
- [x] How the spike installs dependencies, given the root rule `npx expo install` (user, SCRUM-41)
  - Decided 2026-11-24: own `package.json` in the spike folder with `npm install`; the root rule resolves Expo SDK versions and does not apply to a Node server. Root `package.json` changes only to exclude `spikes/` from Jest.
- [x] JWT (ticket default) versus server session (Confluence "atrybuty jakosciowe"): how many variants the POC builds (user, SCRUM-41)
  - Decided 2026-11-24: both, on the same endpoint; the comparison is answered in SCRUM-41.6.
- [x] Whether the spike contacts PK IT about e-mail domains and Microsoft sign-in (user, SCRUM-41)
  - Decided 2026-11-24: public research only; anything unconfirmed is listed as a risk in the findings.
- [ ] The team accepts or changes the SCRUM-41 findings: server session instead of JWT, code verification, domain table, admin from env (team, SCRUM-41, PR #11). Blocks SCRUM-42.11 and SCRUM-42.12.
- [ ] Backend stack: Node + TypeScript, Fastify, PostgreSQL in Docker Compose, argon2id, `node:test` (team; the user asked 2026-11-24, no answer yet). An objection changes SCRUM-42.1 and everything after it.
- [x] Backend directory name: proposed `backend/` (team; the root `AGENTS.md` says the first backend ticket fixes it). Decided in SCRUM-42.1.
  - Decided 2026-11-24: `backend/`, added to the root `AGENTS.md` map and commands.
- [ ] The backend has no lint: root ESLint ignores `backend/` and the backend has no config of its own (team; proposed follow-up ticket).
- [ ] Does `doktorant.pk.edu.pl` give `student`? (team; SCRUM-41 findings). Until then it is not in the domain table of SCRUM-42.4.
- [ ] Mail provider for verification codes and its cost; the MVP may ship with codes in the server log only for development (team; SCRUM-41 findings, risks). Blocks SCRUM-42.11 for production, not for development.
- [ ] Where the attempt counter lives: server memory (lost on restart, wrong with several server instances) or a Postgres table (team, SCRUM-42.8). Proposed: memory behind an interface, because the MVP runs one instance.
  - Built 2026-11-24 as proposed (memory behind `AttemptLimiter`); the team may still ask for Postgres, which changes only the limiter implementation.
- [ ] The SCRUM-42 Definition of Done says "deployed to staging"; there is no staging environment (team, SCRUM-42; the contract-integration section owns releases).
- [ ] The app's contract (`auth-types.ts`) has no code step, and `signUp` returns a session at once; the backend from SCRUM-42.4 and SCRUM-42.11 does not. Also: `AuthResult` has no `unverified` error (sign-in answers 403 `unverified`), and `AuthUser` requires `name`, `field` and `groups`, which the backend does not return. The frontend follow-up ticket proposed in the SCRUM-41 findings closes the gap; this ticket does not change `src/` (team, contract-integration section).

- [ ] The schema departs from the Confluence ERD: `przypisanie_roli` scopes a role with `rocznik_id` or `grupa_id` (exactly one, both empty only for admin and lecturer), here `scope` is free text until the schedule tables exist; the ERD has roles STAROSTA_ROKU, STAROSTA_GRUPY, ZASTEPCA_STAROSTY_ROKU and PROWADZACY and `typ_konta` STUDENT/PRACOWNIK, here one `starosta` assignment and `base_role` student/lecturer as in `auth-types.ts` and the ROADMAP (team; Confluence "Model danych (ERD)"). The schedule section must turn `scope` into foreign keys with a CHECK.
- [x] Which `base_role` the seeded admin gets, and whether `ADMIN_EMAIL` may be outside the PK domains (team; decided in SCRUM-42.10 if unanswered). Note: sign-in looks up only addresses accepted by the domain table, so an admin e-mail outside the PK domains can never sign in.
  - Decided 2026-11-24 in SCRUM-42.10 (orchestrator default, team may change it): `ADMIN_EMAIL` must be in the domain table and the base role comes from the domain, as for any account; admin is a `role_assignment` row.
- [ ] The password limits (10 and 256) are repeated in `routes.ts` and `scripts/seed-admin.ts`; move them to one export (proposed follow-up refactor after SCRUM-42.8).
- [ ] Squatting an address: anyone can sign up an unverified account on someone else's PK e-mail, and the owner then gets 409 `email-taken` until verification codes (SCRUM-42.11) add expiry or replacement of unverified accounts (team; SCRUM-42.11).
- [ ] Align final endpoint paths, request/response field names and verification error codes with SCRUM-52 once backend e-mail verification and password reset start (Kacper Korpacki + SCRUM-52 owner; `src/services/auth-types.ts` and Phase 0 contract).
- [ ] Confirm whether the placeholder "Zaloguj przez eHMS / USOS" button on `src/app/index.tsx` stays for now or should be removed in a follow-up ticket per SCRUM-41 findings (team; outside SCRUM-54 acceptance criteria, so kept untouched in SCRUM-54).

## Handoff log
### 2026-11-24 · bootstrap
- Done: created this file with SCRUM-41 steps; SCRUM-42 and K2 have headings only. Branch `spike/SCRUM-41-auth-approach` created from `chore/agent-workflow-and-english-names`.
- Next conversation needs to know: conflicts found and left for the spike: the ticket default says JWT, Confluence says server session (SCRUM-41.6 decides); Confluence lists three PK domains, `EMAIL_DOMAINS` in the app has two (SCRUM-41.2); the ticket says SCRUM-43 and SCRUM-44 should be built "without rework" but both are done on the mock, so SCRUM-41.8 lists what they must change; the 18.11 note plans an eHMS/USOS button on the login screen, while the SCRUM-33 comment says PK has no USOS (SCRUM-41.1). The "Otwarte kwestie i ryzyka" page (October, Next.js and PWA) is superseded by the ROADMAP.
- Fragile / not covered: `main` already has SCRUM-39 merged and does not have the section docs or the English route names; this branch and `spike/SCRUM-40-ocr-spike` both build on the unmerged `chore/agent-workflow-and-english-names`, so that branch must be merged first or both PRs will carry its commit. Untracked files under `spikes/` from the SCRUM-40 spike (venvs, tessdata) appear in `git status` on this branch because their `.gitignore` lives on the SCRUM-40 branch; do not add them.

### 2026-11-24 · SCRUM-41.1–SCRUM-41.8
- Done: `research.md` (login methods, PK domains and roles, session comparison), `permissions.md` (15 actions × 4 roles, 9 assumptions), the POC in `spikes/SCRUM-41-auth/` (Postgres schema, argon2id seed, login, server-session and JWT variants behind one `SessionStrategy`, 23 `node:test` cases), `findings.md` (paste-ready Jira comment), the "Target" table and "Open questions" in `architecture.md`. Root lint, typecheck and Jest ignore `spikes/`.
- Next conversation needs to know: the recommendation is own accounts with a PK e-mail code, roles from the domain plus admin-made `role_assignment` rows, first admin seeded from env, server-side opaque session (30 days sliding, 90-day cap); it departs from the ticket's JWT default and needs team acceptance before SCRUM-42 steps are written. `findings.md` lists what SCRUM-43 and SCRUM-44 must change (verification-code step, role derived from the domain, `doktorant.pk.edu.pl`, 401 handling in `session.tsx`).
- Fragile / not covered: `doktorant.admin.pk.edu.pl` and Entra ID at PK are unconfirmed; the session cost is not benchmarked; sliding expiry and session cleanup are not built in the POC. The POC tests need the Compose Postgres on port 54329 and run sequentially because they share one database. The Jest ignore pattern is `/spikes/`, not `<rootDir>/spikes/`, because Jest mangles `<rootDir>` under a `.claude` path.

### 2026-11-24 · SCRUM-42 bootstrap
- Done: wrote steps SCRUM-42.1–SCRUM-42.13 from the ticket's acceptance criteria, the section workflow and the SCRUM-41 findings and permission matrix; added the open questions. Branch `feat/SCRUM-42-role-based-sign-in` created from `chore/agent-workflow-and-english-names`. No production code.
- Next conversation needs to know: the work runs before the team accepts the SCRUM-41 findings. Steps .1–.10 hold under either session type; .11 (code verification) and .12 (server session) wait for acceptance. Login and the guard use only the `SessionStore` interface and read the role from the database on every request, so a switch to JWT touches `pg-session-store.ts` and `server.ts` only. `src/` and `auth-types.ts` are not changed in this ticket.
- Fragile / not covered: this file came from `origin/spike/SCRUM-41-auth-approach`, which still sits on the pre-rebase `chore/agent-workflow-and-english-names` (without SCRUM-39). When PR #11 is merged after this branch, or the other way round, `accounts_todo.md` conflicts; the version on this branch contains the whole spike version, so keep this one. `findings.md`, `permissions.md` and the spike's update to `architecture.md` are not on this branch; read them with `git show origin/spike/SCRUM-41-auth-approach:<path>`. The spike's leftover untracked files under `spikes/` show in `git status`; do not add them.

### 2026-11-24 · SCRUM-42.1
- Done: `backend/` with Fastify `buildApp(deps)` (empty `AppDeps`), `GET /health`, `loadConfig` (PG* variables and `PORT`, fails on a missing or invalid value), Postgres 17 in Compose on `127.0.0.1:54330` (password overridable with `POSTGRES_PASSWORD`), 7 `node:test` cases run sequentially. All stack dependencies (fastify, pg, argon2, tsx, typescript ~6.0, @types/node ^24, @types/pg) are installed now so later steps do not touch the lockfile. Root lint, typecheck and Jest ignore `backend/`.
- Next conversation needs to know: extend `AppDeps` instead of reading globals; tests close the app with `t.after`. Run `docker compose up -d` in `backend/` before database tests.
- Fragile / not covered: npm blocks install scripts of `argon2` and `esbuild`; the prebuilt argon2 binary works on this machine, another OS may need `npm install-scripts approve argon2`. Root `npx expo lint` reports 4 `import/no-unresolved` errors for `xlsx` in `src/data/import-file.ts` and `plan-parser.ts`; they exist without this change (SCRUM-39 area).

### 2026-11-24 · SCRUM-42.5
- Done: `SessionStore` (`issue`, `resolve` → user id or `undefined`, `revoke`, all async) in `backend/src/session/session-store.ts`; `AppDeps.sessionStore` is required; the memory store with random 32-byte base64url tokens lives only in `backend/test/support/`; 6 tests.
- Next conversation needs to know: `server.ts` passes a placeholder store whose methods reject with "SessionStore is not configured", so a locally started server answers sign-in with 500 until SCRUM-42.12 wires the Postgres store; test sign-in through `app.inject()` with the memory store. `buildApp` still names the parameter `_deps`; rename it when the first route uses it.
- Fragile / not covered: no expiry in the interface; SCRUM-42.12 handles it inside `resolve`. Revoking all sessions of a user (`revokeAllFor`) may be needed for K2.

### 2026-11-24 · SCRUM-42.3
- Done: `hashPassword` and `verifyPassword({ storedHash, password })` in `backend/src/accounts/password.ts` with explicit argon2id, m=19456 KiB, t=2, p=1 (OWASP minimum, recorded in `architecture.md` with the reason); verify fails closed (false on a malformed hash); 8 tests.
- Next conversation needs to know: call `verifyPassword` with the object parameter. SCRUM-42.4 should cap the password length so a huge input cannot burn argon2 CPU; SCRUM-42.7 verifies against a dummy hash for an unknown e-mail.
- Fragile / not covered: the parameters live in `ARGON2_PARAMS` and in `architecture.md`; change both together. Raising them later needs `argon2.needsRehash` on sign-in (not built).

### 2026-11-24 · SCRUM-42.2
- Done: `001_accounts.sql` with `app_user` (unique `lower(email)`, CHECK on `base_role`) and `role_assignment` (CHECK on `role`, free-text `scope`, `assigned_by` NULL only for the seed with `ON DELETE RESTRICT`, `created_at`, one active assignment per user, role and scope via a unique partial index with `NULLS NOT DISTINCT`); `runMigrations(pool)` with a `schema_migration` table, a session advisory lock and one transaction per file; `createPool` from `loadConfig`; 9 tests, each on its own throwaway database.
- Next conversation needs to know: look up accounts by `lower(email) = lower($1)` (or store the e-mail lower-cased) so the unique index is used. Migration files contain no `BEGIN`/`COMMIT` or `CONCURRENTLY`. `npm run migrate` was run on the dev `planner` database.
- Fragile / not covered: `NULLS NOT DISTINCT` needs Postgres 15+. The pool has no `error` handler; add one when `server.ts` wires the pool. The ERD conflict is in Open questions.

### 2026-11-24 · SCRUM-42.4
- Done: `POST /auth/sign-up` (201 `{ id, email, role, verified: false }`, no token; 400 `invalid-input`; 409 `email-taken` from the unique violation, race tested); server-side domain table with exact match and a local-part whitelist `^[a-z0-9._%+-]{1,64}$`; e-mail stored trimmed and lower-cased; password 10–256 characters; argon2id hash checked in the row; log redaction proved with a body-logging probe; 46 backend tests. Outside the step's file list, with reason: `app.ts` (`AppDeps { sessionStore, accounts: AccountsRepo, logger? }`, app-level error handler, `coerceTypes: false`), `server.ts` (pool → repo, pool `error` handler, SIGTERM/SIGINT shutdown), `health.test.ts` (stub repo), new `test/support/test-db.ts` (throwaway migrated database).
- Next conversation needs to know: extend `AccountsRepo` (e.g. `findByEmail`, role lookup) instead of passing a pool to routes. The app-level error handler maps any status below 500 to 400 `invalid-input` (413 kept) and logs it as warn; 5xx become 500 `internal`. Ajv does not coerce types anywhere, so numeric query or path parameters must be parsed explicitly. The domain table and the 10-character minimum repeat `EMAIL_DOMAINS` and the rule in `src/data/auth-rules.ts`; keep both in sync.
- Fragile / not covered: the whitelist rejects apostrophes and does not check dots; enough for PK addresses, not for general e-mail. `migrate.test.ts` still has its own copy of `createThrowawayDatabase` (refactor later). Redaction of `*.*.password` and `err.body` has no test. Shutdown in `server.ts` is not tested.

### 2026-11-24 · SCRUM-42.6
- Done: `POST /auth/sign-in` (200 `{ token, user: { id, email, role } }` with the token from `sessionStore.issue`; 401 `invalid-credentials` for an unknown e-mail or a wrong password; 403 `unverified` only after the right password, no session issued); pure `effectiveRole(baseRole, activeAssignmentRoles)`; `AccountsRepo.findByEmail` (one query, LEFT JOIN active assignments, `array_agg` with FILTER); `accountRoutes(app, { accounts, sessionStore })`; body schemas with `additionalProperties: false` (Fastify strips extra fields, it does not reject them); 65 backend tests.
- Next conversation needs to know: the unknown-e-mail and wrong-password branches share one `if`, so SCRUM-42.7 adds the dummy-hash verify there. `findByEmail` returns the password hash; SCRUM-42.9 needs its own lookup by id without the hash and can reuse `effectiveRole`. `effectiveRole` ignores `scope`.
- Fragile / not covered: a lecturer with an active `starosta` row becomes `starosta` (pinned by a test; the spike's permission matrix says only students become starosta, K2 decides). No log-redaction test for sign-in yet.

### 2026-11-24 · SCRUM-42.7
- Done: unknown e-mail, wrong password and any string that is not a PK address give 401 with a byte-identical body, content-type and content-length; an unknown or non-PK address is verified against a dummy argon2id hash (random password, same `ARGON2_PARAMS`, made once and warmed in `server.ts` before `listen`; a failed hash is not cached); non-PK addresses skip the database lookup, so a NUL byte never reaches Postgres; a counting verifier proves which hash is used on each path; sign-in log redaction probe; 74 backend tests. Outside the step's file list, with reason: `password.ts` (`createDummyHashProvider`, `getDummyHash`, `PasswordVerifier`), `app.ts` (optional `verifyPassword` in `AppDeps`, a test seam that production does not set), `server.ts` (warm-up only).
- Next conversation needs to know: count failures for SCRUM-42.8 in the shared `if (!account || !passwordOk)` branch, keyed by `normalizeEmail` also for non-PK addresses. Schema violations (wrong type, e-mail over 254, password over 256) still give 400 `invalid-input`.
- Fragile / not covered: constant time is not measured, only the call pattern. Accounts hashed with older parameters would verify at a different speed if `ARGON2_PARAMS` is raised without rehashing.

### 2026-11-24 · SCRUM-42.9
- Done: `registerGuard` in `backend/src/auth/guard.ts`, called first in `buildApp`. Every route declares `config.access` (`'public'` or a non-empty list of known roles); a missing or invalid declaration throws when the route is registered, and at request time anything but `'public'` without a valid list is denied (500, only the 404 handler passes). Bearer token → `sessionStore.resolve` → `AccountsRepo.findPrincipalById` (no hash) → `effectiveRole` on every request; 401 `unauthorized` for no, unknown or malformed token, a missing or unverified principal; 403 `forbidden` for a role outside the list; `request.principal`; `GET /auth/me` → `{ id, email, role }`; the app error handler keeps 401 and 403. 111 backend tests. Outside the step's file list, with reason: `routes.ts` (access on existing routes, `/auth/me`), `accounts-repo.ts` (lookup by id), repo stubs in `health.test.ts` and `sign-up.test.ts`, a "Route access" note in `architecture.md`.
- Next conversation needs to know: tests add test-only routes with `app.get(...)` after `buildApp` and before `ready()`; the guard covers them. Use `access: ['admin']` for SCRUM-42.10's admin-only test route. A locally started server still answers protected routes with 500 until SCRUM-42.12 replaces the placeholder session store.
- Fragile / not covered: a custom `setNotFoundHandler` would be unguarded. The Bearer regex (1–512 characters) may need tightening to the real token format in SCRUM-42.12.

### 2026-11-24 · SCRUM-42.10
- Done: `npm run seed:admin` (`seedAdmin(pool, { email, password })` plus the CLI) reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` only from the environment; password 10–256 in every environment; in one transaction it creates a verified account with an active `admin` assignment (`assigned_by` and `scope` NULL) using explicit `ON CONFLICT` targets; a rerun and two concurrent runs leave one account and one assignment; an existing verified account gets the assignment and keeps its password hash; an existing unverified account is refused with exit code 1 and nothing is written (otherwise someone who signed up on the admin's address first would become admin with their own password); the password never reaches stdout or stderr (CLI subprocess test); no demo accounts; the seeded admin signs in and gets 200 on an `access: ['admin']` test route. 17 tests.
- Next conversation needs to know: until SCRUM-42.11 an account becomes verified only through the seed or a manual database update.
- Fragile / not covered: the CLI exit code for the unverified-account refusal is not tested through the subprocess (same `catch` as the tested short-password path). The password limits are duplicated (see Open questions).

### 2026-11-24 · SCRUM-42.8
- Done: `AttemptLimiter` in `backend/src/accounts/attempt-limiter.ts` (pure, injected clock, sliding 15-minute window, 5 failures per normalized e-mail and 50 per `request.ip`, lazy sweep of expired keys); sign-in reserves a slot before the password check, so parallel requests cannot slip past the limit; over the limit 429 `too-many-attempts` with `Retry-After`, identical for known and unknown e-mails and without running argon2; a 200 clears the e-mail counter and returns its own IP slot; 403 `unverified`, a 5xx and a schema 400 do not count; the app error handler keeps 429; limits, reasons and accepted risks (deliberate lockout, distributed spraying, memory store lost on restart) in `architecture.md`. 157 backend tests.
- Next conversation needs to know: `AppDeps.attemptLimiter` is optional and defaults to a real in-memory limiter, so `server.ts` needs nothing. Behind a reverse proxy Fastify needs `trustProxy`, otherwise every user shares one IP counter.
- Fragile / not covered: tests that run many concurrent database queries can fail during throwaway-database teardown ("terminating connection due to administrator command"); the parallel limiter test now uses a non-PK address to avoid it, but other concurrent tests (the sign-up race) could hit it. The key count has no hard cap.

### 2026-11-29 · flaky backend teardown
- Done: fixed the "terminating connection due to administrator command" failures noted under SCRUM-42.8. `pg` `pool.end()` resolves before the client sockets close, so `DROP DATABASE ... WITH (FORCE)` terminated connections that were still closing and the 57P01 error reached whichever test was running. `createThrowawayDatabase` now waits for every client's `end` event before dropping; `migrate.test.ts` uses it instead of its own copy. A 150-round reproduction gave 92 uncaught 57P01 errors before the change and none after.
- Next conversation needs to know: create test databases only through `test/support/test-db.ts`.
- Fragile / not covered: the `server.ts` shutdown also relies on `pool.end()`; it was not checked.

### 2026-11-30 · merge of main (SCRUM-48 skeleton)
- Done: the accounts code now sits on the SCRUM-48 skeleton. Taken from `main`: config (`DATABASE_URL`, `backend/.env`, `TEST_DATABASE_URL`), pool, `node-pg-migrate` runner, test database helper, Compose file, lint and CI. `app.ts` and `server.ts` merged by hand: `AppDeps` needs `db`, `accounts` and `sessionStore`, and `/health` declares `access: 'public'`. `001_accounts.sql` became `0002_accounts.sql` with Up and Down sections; `migrate.test.ts` became `accounts-schema.test.ts` (the runner is covered by `db-scripts.test.ts`). Two SCRUM-48 tests changed: `db-scripts.test.ts` expects both migrations, `health.test.ts` and `config.test.ts` pass account stubs from `test/support/app-stubs.ts`. Lint, typecheck, `db:migrate` and 170 backend tests pass on a fresh PostgreSQL 17.
- Next conversation needs to know: tests need `TEST_DATABASE_URL`; the CLI tests set `DATABASE_URL` so a local `backend/.env` cannot point the seed at the development database. A development database from before the merge needs `npm run db:reset`, which deletes its data. SCRUM-49 asks for `email_verified_at`, a database rule against upper-case e-mails, an `email_domain_role` table (with `doktorant.pk.edu.pl`) and the `session` table; this branch has none of these.
- Fragile / not covered: no test starts `server.ts` (checked by hand: `/health` 200, `/auth/me` 401, sign-in 500 from the placeholder session store). Review finding still open: an empty e-mail and password on sign-in reach the password verify.

### 2026-11-30 · SCRUM-42.14 and SCRUM-42.15
- Done: `0003_session.sql` with its schema tests (design reasons in `architecture.md`, "Session table"); sign-in rejects empty or blank fields with 400 before the limiter and argon2, which closes the review finding noted in the entry above. 179 backend tests, lint and typecheck pass; `0003` was rolled back and applied again.
- Next conversation needs to know: SCRUM-42.12 stores `sha256(token)` as 32 raw bytes, passes `created_at`, `last_used_at` and `expires_at` from its injected clock, enforces the 90-day cap itself, and needs a way to revoke all sessions of a user for sign-out-all. Every new migration also changes the expected list in `db-scripts.test.ts` (a SCRUM-48 test).
- Fragile / not covered: nothing deletes expired or revoked sessions.

### 2026-11-30 · SCRUM-42.12
- Done: `createPgSessionStore(pool, { now })` wired in `server.ts`; `SessionStore.revokeAll`; the guard keeps the token on the request; `POST /auth/sign-out`, `POST /auth/sign-out-all` and `POST /admin/users/:id/sign-out`. 196 backend tests, lint and typecheck pass. The sign-in and guard tests were also run once against the PostgreSQL store (35 of 35) through temporary copies that are not committed. A running server completes sign-in, `me` and sign-out.
- Next conversation needs to know: the endpoint contract, including the admin sign-out path, is still not approved by Kacper Korpacki. The password reset of SCRUM-52 should call `revokeAll`.
- Fragile / not covered: sign-out with an expired or revoked token answers 401, so the app must drop its token on any 401. Web has no CORS yet (SCRUM-53). Expired and revoked rows pile up.

### 2026-12-01 · SCRUM-54 bootstrap
- Done: switched to `main`, pulled latest `origin/main` (`b41461b`), created branch `feat/SCRUM-54-email-verification-and-session`, and wrote steps `SCRUM-54.1`–`SCRUM-54.6` from the SCRUM-54 Jira description, acceptance criteria (AC1–AC7), SCRUM-41 findings, SCRUM-42 backend error codes, and the SCRUM-49 `email_verification` schema. No production code written.
- Next conversation needs to know: start with `SCRUM-54.1` (`src/data/auth-rules.ts`, `src/data/auth-messages.ts`, `src/data/__tests__/auth-rules.test.ts`). Kacper Korpacki is the sole owner of `src/services/auth-types.ts` in this sprint. `src/hooks/use-network-status.ts` (wrapping `expo-network`) already exists for `SCRUM-54.3`; `src/services/plan-storage.ts`, `src/state/schedule-store.tsx` and `src/state/plan-personalization.tsx` hold stored plan state and must remain untouched on 401 sign-out. `StepHeader` from `@/components/ui` is used by `sign-up.tsx` and `group-choice.tsx` and should be reused in `verify-email.tsx`.
- Fragile / not covered: SCRUM-52 is not started yet, so the contract in `SCRUM-54.2` follows SCRUM-41/SCRUM-42/SCRUM-49 conventions and may need minor field-name alignment when SCRUM-52 + C6 HTTP integration lands. `src/services/auth-types.ts` is imported by `group-changes`, `group-messages`, `notifications`, `room-proposals`, `account`, `settings`, `session-storage*`, and `home-route` for `AuthUser`/`UserRole`/`AuthSession` — keep those three types backward-compatible so unrelated modules do not break.
