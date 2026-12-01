# Accounts and roles: AGENTS.md

Rules for the accounts section. The root `AGENTS.md` applies in full. Design detail is in `architecture.md` next to this file; the step plan is in `accounts_todo.md`.

## Scope

- Jira: epic SCRUM-36 "Accounts, roles and authorization".
  - SCRUM-41 spike: login method, account verification, roles (timebox 2 days, hard stop 2026-11-20; default if unanswered: own accounts with PK e-mail verification, roles in the database, JWT).
  - SCRUM-42 story: sign in with a role-based account on the backend.
  - Done: SCRUM-43 (login and onboarding screens on the mock), SCRUM-44 (role routing and session on the mock).
- ROADMAP: K1 accounts and login, K2 admin assigns and revokes the starosta role, C2 login flow and session in the app, J2 onboarding, J5 starosta assignment screen.
- Out of scope (epic): Google or Microsoft login unless SCRUM-41 recommends it, e-mail notifications, the "osoba komunikatywna" role, profile editing and account deletion.

## Read before starting

- Jira SCRUM-36, SCRUM-41, SCRUM-42 with their acceptance criteria.
- Confluence: "atrybuty jakosciowe" sections 2.1–2.4 (own accounts, PK domain verification by code, server-side session, role and ownership authorization with default deny); the 18.11 note (what the app already does and what remains for the backend); "Model danych (ERD)" tables `uzytkownik`, `przypisanie_roli`, `prowadzacy`.
- Code: `src/services/auth-types.ts` (the contract), `src/services/auth.ts`, `src/services/auth-mock.ts`, `src/services/session-storage*.ts`, `src/state/session.tsx`, `src/state/home-route.ts`, `src/data/auth-rules.ts`.

## Owned paths

Frontend: `src/services/auth*.ts`, `src/services/session-storage*.ts`, `src/state/session.tsx`, `src/state/session-lifecycle.ts`, `src/state/home-route.ts`, `src/data/auth-*.ts`, `src/data/mock-accounts.ts`, the routes `src/app/index.tsx`, `src/app/sign-up.tsx`, `src/app/verify-email.tsx`, `src/app/group-choice.tsx`, and the starosta assignment part of `src/app/admin/`.
Backend: the accounts module, once the backend directory exists.

## Session workflow

- **Bootstrap:** read the SCRUM-41 findings first. If the spike has no recommendation, the first steps are the spike itself; SCRUM-42 steps wait for it.
- **Spike steps (SCRUM-41):** research and a minimal POC (two roles, login, one protected endpoint), no UI and no production code. The deliverable is a findings draft for the ticket: login method, role source, starosta and admin assignment, token type, storage and offline session length, and a draft permission matrix (role × MVP action). Hand the draft to the user; do not edit the ticket.
- **Backend steps (SCRUM-42):** one acceptance criterion per step where possible: registration and verified login → generic error and attempt limiting → role check returning 403 → salted password hashes (bcrypt or argon2) → admin seed script. Each step comes with its API test.
- **Frontend steps:** change `auth-types.ts` only together with the contract (contract-integration section). Switching `auth.ts` from the mock to HTTP is one step of C6, done when SCRUM-42 is merged.

## Section checks

- Root definition of done.
- Backend: every protected endpoint has a test for an allowed role and a forbidden one (403), as the epic's success metric requires.
- Frontend: `home-route`, `session-storage` and `auth-mock` tests stay green.

## Rules

- The error for wrong credentials never reveals whether the e-mail exists.
- Passwords are never logged, returned or stored in plain text; tokens only in `expo-secure-store` (web: `localStorage` fallback, already in `session-storage.web.ts`).
- E-mail domains per role are defined in one place (`EMAIL_DOMAIN_ROLES` in `src/data/auth-rules.ts`); the backend repeats the check, because client validation is only UX.
- A route guard in the app is not a permission check. Every rule in the permission matrix is enforced by the server.
- The `signInDemo` path exists only in the frontend mock. Backend dev/test demo accounts are seeded only by `db:seed` (blocked when `NODE_ENV=production`, password from `SEED_DEMO_PASSWORD` with no hardcoded default), never by `seed:admin`.

## Handoffs

- Contract-integration: the auth endpoints and payloads in the Phase 0 contract; C6 switches login first.
- Schedule: `saveGroupChoice` and the group-change request approved by the starosta.
- Changes-notifications: the permission matrix decides who may submit notices and proposals.
