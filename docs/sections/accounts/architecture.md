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

## Sign-in attempt limit

`createAttemptLimiter` (`backend/src/accounts/attempt-limiter.ts`) is a pure module with an injected clock. `POST /auth/sign-in` calls it after the schema check and before any database or argon2 work.

- Per e-mail: 5 failed attempts in a sliding 15 minutes, keyed by `normalizeEmail` (trim, lower case), also for strings that are not PK addresses and for accounts that do not exist. Five tolerates typos; the window keeps a guessing attacker to about 480 guesses per day per e-mail.
- Per IP (`request.ip`): 50 failed attempts in the same window. It is higher because a campus NAT or eduroam address is shared by many students; it still stops one machine from spraying many e-mails (about 200 tries an hour).
- Over the limit the answer is 429 `{"error":"too-many-attempts"}` with `Retry-After` (seconds until the oldest counted failure leaves the window), even with the right password. The body is the same for known and unknown e-mails, and no argon2 verify runs, so rejection is cheap. Blocked attempts are not counted, so hammering does not extend the block.
- An attempt is reserved before the password is checked, so parallel requests cannot all slip under the limit. A 200 clears the e-mail counter and gives back its IP slot; a 403 `unverified` (right password, nothing was guessed) and a 5xx give back both slots. The IP counter is not cleared by a success, otherwise an attacker with one valid account could reset it. A 400 `invalid-input` never reaches the limiter.
- Accepted MVP risks: anyone can lock out a known e-mail on purpose with 5 bad passwords, and renew it every 15 minutes. A softer measure (CAPTCHA or an e-mail code instead of a hard block) is for later. The IP limit does not stop distributed spraying (botnet, IPv6 /64 pools; later: key IPv6 by /64); only the e-mail limit does.
- Store: two maps in server memory; expired keys are swept lazily, at most once a minute, on the next attempt, and a key holds at most its limit in timestamps. The number of keys has no hard cap; it is bounded only by the failures inside one window. The counters are lost on restart and are per instance, so with several instances the real limits multiply by the instance count; the MVP runs one. Moving to Postgres or Redis means a new implementation of the same interface. `request.ip` is the socket address; behind a reverse proxy it needs `trustProxy`, otherwise all users share one IP counter.

## Data (Confluence ERD)

- `uzytkownik`: e-mail (PK domain), account type, theme preference; no phone number (meeting 28.10).
- `przypisanie_roli`: role with a scope (year or group), who assigned it, active flag. MVP uses ADMIN, STAROSTA (group or year) and PROWADZACY; the other ERD roles are out of MVP.
- `prowadzacy`: a lecturer from the import, linked to an account after registration. This link is what makes ownership checks on classes possible.

## Open questions

- Offline session length and token expiry (SCRUM-41 question 4).
- How the admin account is created: seeded account versus admin role on a normal account (SCRUM-41 question 3; SCRUM-42 says seed script).
- Exact PK e-mail domains for students, doctoral students and staff (the quality attributes page lists three; the app uses two).
