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

## Data (Confluence ERD)

- `uzytkownik`: e-mail (PK domain), account type, theme preference; no phone number (meeting 28.10).
- `przypisanie_roli`: role with a scope (year or group), who assigned it, active flag. MVP uses ADMIN, STAROSTA (group or year) and PROWADZACY; the other ERD roles are out of MVP.
- `prowadzacy`: a lecturer from the import, linked to an account after registration. This link is what makes ownership checks on classes possible.

## Open questions

- Offline session length and token expiry (SCRUM-41 question 4).
- How the admin account is created: seeded account versus admin role on a normal account (SCRUM-41 question 3; SCRUM-42 says seed script).
- Exact PK e-mail domains for students, doctoral students and staff (the quality attributes page lists three; the app uses two).
