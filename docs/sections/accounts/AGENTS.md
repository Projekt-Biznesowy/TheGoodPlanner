# Accounts and roles: AGENTS.md

Rules for the accounts section. Root [`AGENTS.md`](../../../AGENTS.md) applies in full. Design detail is in [`architecture.md`](./architecture.md) (plus companion references `auth-security-details.md`, `email-codes-design.md`, `password-reset-and-endpoints.md`, `starosta-endpoints.md`), the permission matrix in [`permissions.md`](./permissions.md), the threat table in [`security.md`](./security.md), and the active plan in [`accounts_todo.md`](./accounts_todo.md).

## Scope

- **Jira:** epic `SCRUM-36` "Accounts, roles and authorization" (done: `SCRUM-41`–`SCRUM-44`, `SCRUM-49`, `SCRUM-52`–`SCRUM-55`, `SCRUM-75`).
- **Requirements (`docs/product/srs.md`):** `KON-01`–`KON-04`, `R2`, `R3` (PK-domain accounts, 6-digit SMTP verification and password reset, server-side sessions, default-deny authorization, starosta assignment/revocation, onboarding, and account/local-cache deletion).
- **Out of scope:** Google/Microsoft/eHMS/USOS SSO in MVP, e-mail notifications, the "osoba komunikatywna" role, and general profile editing. *(Local offline cache deletion is implemented; backend account deletion endpoint is planned as a follow-up to `SCRUM-65`.)*

## Read before starting

- Active Jira ticket and acceptance criteria.
- Section docs: [`architecture.md`](./architecture.md), [`permissions.md`](./permissions.md), [`security.md`](./security.md), and active sections of [`accounts_todo.md`](./accounts_todo.md).
- Physical DB schema: [`docs/database/AGENTS.md`](../../database/AGENTS.md) and `backend/migrations/0002`–`0004`, `0007`, `0010`.
- Code: `src/services/auth*.ts`, `src/services/session-storage*.ts`, `src/state/session.tsx`, `src/state/session-lifecycle.ts`, `src/state/home-route.ts`, `src/data/auth-*.ts`, `backend/src/accounts/`, `backend/src/auth/`, `backend/src/session/`, `backend/src/mail/`.

## Owned paths

- **Frontend:** `src/services/auth*.ts`, `src/services/session-storage*.ts`, `src/services/role-assignments*.ts`, `src/state/session.tsx`, `src/state/session-lifecycle.ts`, `src/state/pending-verification.ts`, `src/state/home-route.ts`, `src/data/auth-*.ts`, `src/data/role-assignments.ts`, `src/data/mock-accounts.ts`, routes `src/app/index.tsx`, `src/app/sign-up.tsx`, `src/app/verify-email.tsx`, `src/app/group-choice.tsx`, and starosta assignment screens in `src/app/admin/`.
- **Backend:** `backend/src/accounts/`, `backend/src/auth/`, `backend/src/session/`, `backend/src/mail/`.

## Section checks

- Root frontend and/or backend Definition of Done.
- Backend: every protected endpoint declares `config.access` and has tests for allowed roles, forbidden roles (`403`), and foreign/nonexistent resources (`403`); security mitigations stay synced with [`security.md`](./security.md).
- Frontend: `home-route`, `session-storage`, `session-lifecycle`, `auth`, `auth-mock`, and `auth-http` tests stay green.

## Rules

- Wrong-credentials errors on sign-in never reveal whether an e-mail exists (`401 invalid-credentials`).
- Passwords (`10–256` chars) are hashed with `argon2id` only (OWASP parameters in `backend/src/accounts/password.ts`) and are never logged, returned, or stored in plain text. Session tokens are opaque 32-byte random values stored as SHA-256 hashes in PostgreSQL (`session`); client tokens live in `expo-secure-store` (`localStorage` fallback on web).
- Allowed PK domains live in `EMAIL_DOMAIN_ROLES` (`src/data/auth-rules.ts`) for UX and in `email_domain_role` in PostgreSQL (`student.pk.edu.pl`, `doktorant.pk.edu.pl` → `student`; `pk.edu.pl` → `lecturer`) as the server source of truth.
- Route guards in `src/state/home-route.ts` are navigation only; every rule in [`permissions.md`](./permissions.md) is enforced server-side.
- `signInDemo` exists only in the frontend mock (`EXPO_PUBLIC_API_URL` unset). Backend demo accounts are seeded only by `db:seed` (blocked when `NODE_ENV=production`, requires `SEED_DEMO_PASSWORD`); production uses `seed:admin`.

## Handoffs

- **Contract-integration:** auth integration (`SCRUM-56`) is live; next integration is `src/services/role-assignments.ts` → `/admin/starostas` (see [`starosta-endpoints.md`](./starosta-endpoints.md)).
- **Schedule:** `PUT /users/me/groups` (`choose-own-groups`) and group-change requests approved by the starosta.
- **Changes-notifications:** permission matrix and lecturer-to-class ownership govern change notices and room proposals.
