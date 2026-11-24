# Accounts and roles: architecture

## Purpose

Users sign in with their own account and get one of four roles. Each role can see and change only what the permission matrix allows, and the API rejects everything else (SCRUM-36).

## Current state (frontend, on the mock)

```
screens (index, sign-up, group-choice)
   │ useRequest (busy / failed)
   ▼
SessionProvider (src/state/session.tsx) ── loadSession / saveSession / clearSession
   │                                         (session-storage.ts: expo-secure-store,
   │                                          session-storage.web.ts: localStorage)
   ▼
authService (src/services/auth.ts) ──► auth-mock.ts   (later: HTTP client)
   │
routeAccessFor / homeFor (src/state/home-route.ts) ──► <Stack.Protected> in src/app/_layout.tsx
```

- Contract `AuthService`: `signIn`, `signInDemo`, `signUp`, `signOut`, `requestPasswordReset`, `saveGroupChoice`. `AuthResult` errors: `invalid-credentials`, `email-taken`, `invalid-input`.
- `UserRole`: `student`, `starosta`, `lecturer`, `admin`. Sign-up is open to `student` and `lecturer` only; starosta and admin are assigned.
- Home per role: student and starosta → `/student/plan` (starosta also gets `/starosta`), lecturer → `/lecturer`, admin → `/admin`. A student or starosta without groups goes to `/group-choice` first.
- The session restores offline at start, without flashing the login screen.

## Target (backend, SCRUM-41 and SCRUM-42)

Decisions already on Confluence (quality attributes), subject to the SCRUM-41 recommendation:

| Concern | Decision | Why |
|---|---|---|
| Login | own accounts, e-mail + password | no dependency on university systems; USOS API access is not open |
| Verification | one-time code sent to a PK e-mail | proves membership of PK |
| Role source | e-mail domain: `@student.pk.edu.pl` → student, `@pk.edu.pl` → staff; starosta and admin assigned | no manual approval for the common case |
| Session | server-side token on a list of valid tokens | instant revocation of a session or role |
| Authorization | one server module, role + resource ownership, default deny | a lecturer cannot change another lecturer's classes |
| Passwords | salted bcrypt or argon2 hashes | SCRUM-42 acceptance criteria |
| Abuse | attempt limiting, generic error message | SCRUM-42 acceptance criteria |

The SCRUM-41 timebox default says JWT; the quality attributes page says server session. This conflict is open until the spike's findings are written; record the outcome here.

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

## Data (Confluence ERD)

- `uzytkownik`: e-mail (PK domain), account type, theme preference; no phone number (meeting 28.10).
- `przypisanie_roli`: role with a scope (year or group), who assigned it, active flag. MVP uses ADMIN, STAROSTA (group or year) and PROWADZACY; the other ERD roles are out of MVP.
- `prowadzacy`: a lecturer from the import, linked to an account after registration. This link is what makes ownership checks on classes possible.

## Open questions

- Offline session length and token expiry (SCRUM-41 question 4).
- How the admin account is created: seeded account versus admin role on a normal account (SCRUM-41 question 3; SCRUM-42 says seed script).
- Exact PK e-mail domains for students, doctoral students and staff (the quality attributes page lists three; the app uses two).
