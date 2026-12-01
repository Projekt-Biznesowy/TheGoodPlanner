# accounts todo

Epic: SCRUM-36 Accounts, roles and authorization · Created 2026-11-24 by the bootstrap conversation.
Sources: SCRUM-36, SCRUM-41, SCRUM-42, SCRUM-33, SCRUM-31; Confluence "atrybuty jakosciowe", "18.11", "Model danych (ERD)", "Otwarte kwestie i ryzyka".

## Current state
Ticket in progress: SCRUM-53 (due 2026-12-02), all steps done · Branch: feat/SCRUM-53-authorization-module (created 2026-11-30 from `feat/SCRUM-42-role-based-sign-in`, local only) · Next step: the user commits, waits for PR #14 to merge, then opens the SCRUM-53 pull request and posts the Jira comment. SCRUM-42 is in review (PR #14, changes requested); its state is in the line below.

~~Ticket in progress: SCRUM-41 (all steps done, findings await team acceptance) · Branch: spike/SCRUM-41-auth-approach (created 2026-11-24 from `chore/agent-workflow-and-english-names`, because the section docs are not on `main` yet) · Next step: the user posts `spikes/SCRUM-41-auth/findings.md` to Jira; SCRUM-42 steps are written after the team accepts it~~ (2026-11-24: superseded, the user started SCRUM-42 locally before the team accepted the findings, to meet the deadline)

Ticket in progress: SCRUM-42 · Branch: feat/SCRUM-42-role-based-sign-in (pushed, draft PR #14, `main` with SCRUM-48 merged in on 2026-11-30) · Next step: SCRUM-42.13 (endpoint description and draft Jira comment); its dependency on SCRUM-42.11 is gone, because that step moved to SCRUM-52. ~~SCRUM-42.12 (session store and sign-out) on the `session` table from SCRUM-42.14~~ (2026-11-30: done). The user decided on 2026-11-30 to write that table here; Kacper Korpacki, who has SCRUM-49, still needs to be told. The ticket (updated 2026-11-27) confirms the server-side session and moves the e-mail code (SCRUM-42.11) to SCRUM-52.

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

### SCRUM-53 Central authorization module, permission matrix tests and security notes
Acceptance criteria: (AC1) a table-driven test passes for every cell of the 15 × 4 matrix (allow, deny, allow-if-owner); (AC2) an action outside the matrix gets 403 for every role; (AC3) a lecturer acting on another lecturer's class gets 403; (AC4) `docs/sections/accounts/security.md` gives every threat a mitigation and a linked test, with no empty cells; (AC5) the logs of a sign-in contain no password, token or code. The description also asks for security headers and CORS limited to the app's origins.

Rules for every SCRUM-53 step:
- Work on `feat/SCRUM-53-authorization-module`. It is stacked on SCRUM-42: when PR #14 changes or merges, merge that into this branch before the next step. The SCRUM-53 pull request goes to `main` only after PR #14 is merged.
- Backend only. `src/` and `auth-types.ts` do not change. No migrations: the schedule, group and lecturer tables belong to SCRUM-49 and SCRUM-50.
- The permission module is pure: it receives facts about the caller and the resource and never queries the database. Each later domain ticket loads those facts for its own endpoints.
- No product endpoints for plan, groups, changes or proposals. API behavior is proved with test-only routes, as in SCRUM-42.9.
- Fail closed: an unknown action, a missing resource or a missing fact means deny.
- Read the Fastify docs for the installed major version before touching hooks or adding a plugin.

Order: .1 → .2 → .3 → .4 is one chain. .5 → .6 → .7 is a second chain that does not wait for the first; its steps all edit `app.ts`, so they run one after another. .8 needs both chains, .9 closes the ticket.

- [x] SCRUM-53.1 Permission matrix moved to the section docs
  - Files: `docs/sections/accounts/permissions.md`, `docs/sections/accounts/architecture.md` (a link to it)
  - Source: `git show origin/spike/SCRUM-41-auth-approach:spikes/SCRUM-41-auth/permissions.md`
  - Done when: 15 rows × `student`, `starosta`, `lecturer`, `admin`; every cell is `allow`, `deny` or `allow-if-owner`; every row has a stable action id (`sign-up`, `sign-in`, `import-plan`, `choose-own-groups`, `request-group-change`, `decide-group-change`, `edit-group-assignments`, `read-own-plan`, `export-own-plan`, `edit-teams-link`, `submit-change-notice`, `propose-room-change`, `decide-room-proposal`, `read-own-notifications`, `assign-starosta`) and its ownership rule; each of the 9 assumptions has an answer marked "confirmed by the team" or "default, not confirmed"; actions that exist in the product but not in the matrix are listed as gaps and stay denied.
  - Depends on: none (team answers: see Open questions; without them the spike's values are the default)
- [x] SCRUM-53.2 Pure permission module with the table-driven test (AC1)
  - Files: `backend/src/auth/permissions.ts`, `backend/test/permissions.test.ts`
  - Done when: `can(caller, action, resource)` decides all 60 cells; the expected table is written out in the test from `permissions.md` and not imported from the module (otherwise the test compares the code with itself); every `allow-if-owner` cell is tested for the owner, a non-owner, a missing resource and a missing fact; two absent ids never count as a match (a lecturer with no linked record against a class with no lecturer is denied); an unknown action is denied, including `constructor`, `toString` and `__proto__`; the row rules hold (groups are chosen once, a starosta cannot decide their own group change request).
  - Depends on: SCRUM-53.1
- [x] SCRUM-53.3 The guard enforces actions: role check and 403 for an unknown action (AC2)
  - Files: `backend/src/auth/guard.ts`, `backend/src/auth/permissions.ts`, `backend/test/authorization.test.ts`
  - Done when: a route can declare `config.access` as `{ action }` next to `'public'` and a role list; the role-list check also goes through the permission module, so one module decides; a `deny` cell gets 403 before the handler runs; a test-only route with an action outside the matrix gets 403 for all four roles; a route with no declaration still fails at start; the existing guard and route-access tests pass unchanged.
  - Depends on: SCRUM-53.2
- [x] SCRUM-53.4 Ownership check over HTTP (AC3)
  - Files: `backend/src/auth/guard.ts`, `backend/test/ownership.test.ts`, `backend/test/route-access.test.ts`; `docs/sections/accounts/architecture.md` (how a route declares an action and its resource loader)
  - Done when: a route whose action has any `allow-if-owner` cell must declare a resource loader, or the app fails at start (a forgotten check cannot leave a route open); the guard runs the loader after validation and before the handler; a lecturer gets 403 on another lecturer's class and 200 on their own; a resource that does not exist gets the same 403, so the answer does not reveal what exists; the handler is not called on 403.
  - Depends on: SCRUM-53.3
- [x] SCRUM-53.5 Security headers on every response
  - Files: `backend/src/app.ts`, `backend/test/security-headers.test.ts`, `backend/package.json` and `backend/package-lock.json` if a plugin is added
  - Done when: responses with 200, 401, 403, 404 and 500 carry the chosen headers (proposed: `X-Content-Type-Options`, `Content-Security-Policy` for a JSON API, `Referrer-Policy`, `Strict-Transport-Security`, `Cache-Control: no-store`); each header and its reason, with the OWASP source, is recorded in `architecture.md`.
  - Depends on: none
- [x] SCRUM-53.6 CORS limited to the app's origins
  - Files: `backend/src/config.ts`, `backend/src/app.ts`, `backend/src/server.ts`, `backend/test/cors.test.ts`, `backend/test/config.test.ts`, `backend/.env.example`, `backend/README.md`, `backend/package.json` and `backend/package-lock.json` if a plugin is added
  - Done when: the allowed origins come from an environment variable (proposed `CORS_ORIGINS`); `*` is refused at start; with the variable empty no origin is allowed; a preflight from a listed origin succeeds without a token and allows `Authorization`; an unlisted origin gets no CORS headers; a request without `Origin` (the phone app) works as before. Check how the preflight route of a plugin meets the guard, which rejects any route without `config.access`.
  - Depends on: SCRUM-53.5 (same file)
- [x] SCRUM-53.7 No password or token in the logs (AC5)
  - Files: `backend/src/app.ts`, `backend/test/log-redaction.test.ts`
  - Done when: with the logger writing to a captured stream, a successful sign-in, a failed one, `GET /auth/me`, a sign-out and a forced 500 produce output that contains neither the password, nor the issued token, nor the `Authorization` value, nor the password hash; the test fails when the redaction is removed (checked once by hand and noted in the handoff). One-time codes do not exist yet (see Open questions).
  - Depends on: SCRUM-53.6 (same file)
- [x] SCRUM-53.8 Security note (AC4)
  - Files: `docs/sections/accounts/security.md`, `backend/test/sql-injection.test.ts`, other tests under `backend/test/` for threats that have none
  - Done when: one table row each for password guessing, account enumeration, token theft, role escalation, SQL injection, leaked secrets and XSS with the token in `localStorage`; columns: threat, mitigation, test (file and test name), residual risk; no empty cell; every named test exists and passes; what is not mitigated is written as not mitigated, in particular `409 email-taken` on sign-up, which reveals that an account exists.
  - Depends on: SCRUM-53.4, SCRUM-53.7
- [x] SCRUM-53.9 Documentation and ticket close
  - Files: `backend/README.md`, `AGENTS.md` (the permission module moves from "Planned" to "Exists"), `docs/sections/accounts/architecture.md`
  - Done when: backend lint, typecheck and tests pass; the documents describe what was built; the user has a paste-ready Jira comment that checks AC1–AC5 against named tests and lists the open assumptions, and a pull request proposal.
  - Depends on: SCRUM-53.8, PR #14 merged

### K2 Admin assigns and revokes the starosta role
~~No Jira ticket yet.~~ (2026-11-30: SCRUM-55, due 2026-12-09, depends on SCRUM-49 and SCRUM-53. No steps yet.)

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

- [ ] The 9 assumptions of the permission matrix (team, SCRUM-53). Defaults until answered: (1) admin cannot approve group changes or edit groups; (2) a starosta's scope is a group or a year; (3) a lecturer does not choose groups; (4) a starosta cannot approve their own request; (5) admin cannot edit a Teams link or submit a change notice for a lecturer; (6) a starosta cannot edit or withdraw a room proposal; (7) only the admin reads the import report and re-imports; (8) there is no "assign admin" action; (9) an unlinked lecturer has an empty plan and owns nothing.
- [ ] Matrix gaps: group messages (SCRUM-69), the plan browser reading classes outside own groups (SCRUM-63), account deletion (SCRUM-65) and the admin sign-out of another user (SCRUM-42) are not among the 15 actions (team; SCRUM-53). Until added they are denied as actions; the admin sign-out route keeps its role list.
- [ ] One effective role per account (`admin` before `starosta` before the base role) means a lecturer who is also admin loses the lecturer actions, for example submitting a change notice for their own class (team; SCRUM-53). The default keeps the current behavior.
- [ ] Does a test-only route satisfy "the API answers 403" for AC2 and AC3, given that no class endpoints exist yet? (QA and reviewer; SCRUM-53). Default: yes.
- [ ] SCRUM-52 allows development e-mails on the console, which would put one-time codes in the backend log, against AC5 of SCRUM-53 (team; SCRUM-52). Proposed: a local inbox instead of the log.
- [ ] `409 email-taken` on sign-up reveals that an account exists; the fix changes the contract and belongs to the verification flow (team; SCRUM-52, SCRUM-54).
- [ ] XSS and leaked secrets are mitigated partly outside the backend: what counts as the linked test, and where does the web app get its Content-Security-Policy? (team; SCRUM-53.8, hosting)
- [ ] Which web origins the app uses in development and in the demo (team; SCRUM-53.6, demo hosting).
- [ ] The proposed data model in PR #20 (SCRUM-47) differs from the built accounts schema: no `app_user.base_role` (base roles are `role_assignment` rows), upper-case role enums, `email_verified_at`, `is_active`, `absolute_expires_at` in `session`, starosta scope as `cohort_id` or `student_group_id` (team; PR #20, SCRUM-49). The permission module is not affected; the principal lookup is.
- [ ] PR #14 has changes requested, with the list sent outside GitHub (user; PR #14). Changes to the guard or the schema affect SCRUM-53.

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

### 2026-11-30 · SCRUM-53 planning
- Done: steps SCRUM-53.1–SCRUM-53.9 and the open questions, from SCRUM-53, SCRUM-36, the SCRUM-41 matrix, Confluence "atrybuty jakosciowe" 2.4 and the backend on the SCRUM-42 branch. No production code.
- Next conversation needs to know: read the "Rules for every SCRUM-53 step" block first. The matrix file is not on this branch; read it with the `git show` command in SCRUM-53.1. SCRUM-55 waits for this module.
- Fragile / not covered: the branch is stacked on unmerged SCRUM-42. The ticket's Definition of Done asks for a staging deployment and no staging environment exists.

### 2026-12-01 · SCRUM-53.1–SCRUM-53.9
- Done: `permissions.md` (15 × 4 matrix with predicates over named facts, 9 assumptions as "default, not confirmed", gaps); pure `can` module with `cellFor`, `requiresOwnership`, `isRole`, `roleListAllows` and a literal table test; guard with three access forms (`'public'`, role list, `{ action, resource }`), role cell in `onRequest`, ownership in `preHandler` after validation, one 403 for not-found, non-owner and client errors of the loader, start-up failure for an owner action without a loader, frozen access copies; security headers through `onSend` and `frameworkErrors`, route values win; CORS from `CORS_ORIGINS` with `@fastify/cors` 11, no wildcard, no credentials, unlisted origins get no CORS headers; log redaction (path list, error serializer with scrubbing and a cause chain, query string cut from logged URLs, custom not-found handler); `security.md` with 10 threats and verified test citations; README, root `AGENTS.md` and `architecture.md` updated. 430 backend tests, lint and typecheck pass. Each step was built by one agent and reviewed by another; review findings were fixed before the next dependent step.
- Next conversation needs to know: domain tickets declare `{ action, resource }` on their routes and supply `callerFacts` (lecturer id, starosta scope, group choice) in `buildApp`; until then ownership denies everyone. A loader answers "not found" by returning `undefined` or throwing a 4xx. SCRUM-52 must add its code field names to the redact list and the log test, and must not print codes. The Jira comment and PR draft were written to a scratchpad file outside the repo and handed to the user. Local tests ran with a separate database role `scrum53_agent` on the Compose Postgres, because `backend/.env` is absent.
- Fragile / not covered: proven with test-only routes only. `trustProxy` is not set. The custom not-found handler is unguarded on purpose and must only answer 404. Redact keys are case-sensitive and stop at depth 2. The branch is stacked on unmerged SCRUM-42.
