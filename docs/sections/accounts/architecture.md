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

Decisions already on Confluence (quality attributes); the SCRUM-41 findings (2026-11-24) recommend the values below, pending team acceptance:

| Concern | Decision | Why |
|---|---|---|
| Login | own accounts, e-mail + password; no eHMS, USOS or Entra ID in the MVP (Entra ID is a later upgrade) | no dependency on university systems or PK IT approval; USOS API access is not open |
| Verification | one-time code sent to a PK e-mail, required before the first session | proves membership of PK |
| Role source | server-side domain table: `student.pk.edu.pl` and `doktorant.pk.edu.pl` → student, `pk.edu.pl` → lecturer; starosta and admin only from admin-made role assignments | no manual approval for the common case; the client never chooses the role |
| Session | server-side opaque token (only its hash stored), 30 days sliding, 90-day cap | instant revocation of a session or role |
| Admin | first admin seeded from environment variables, further admins by role assignment | breaks the bootstrap loop and keeps per-person accountability |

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

The JWT versus server session conflict is closed by the SCRUM-41 POC in favor of the server session, because only it revokes a session and a removed role on the next request (`spikes/SCRUM-41-auth/research.md`, section 3).

The SCRUM-41 timebox default says JWT; the quality attributes page says server session. This conflict is open until the spike's findings are written; record the outcome here.


## Data (Confluence ERD)

- `uzytkownik`: e-mail (PK domain), account type, theme preference; no phone number (meeting 28.10).
- `przypisanie_roli`: role with a scope (year or group), who assigned it, active flag. MVP uses ADMIN, STAROSTA (group or year) and PROWADZACY; the other ERD roles are out of MVP.
- `prowadzacy`: a lecturer from the import, linked to an account after registration. This link is what makes ownership checks on classes possible.

## Open questions

- Is `doktorant.pk.edu.pl` mapped to `student`, and does `doktorant.admin.pk.edu.pl` exist? (team; unconfirmed domain, research.md section 2)
- Can PK IT register an Entra ID app and allow user consent, for the later login upgrade? (PK IT; research.md section 1)
- How are `pk.edu.pl` lecturers linked to an imported lecturer record, and who fixes a failed link? (team; permission matrix assumptions)
- Are 30 days sliding with a 90-day cap and a `localStorage` token on web acceptable? (team; research.md section 3)

- Offline session length and token expiry (SCRUM-41 question 4).
- How the admin account is created: seeded account versus admin role on a normal account (SCRUM-41 question 3; SCRUM-42 says seed script).
- Exact PK e-mail domains for students, doctoral students and staff (the quality attributes page lists three; the app uses two).

