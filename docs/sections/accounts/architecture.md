# Accounts and roles: architecture

## Purpose

Users sign in with their own account and get one of four roles. Each role can see and change only what the permission matrix allows, and the API rejects everything else (SCRUM-36).

## Current state (frontend, on the mock)

```
screens (index, sign-up, verify-email, group-choice)
   │ useRequest (busy / failed), useCountdown (resend cooldown)
   ▼
SessionProvider (src/state/session.tsx) ◄── useNetworkStatus (offline / online)
   │ ── createSessionLifecycle (src/state/session-lifecycle.ts)
   │ ── loadSession / saveSession / clearSession
   │    (session-storage.ts: expo-secure-store, session-storage.web.ts: localStorage)
   ▼
authService (src/services/auth.ts) ──► auth-mock.ts   (later: HTTP client)
   │  └─ isMockAuth / isDemoSignInAvailable (gates "KONTA DEMO")
   │  └─ auth-rules.ts (EMAIL_DOMAIN_ROLES, roleForEmail, 6-digit code validators)
   ▼
routeAccessFor / homeFor (src/state/home-route.ts) ──► <Stack.Protected> in src/app/_layout.tsx
```

- **Contract `AuthService` (`src/services/auth-types.ts`, updated in SCRUM-54):**
  - Methods: `signIn`, optional `signInDemo?`, `signUp`, `verifyEmail`, `resendCode`, `signOut`, `getCurrentUser`, `requestPasswordReset`, `confirmPasswordReset`, `saveGroupChoice`.
  - Sign-up (`SignUpInput` has no `role` field): `signUp` returns `{ ok: true, status: 'pending-verification', email, role, expiresInSeconds, resendAfterSeconds }` without issuing a session; errors are `'unsupported-domain' | 'email-taken' | 'invalid-input'`.
  - Verification and password reset (`VerificationPurpose = 'email-verify' | 'password-reset'`): `verifyEmail` returns `VerifyEmailResult` (issues `AuthSession` on success), `requestPasswordReset` and `resendCode` return `CodeDispatchResult` (`'invalid-input' | 'resend-cooldown'` with `retryAfterSeconds`), and `confirmPasswordReset` revokes active tokens and returns `ConfirmPasswordResetResult`. Code confirmation errors (`CodeVerifyError`) are `'invalid-code' | 'code-expired' | 'code-blocked' | 'invalid-input'`.
  - Sign-in & "who am I": `signIn` returns `SignInResult` (with `AuthResult` kept as a backward-compatible alias); `SignInError` is `'invalid-credentials' | 'unverified' | 'too-many-attempts' | 'invalid-input'`. `getCurrentUser(token)` returns `{ ok: true, user }` or `{ ok: false, error: 'unauthorized' }`.
  - **Team note on `src/services/auth-types.ts` (SCRUM-54):** `AuthUser`, `UserRole`, and `AuthSession` remain backward-compatible so existing domain modules (`group-changes`, `group-messages`, `notifications`, `room-proposals`, `account`, `settings`, `session-storage*`, `home-route`) keep compiling unchanged. Callers of `signUp` now receive pending verification instead of an immediate session, `signInDemo` is optional and mock-only, and SCRUM-52 / C6 HTTP integration will align final backend endpoint paths and payload fields with these types.
- **Domain-derived roles (`src/data/auth-rules.ts`):** `EMAIL_DOMAIN_ROLES` maps `student.pk.edu.pl` -> `student`, `doktorant.pk.edu.pl` -> `student`, `pk.edu.pl` -> `lecturer`. `roleForEmail(email)` rejects non-PK and look-alike domains; `sign-up.tsx` shows `"Kierunek i rocznik"` only when `roleForEmail` resolves to `student` and never lets the user choose a role. (Note: backend `backend/src/accounts/email-domains.ts` from SCRUM-42.4 does not yet include `doktorant.pk.edu.pl`; align in SCRUM-52 / C6.)
- **Verification & reset UX (`src/app/verify-email.tsx`, `src/app/index.tsx`):** Both flows use 6-digit codes (`VERIFICATION_CODE_LENGTH = 6`, 15-minute TTL / `CODE_TTL_SECONDS = 900`, 60 s resend cooldown / `RESEND_COOLDOWN_SECONDS = 60` via `useCountdown`, and a 5-attempt lockout / `MAX_CODE_ATTEMPTS = 5` returning `code-blocked`). `/verify-email` sits inside `<Stack.Protected guard={access.auth}>` and signs the user in via `signInWithSession`, routing new students to `/group-choice`.
- **Mock-only demo gate (`src/services/auth.ts`):** `isMockAuth()` and `isDemoSignInAvailable()` return `false` whenever `EXPO_PUBLIC_API_URL` is configured or `authService.signInDemo` is omitted. `SessionProvider` exposes `demoSignInAvailable` so `index.tsx` hides the `"KONTA DEMO"` box and demo buttons in backend builds.
- **`UserRole` and routing:** `student`, `starosta`, `lecturer`, `admin`. Home per role: student and starosta → `/student/plan` (starosta also gets `/starosta`), lecturer → `/lecturer`, admin → `/admin`. A student or starosta without groups goes to `/group-choice` first.
- **Offline-first session, 401 handling, and reconnect `"who am I"` (`src/state/session-lifecycle.ts`):**
  - On startup, a stored session restores from secure storage without flashing the login screen; when offline, the restored session stays active.
  - When starting online with a stored token or returning online (`offline` -> `online` via `useNetworkStatus`), `createSessionLifecycle` calls `authService.getCurrentUser(token)`: a 200 updates `user` in storage only if fields changed, stale in-flight responses are discarded via generation/sequence counters, and transient network errors preserve the stored session.
  - Any 401 / `unauthorized` result clears only auth session storage (`clearSession()`, returning to `/` via `<Stack.Protected>`) and sets a one-shot `sessionExpired` banner on `index.tsx`, while leaving stored plan, personalization, and preferences (`planStorageService`, `ScheduleProvider`, `PlanPersonalizationProvider`, `PreferencesProvider`) intact on the device.

## Target (backend, SCRUM-41 and SCRUM-42)

Decisions already on Confluence (quality attributes); the SCRUM-41 findings (2026-11-24) recommend the values below, pending team acceptance:

| Concern | Decision | Why |
|---|---|---|
| Login | own accounts, e-mail + password; no eHMS, USOS or Entra ID in the MVP (Entra ID is a later upgrade) | no dependency on university systems or PK IT approval; USOS API access is not open |
| Verification | one-time code sent to a PK e-mail, required before the first session | proves membership of PK |
| Role source | server-side domain table: `student.pk.edu.pl` and `doktorant.pk.edu.pl` → student, `pk.edu.pl` → lecturer; starosta and admin only from admin-made role assignments | no manual approval for the common case; the client never chooses the role |
| Session | server-side opaque token (only its hash stored), 30 days sliding, 90-day cap | instant revocation of a session or role |
| Admin | first admin seeded from environment variables, further admins by role assignment | breaks the bootstrap loop and keeps per-person accountability |
| Authorization | one server module, role + resource ownership, default deny | a lecturer cannot change another lecturer's classes |
| Passwords | salted bcrypt or argon2 hashes | SCRUM-42 acceptance criteria |
| Abuse | attempt limiting, generic error message | SCRUM-42 acceptance criteria |

The JWT versus server session conflict is closed by the SCRUM-41 POC in favor of the server session, because only it revokes a session and a removed role on the next request (`spikes/SCRUM-41-auth/research.md`, section 3).


## Password hashing

Passwords are hashed with argon2id (`backend/src/accounts/password.ts`, constant `ARGON2_PARAMS`): memory 19456 KiB (19 MiB), 2 iterations, parallelism 1. The salt is random per hash and the encoded string carries the parameters, so they can be raised later and old hashes still verify.

- Source: [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), Argon2id section. It lists equally strong minimums that trade RAM for CPU: m=46 MiB t=1, m=19 MiB t=2, m=12 MiB t=3, m=9 MiB t=4, m=7 MiB t=5 (all p=1).
- Why m=19 MiB, t=2: it is the single minimum OWASP names in its summary and the common default. It avoids the 46 MiB peak when several sign-ins hash in parallel. The lower-memory settings are equally valid and only trade RAM for CPU; there is no measured reason to deviate.
- `verifyPassword` fails closed on purpose: a malformed stored hash returns false instead of throwing, so sign-in cannot tell a malformed hash from a wrong password.

## Route access (backend guard)

- Every route declares its access in `config.access`: `'public'` or a non-empty list of roles (`student`, `starosta`, `lecturer`, `admin`). An `onRoute` hook rejects a route without a valid declaration when it is added, and a request-time check denies (500 `internal`) any route that still reaches the guard without one.
- `registerGuard` (`backend/src/auth/guard.ts`) must be the first thing in `buildApp`: a route added before it is not checked at registration, only denied at request time.
- The only unguarded path is the 404 handler. A custom `setNotFoundHandler` would also be unguarded.
- A protected request reads the session store, then the principal with its active assignments (one database query), then applies `effectiveRole`; with the Postgres session store it is two queries. The role is never cached, so revoking an assignment applies on the next request.
- 401 `unauthorized` covers a missing, malformed or unknown token, a deleted account and an unverified account; 403 `forbidden` means a valid account with the wrong role.

## Sign-in attempt limit

`createAttemptLimiter` (`backend/src/accounts/attempt-limiter.ts`) is a pure module with an injected clock. `POST /auth/sign-in` calls it after the schema check and before any database or argon2 work.

- Per e-mail: 5 failed attempts in a sliding 15 minutes, keyed by `normalizeEmail` (trim, lower case), also for strings that are not PK addresses and for accounts that do not exist. Five tolerates typos; the window keeps a guessing attacker to about 480 guesses per day per e-mail.
- Per IP (`request.ip`): 50 failed attempts in the same window. It is higher because a campus NAT or eduroam address is shared by many students; it still stops one machine from spraying many e-mails (about 200 tries an hour).
- Over the limit the answer is 429 `{"error":"too-many-attempts"}` with `Retry-After` (seconds until the oldest counted failure leaves the window), even with the right password. The body is the same for known and unknown e-mails, and no argon2 verify runs, so rejection is cheap. Blocked attempts are not counted, so hammering does not extend the block.
- An attempt is reserved before the password is checked, so parallel requests cannot all slip under the limit. A 200 clears the e-mail counter and gives back its IP slot; a 403 `unverified` (right password, nothing was guessed) and a 5xx give back both slots. The IP counter is not cleared by a success, otherwise an attacker with one valid account could reset it. A 400 `invalid-input` never reaches the limiter.
- Accepted MVP risks: anyone can lock out a known e-mail on purpose with 5 bad passwords, and renew it every 15 minutes. A softer measure (CAPTCHA or an e-mail code instead of a hard block) is for later. The IP limit does not stop distributed spraying (botnet, IPv6 /64 pools; later: key IPv6 by /64); only the e-mail limit does.
- Store: two maps in server memory; expired keys are swept lazily, at most once a minute, on the next attempt, and a key holds at most its limit in timestamps. The number of keys has no hard cap; it is bounded only by the failures inside one window. The counters are lost on restart and are per instance, so with several instances the real limits multiply by the instance count; the MVP runs one. Moving to Postgres or Redis means a new implementation of the same interface. `request.ip` is the socket address; behind a reverse proxy it needs `trustProxy`, otherwise all users share one IP counter.

## Accounts schema (SCRUM-42, SCRUM-49)

- `backend/migrations/0002_accounts.sql` and `0004_users_schema_completion.sql`:
  - `app_user`: stores lowercase `email` (`CHECK (email = lower(email))` + unique index on `lower(email)`), `$argon2id$` `password_hash`, `base_role` (`student` | `lecturer`, preserved for `SCRUM-42` and `SCRUM-50` compatibility), and `email_verified_at`.
  - `role_assignment`: stores active/historical `starosta` (with optional `scope`) and `admin` grants.
  - `email_domain_role`: stores allowed PK domains (`student.pk.edu.pl` → `student`, `doktorant.pk.edu.pl` → `student`, `pk.edu.pl` → `lecturer`). `POST /auth/sign-up`, `POST /auth/sign-in`, and `seed:admin` resolve base roles from this table via `AccountsRepo.findDomainRole(domain)` (`backend/src/accounts/email-domains.ts` handles syntax/normalization only).
  - `email_verification`: stores 32-byte `bytea` `code_hash` (matching `session.token_hash`), `purpose` (`email_verify` | `password_reset`), `attempts`, `max_attempts` (`5`), `expires_at`, and `used_at` ahead of the verification/password-reset endpoints (`SCRUM-52`).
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

## Data (Confluence ERD)

- `uzytkownik`: e-mail (PK domain), account type, theme preference; no phone number (meeting 28.10).
- `przypisanie_roli`: role with a scope (year or group), who assigned it, active flag. MVP uses ADMIN, STAROSTA (group or year) and PROWADZACY; the other ERD roles are out of MVP.
- `prowadzacy`: a lecturer from the import, linked to an account after registration. This link is what makes ownership checks on classes possible.

## Open questions

- ~~Is `doktorant.pk.edu.pl` mapped to `student`,~~ and does `doktorant.admin.pk.edu.pl` exist? (`doktorant.pk.edu.pl` → `student` is seeded in `email_domain_role` under `SCRUM-49`; `doktorant.admin.pk.edu.pl` remains unconfirmed, team, `research.md` section 2)
- Can PK IT register an Entra ID app and allow user consent, for the later login upgrade? (PK IT; research.md section 1)
- How are `pk.edu.pl` lecturers linked to an imported lecturer record, and who fixes a failed link? (team; permission matrix assumptions)
- Are 30 days sliding with a 90-day cap and a `localStorage` token on web acceptable? (team; research.md section 3)

## Starosta role in the app (SCRUM-75)

- `role-assignments` contract (`src/services/role-assignments*.ts`) with a mock on `src/services/mock-directory.ts`; `effectiveRole` in `src/data/role-assignments.ts` mirrors the backend rule (admin before starosta before the base role). The auth mock reads the role from the assignments, so a grant or revoke applies on the next sign-in or session restore. The admin panel (`src/app/admin/index.tsx`, `useStarostaRoles`) lists the groups, grants with validation and revokes after confirmation.
