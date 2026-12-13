# Accounts and roles: architecture

> Companion detail references (split so each file stays under the 24 KB per-file context cap):
> - Rate limiting, security headers, CORS, and log redaction: [`auth-security-details.md`](./auth-security-details.md)
> - One-time e-mail codes, SMTP delivery, sign-up, verification, and resend limits (`SCRUM-52`): [`email-codes-design.md`](./email-codes-design.md)
> - Password reset, auth endpoints summary, and frontend contract notes (`SCRUM-52`/`SCRUM-56`): [`password-reset-and-endpoints.md`](./password-reset-and-endpoints.md)
> - Starosta role endpoints and migration `0010` (`SCRUM-55`): [`starosta-endpoints.md`](./starosta-endpoints.md)

## Purpose

Users sign in with their own account and get one of four roles. Each role can see and change only what the permission matrix allows, and the API rejects everything else (SCRUM-36).

## Current state (frontend, mock fallback + HTTP auth integration in SCRUM-56)

```
screens (index, sign-up, verify-email, group-choice)
   │ useRequest (busy / failed), useCountdown (resend cooldown), pending-verification.ts (in-memory password)
   ▼
SessionProvider (src/state/session.tsx) ◄── useNetworkStatus (offline / online)
   │ ── createSessionLifecycle (src/state/session-lifecycle.ts)
   │ ── loadSession / saveSession / clearSession
   │    (session-storage.ts: expo-secure-store, session-storage.web.ts: localStorage)
   ▼
authService (src/services/auth.ts)
   │  └─ isMockAuth / isDemoSignInAvailable (gates "KONTA DEMO")
   │  ├─ EXPO_PUBLIC_API_URL unset/blank ──► auth-mock.ts
   │  └─ EXPO_PUBLIC_API_URL configured  ──► auth-http.ts ──► http-client.ts ──► Fastify /auth/*
   └─ auth-rules.ts (EMAIL_DOMAIN_ROLES, roleForEmail, 6-digit code validators)
   ▼
routeAccessFor / homeFor (src/state/home-route.ts) ──► <Stack.Protected> in src/app/_layout.tsx
```

- **Contract `AuthService` (`src/services/auth-types.ts`, updated in SCRUM-54 and SCRUM-56):**
  - Methods: `signIn`, optional `signInDemo?`, `signUp`, `verifyEmail`, `resendCode`, `signOut`, `getCurrentUser`, `requestPasswordReset`, `confirmPasswordReset`, `saveGroupChoice`.
  - Transport & server errors: `AuthTransportError = 'network-error' | 'server-error'` is part of every auth result union (`SignInResult`, `SignUpResult`, `VerifyEmailResult`, `CodeDispatchResult`, `ConfirmPasswordResetResult`, `CurrentUserResult`, `SignOutResult`) so screens never rely on thrown exceptions.
  - Sign-up (`SignUpInput` sends only `{ email, password }` to `POST /auth/sign-up`): `signUp` returns `{ ok: true, status: 'pending-verification', email, role, expiresInSeconds, resendAfterSeconds }` without issuing a session; errors are `'unsupported-domain' | 'email-taken' | 'resend-cooldown' | 'invalid-input' | AuthTransportError` (`resend-cooldown` includes `retryAfterSeconds`).
  - Verification and password reset (`VerificationPurpose = 'email-verify' | 'password-reset'`): `VerifyEmailInput` includes `password` (supplied from `src/state/pending-verification.ts` in memory or via the fallback `"Hasło do konta"` field in `verify-email.tsx`). `verifyEmail` returns `VerifyEmailResult` (issues `AuthSession` on success), `requestPasswordReset` and `resendCode` return `CodeDispatchResult` (`'invalid-input' | 'resend-cooldown'` with `retryAfterSeconds`), and `confirmPasswordReset` revokes active sessions and returns `ConfirmPasswordResetResult`. Code confirmation errors (`CodeVerifyError`) are `'invalid-code' | 'code-expired' | 'code-blocked' | 'too-many-attempts' | 'invalid-input' | AuthTransportError`. `formatWaitDuration` / `resendCooldownMessage` in `src/data/auth-messages.ts` format waits above 60 s (up to 86 400 s = 24 h) in minutes and hours.
  - Sign-in, sign-out & "who am I": `signIn` returns `SignInResult` (with `AuthResult` kept as a backward-compatible alias); `SignInError` is `'invalid-credentials' | 'unverified' | 'too-many-attempts' | 'invalid-input' | AuthTransportError`. `getCurrentUser(token)` returns `{ ok: true, user, profileSource? }` or `{ ok: false, error: 'unauthorized' | AuthTransportError }`. `signOut(token)` returns `SignOutResult` (`{ ok: true } | { ok: false, error: 'unauthorized' | AuthTransportError }`).
  - **Team note on `src/services/auth-types.ts` (SCRUM-56):** `AuthUser`, `UserRole`, and `AuthSession` stay backward-compatible across domain modules (`group-changes`, `group-messages`, `notifications`, `room-proposals`, `account`, `settings`, `session-storage*`, `home-route`). Because backend responses return minimal `{ id, email, role }`, `auth-http.ts` hydrates `name` from `pending-verification.ts`, interim per-user profile storage, or `deriveNameFromEmail(email)`, returns `profileSource: 'minimal'` on `GET /auth/me` so `mergeRefreshedUser` in `session-lifecycle.ts` preserves local `name`/`field`/`groups`, and persists `saveGroupChoice` locally until C6 groups integration.
- **Domain-derived roles (`src/data/auth-rules.ts`):** `EMAIL_DOMAIN_ROLES` maps `student.pk.edu.pl` -> `student`, `doktorant.pk.edu.pl` -> `student`, `pk.edu.pl` -> `lecturer`. `roleForEmail(email)` rejects non-PK and look-alike domains; `sign-up.tsx` shows `"Kierunek i rocznik"` only when `roleForEmail` resolves to `student` and never lets the user choose a role. ~~(Note: backend `backend/src/accounts/email-domains.ts` from SCRUM-42.4 does not yet include `doktorant.pk.edu.pl`; align in SCRUM-52 / C6.)~~ (2026-12-02: stale; the domains live in the `email_domain_role` table, which includes `doktorant.pk.edu.pl`, and sign-up is tested on it.)
- **Verification & reset UX (`src/app/verify-email.tsx`, `src/app/index.tsx`):** Both flows use 6-digit codes (`VERIFICATION_CODE_LENGTH = 6`, 15-minute TTL / `CODE_TTL_SECONDS = 900`, 60 s resend cooldown / `RESEND_COOLDOWN_SECONDS = 60` via `useCountdown`, and a 5-attempt lockout / `MAX_CODE_ATTEMPTS = 5` returning `code-blocked`). `/verify-email` sits inside `<Stack.Protected guard={access.auth}>` and signs the user in via `signInWithSession`, routing new students to `/group-choice`.
- **Mock-only demo gate (`src/services/auth.ts`):** `isMockAuth()` and `isDemoSignInAvailable()` return `false` whenever `EXPO_PUBLIC_API_URL` is configured or `authService.signInDemo` is omitted (`auth-http.ts` omits it). `SessionProvider` exposes `demoSignInAvailable` so `index.tsx` hides the `"KONTA DEMO"` box and demo buttons in backend builds.
- **`UserRole` and routing:** `student`, `starosta`, `lecturer`, `admin`. Home per role: student and starosta → `/student/plan` (starosta also gets `/starosta`), lecturer → `/lecturer`, admin → `/admin`. A student or starosta without groups goes to `/group-choice` first.
- **Offline-first session, 401 handling, and reconnect `"who am I"` (`src/state/session-lifecycle.ts`):**
  - On startup, a stored session restores from secure storage without flashing the login screen; when offline, the restored session stays active.
  - When starting online with a stored token or returning online (`offline` -> `online` via `useNetworkStatus`), `createSessionLifecycle` calls `authService.getCurrentUser(token)`: a 200 merges `{ id, email, role }` with locally known `name`/`field`/`groups` (`mergeRefreshedUser`) and updates storage only if fields changed, stale in-flight responses are discarded via generation/sequence counters, and transient `network-error`/`server-error` results preserve the stored session (backend-down fallback).
  - Only an explicit `unauthorized` (401) result clears auth session storage (`clearSession()`, returning to `/` via `<Stack.Protected>`) and sets a one-shot `sessionExpired` banner on `index.tsx`, while leaving stored plan, personalization, and preferences (`planStorageService`, `PlanRepositoryProvider`, `PlanPersonalizationProvider`, `PreferencesProvider`) intact on the device.

## Target (backend, SCRUM-41 and SCRUM-42)

Implemented backend architecture decisions (originating from SCRUM-41 and built in SCRUM-42, SCRUM-49, SCRUM-52, SCRUM-53, and SCRUM-55):

| Concern | Decision | Why |
|---|---|---|
| Login | own accounts, e-mail + password; no eHMS, USOS or Entra ID in the MVP (Entra ID is a later upgrade) | no dependency on university systems or PK IT approval; USOS API access is not open |
| Verification | built (SCRUM-52): one-time code sent to a PK e-mail, required before the first session | proves membership of PK |
| Role source | server-side domain table: `student.pk.edu.pl` and `doktorant.pk.edu.pl` → student, `pk.edu.pl` → lecturer; starosta and admin only from admin-made role assignments | no manual approval for the common case; the client never chooses the role |
| Session | server-side opaque token (only its hash stored), 30 days sliding, 90-day cap | instant revocation of a session or role |
| Admin | first admin seeded from environment variables, further admins by role assignment | breaks the bootstrap loop and keeps per-person accountability |
| Authorization | built (SCRUM-53): the pure module `backend/src/auth/permissions.ts` decides role and resource ownership with default deny; the guard enforces it; the matrix is in [`permissions.md`](permissions.md) and the threats in [`security.md`](security.md) | a lecturer cannot change another lecturer's classes |
| Passwords | salted `argon2id` hashes (OWASP parameters, see below) | SCRUM-42 acceptance criteria |
| Abuse | attempt limiting, generic error message | SCRUM-42 acceptance criteria |

The JWT versus server session conflict is closed by the SCRUM-41 POC in favor of the server session, because only it revokes a session and a removed role on the next request (`spikes/SCRUM-41-auth/research.md`, section 3).

## Password hashing

Passwords are hashed with argon2id (`backend/src/accounts/password.ts`, constant `ARGON2_PARAMS`): memory 19456 KiB (19 MiB), 2 iterations, parallelism 1. The salt is random per hash and the encoded string carries the parameters, so they can be raised later and old hashes still verify.

- Source: [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), Argon2id section. It lists equally strong minimums that trade RAM for CPU: m=46 MiB t=1, m=19 MiB t=2, m=12 MiB t=3, m=9 MiB t=4, m=7 MiB t=5 (all p=1).
- Why m=19 MiB, t=2: it is the single minimum OWASP names in its summary and the common default. It avoids the 46 MiB peak when several sign-ins hash in parallel. The lower-memory settings are equally valid and only trade RAM for CPU; there is no measured reason to deviate.
- `verifyPassword` fails closed on purpose: a malformed stored hash returns false instead of throwing, so sign-in cannot tell a malformed hash from a wrong password.

## Route access (backend guard)

- Every route declares its access in `config.access`: `'public'`, a non-empty list of roles (`student`, `starosta`, `lecturer`, `admin`) or `{ action, resource? }` (below). An `onRoute` hook rejects a route without a valid declaration when it is added, and a request-time check denies (500 `internal`) any route that still reaches the guard without one.
- `registerGuard` (`backend/src/auth/guard.ts`) must be called before any route is added: a route added before it is not checked at registration, only denied at request time. Only the not-found handler and the CORS `onRoute` marker and plugin come before it.
- The only unguarded path is the 404 handler. It is a custom `setNotFoundHandler` (it keeps the query string out of the reply and the log); it is unguarded on purpose and must only answer 404.
- A protected request reads the session store, then the principal with its active assignments (one database query), then applies `effectiveRole`; with the Postgres session store it is two queries. The role is never cached, so revoking an assignment applies on the next request.
- 401 `unauthorized` covers a missing, malformed or unknown token, a deleted account and an unverified account; 403 `forbidden` means a valid account with the wrong role.
- Action routes: `config.access` can also be `{ action, resource? }`, where `action` is an id from the permission matrix (`permissions.md`). The check runs in two phases.
  - Phase 1, `onRequest`: authenticate, set `request.principal`, then look up the matrix cell for the caller's role. `deny` is 403, `allow` passes, `allow-if-owner` waits for phase 2. An action id outside the matrix is denied for every role (it still registers, with a warning in the log).
  - Phase 2, `preHandler` (so after schema validation) fails closed on an action route: a missing principal or a `deny` cell is 403 `forbidden` (phase 1 should already have answered), `allow` passes, and only `allow-if-owner` runs the loader. The guard calls `resource(request)`, builds the caller and asks `can(caller, action, resource)`. The loader is never called without a valid token, for a role whose cell is `deny`, or for input that failed validation.
- Loader contract: `(request) => Promise<Resource | undefined>`. It returns the facts about the thing being touched (for example `{ class: { lecturerId } }`) and never decides anything. `undefined`, or an error with `statusCode` 404, means the resource does not exist. Any other error with a `statusCode` in 400-499 (for example 410 or 400 for a deleted or odd row) is answered the same way as not found; only its status and error code are logged, at debug level. Errors with a 5xx status or no status go to the normal error handler (500).
- Same 403 for not found: a resource that does not exist, one that belongs to someone else and one the caller may not touch all answer `403 {"error":"forbidden"}`, so the answer does not reveal which ids exist. The handler is not called.
- A route whose action has any `allow-if-owner` cell and no loader fails at start. A forgotten check cannot leave a route open.
- Caller facts: `registerGuard` takes `callerFacts(principal) => Promise<Partial<Omit<Caller, 'userId' | 'role'>>>`, exposed as `AppDeps.callerFacts`. Facts that need a database (`lecturerId`, group scope, `hasChosenGroups`) come from here, in one place. The default returns `{}`, so until a domain ticket supplies them ownership checks that need those facts deny. Since SCRUM-55 an app built with `roleAssignments` uses the starosta scope loader (`scopeGroupIds`); `lecturerId` and `hasChosenGroups` still have no loader. `userId` and `role` always come from the principal and cannot be overridden by facts.
- Hook order: route-level `onRequest`, `preParsing` and `preValidation` hooks, and any global `preHandler` registered before the guard, run before the ownership check, so they must not read or change resource data.
- Hardening: only own `action` and `resource` properties count, and `onRoute` replaces the route's `config.access` with a frozen copy, so changing the original object after registration does not change a decision.

## Accounts schema (SCRUM-42, SCRUM-49)

- `backend/migrations/0002_accounts.sql` and `0004_users_schema_completion.sql`:
  - `app_user`: stores lowercase `email` (`CHECK (email = lower(email))` + unique index on `lower(email)`), `$argon2id$` `password_hash`, `base_role` (`student` | `lecturer`, preserved for `SCRUM-42` and `SCRUM-50` compatibility), and `email_verified_at`.
  - `role_assignment`: stores active/historical `starosta` and `admin` grants. Since `0010` (SCRUM-55) a starosta row points to one dean group through `student_group_id` instead of the old text `scope`, and a revoked row records `revoked_by` and `revoked_at` (see "Starosta role endpoints (SCRUM-55)").
  - `email_domain_role`: stores allowed PK domains (`student.pk.edu.pl` → `student`, `doktorant.pk.edu.pl` → `student`, `pk.edu.pl` → `lecturer`). `POST /auth/sign-up`, `POST /auth/sign-in`, and `seed:admin` resolve base roles from this table via `AccountsRepo.findDomainRole(domain)`; sign-in, verify-email, code dispatch and reset confirm use `findByPkEmail`, which checks the domain and loads the account in one query (`backend/src/accounts/email-domains.ts` handles syntax/normalization only).
  - `email_verification`: stores 32-byte `bytea` `code_hash` (matching `session.token_hash`), `purpose` (`email_verify` | `password_reset`), `attempts`, `max_attempts` (`5`), `expires_at`, and `used_at` and is used by the verification and password-reset endpoints (SCRUM-52, see "Auth endpoints (SCRUM-52)"). The partial unique index `email_verification_live_idx` (`0007`) on `(user_id, purpose) WHERE used_at IS NULL` serves the live-code lookup and lets the database refuse a second live code per user and purpose.
- Dev/test seeding (`npm --prefix backend run db:seed`) refuses `NODE_ENV=production` and uses `SEED_DEMO_PASSWORD` to idempotently create one verified demo account per role (`student`, `starosta`, `lecturer`, `admin`); production bootstrap uses `npm --prefix backend run seed:admin`.

## Session table

`backend/migrations/0003_session.sql`, used by `backend/src/session/pg-session-store.ts`. SCRUM-49 also lists this table; it was written under SCRUM-42 because the store cannot be tested without it.

- Only a hash of the token is stored, so a leaked database does not hand out usable sessions. SHA-256 is enough here, unlike for passwords: the token is 32 random bytes, so there is nothing to guess and no need for a slow hash, and the lookup runs on every request.
- `token_hash` is `bytea` of exactly 32 bytes. This stops a token stored as text by mistake; it cannot tell a raw 32-byte token from its hash.
- `expires_at` holds the current sliding expiry. The 90-day cap is computed from `created_at` by the store, not by a database constraint, because the store takes an injected clock in tests and day intervals on `timestamptz` depend on the time zone setting.
- `revoked_at` marks a signed-out session instead of deleting the row. Nothing removes old rows yet.
- The expiry slides at most once a day, so most requests only read. The price is that `last_used_at` is accurate to a day, and a session can end up to a day earlier than 30 days after its true last use.
- The store compares times with its own clock, never with the database `now()`, so tests can move time.
- An admin signs another user out through `POST /admin/users/:id/sign-out`, not through a parameter of `sign-out-all`, so a self-service endpoint never acts on someone else. The path is not in the ticket's endpoint list and still needs the contract approval.
- Sources: [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) (expiry and server-side invalidation).

## Starosta role in the app (SCRUM-75)

- `role-assignments` contract (`src/services/role-assignments*.ts`) with a mock on `src/services/mock-directory.ts`; `effectiveRole` in `src/data/role-assignments.ts` mirrors the backend rule (admin before starosta before the base role). The auth mock reads the role from the assignments, so a grant or revoke applies on the next sign-in or session restore. The admin panel (`src/app/admin/index.tsx`, `useStarostaRoles`) lists the groups, grants with validation and revokes after confirmation.

## Open questions

- ~~Is `doktorant.pk.edu.pl` mapped to `student`,~~ and does `doktorant.admin.pk.edu.pl` exist? (`doktorant.pk.edu.pl` → `student` is seeded in `email_domain_role` under `SCRUM-49`; `doktorant.admin.pk.edu.pl` remains unconfirmed, team, `research.md` section 2)
- Can PK IT register an Entra ID app and allow user consent, for the later login upgrade? (PK IT; research.md section 1)
- How are `pk.edu.pl` lecturers linked to an imported lecturer record, and who fixes a failed link? (team; permission matrix assumptions)
- Are 30 days sliding with a 90-day cap and a `localStorage` token on web acceptable? (team; research.md section 3)
