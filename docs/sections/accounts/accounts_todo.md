# accounts todo

Epic: SCRUM-36 Accounts, roles and authorization · Created 2026-11-24 by the bootstrap conversation.
Sources: SCRUM-36, SCRUM-41, SCRUM-42, SCRUM-33, SCRUM-31; Confluence "atrybuty jakosciowe", "18.11", "Model danych (ERD)", "Otwarte kwestie i ryzyka".

## Current state
Ticket in progress: SCRUM-41 (all steps done, findings await team acceptance) · Branch: spike/SCRUM-41-auth-approach (created 2026-11-24 from `chore/agent-workflow-and-english-names`, because the section docs are not on `main` yet) · Next step: the user posts `spikes/SCRUM-41-auth/findings.md` to Jira; SCRUM-42 steps are written after the team accepts it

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
Steps are added after the SCRUM-41 findings are accepted, one acceptance criterion per step (section `AGENTS.md`). The backend directory does not exist yet; its name is fixed by this ticket.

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

## Handoff log
### 2026-11-24 · bootstrap
- Done: created this file with SCRUM-41 steps; SCRUM-42 and K2 have headings only. Branch `spike/SCRUM-41-auth-approach` created from `chore/agent-workflow-and-english-names`.
- Next conversation needs to know: conflicts found and left for the spike: the ticket default says JWT, Confluence says server session (SCRUM-41.6 decides); Confluence lists three PK domains, `EMAIL_DOMAINS` in the app has two (SCRUM-41.2); the ticket says SCRUM-43 and SCRUM-44 should be built "without rework" but both are done on the mock, so SCRUM-41.8 lists what they must change; the 18.11 note plans an eHMS/USOS button on the login screen, while the SCRUM-33 comment says PK has no USOS (SCRUM-41.1). The "Otwarte kwestie i ryzyka" page (October, Next.js and PWA) is superseded by the ROADMAP.
- Fragile / not covered: `main` already has SCRUM-39 merged and does not have the section docs or the English route names; this branch and `spike/SCRUM-40-ocr-spike` both build on the unmerged `chore/agent-workflow-and-english-names`, so that branch must be merged first or both PRs will carry its commit. Untracked files under `spikes/` from the SCRUM-40 spike (venvs, tessdata) appear in `git status` on this branch because their `.gitignore` lives on the SCRUM-40 branch; do not add them.

### 2026-11-24 · SCRUM-41.1–SCRUM-41.8
- Done: `research.md` (login methods, PK domains and roles, session comparison), `permissions.md` (15 actions × 4 roles, 9 assumptions), the POC in `spikes/SCRUM-41-auth/` (Postgres schema, argon2id seed, login, server-session and JWT variants behind one `SessionStrategy`, 23 `node:test` cases), `findings.md` (paste-ready Jira comment), the "Target" table and "Open questions" in `architecture.md`. Root lint, typecheck and Jest ignore `spikes/`.
- Next conversation needs to know: the recommendation is own accounts with a PK e-mail code, roles from the domain plus admin-made `role_assignment` rows, first admin seeded from env, server-side opaque session (30 days sliding, 90-day cap); it departs from the ticket's JWT default and needs team acceptance before SCRUM-42 steps are written. `findings.md` lists what SCRUM-43 and SCRUM-44 must change (verification-code step, role derived from the domain, `doktorant.pk.edu.pl`, 401 handling in `session.tsx`).
- Fragile / not covered: `doktorant.admin.pk.edu.pl` and Entra ID at PK are unconfirmed; the session cost is not benchmarked; sliding expiry and session cleanup are not built in the POC. The POC tests need the Compose Postgres on port 54329 and run sequentially because they share one database. The Jest ignore pattern is `/spikes/`, not `<rootDir>/spikes/`, because Jest mangles `<rootDir>` under a `.claude` path.
