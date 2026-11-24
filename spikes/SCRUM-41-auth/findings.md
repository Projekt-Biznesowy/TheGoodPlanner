## Recommendation

Use own accounts (e-mail + password) verified by a one-time code sent to a PK e-mail. The server derives the base role from the verified e-mail domain, while `starosta` and `admin` come only from admin-created role assignments. The first admin is seeded from environment variables, later admins get a role assignment. The session is a server-side opaque token with instant revocation, 30 days sliding with a 90-day absolute cap. This departs from the ticket default (JWT) because the POC shows only the server session revokes logout and role removal immediately. Entra ID is the best later upgrade, pending PK IT answers. Findings date: 2026-11-24; the recommendation awaits team acceptance.

## Answers

- **Q1 Login method:** own accounts with a one-time code to a PK e-mail. It needs no keys or approval from PK IT and fits the existing auth contract. eHMS has no public integration path, USOS does not appear at PK, Google proves no PK affiliation; the planned "eHMS/USOS" button should be dropped from the MVP. See research.md section 1.
- **Q2 Role source:** `student.pk.edu.pl` and the proposed `doktorant.pk.edu.pl` give `student`, `pk.edu.pl` gives `lecturer` (it also covers non-teaching staff, so the domain proves PK employment only). `starosta` and `admin` come only from active `role_assignment` rows created by an admin; revoking sets active = false. See research.md section 2.
- **Q3 Admin account:** seed only the first admin by a server script with credentials from environment variables (refuses default credentials in production); further admins are normal accounts with an `admin` role assignment, for per-person accountability and audit. See research.md section 2.
- **Q4 Token:** opaque 32-byte token, only its SHA-256 stored server-side. The client keeps `{ token, user }` in `expo-secure-store` (native) or `localStorage` (web). Lifetime 30 days sliding (extended at most once a day) plus a 90-day cap. Offline, the stored session opens the role's screens and the stored plan; any 401 after the network returns clears the session but keeps the plan until explicit sign-out or a different account signs in. See research.md section 3.

## Permission matrix

Draft in `spikes/SCRUM-41-auth/permissions.md`, default deny, enforced server-side. 9 open assumptions to confirm with the team (listed at the end of that file).

## Changes forced on the done frontend (SCRUM-43, SCRUM-44)

- `src/services/auth-types.ts`: `AuthService` and `AuthResult` have no verification-code step; add a verify-code call and a "pending verification" result so `signUp` no longer returns a session straight away.
- `src/services/auth-mock.ts`, `signUp`: it creates the account and issues a token at once; the mock must model the code step.
- `src/app/sign-up.tsx`: no screen to enter the code; the flow goes from the form directly into a session.
- `src/app/sign-up.tsx` and `SignUpInput.role`: the user picks `student` or `lecturer` (`ROLE_CARDS`); the server should derive the role from the e-mail domain, so the role field should go (or become a display hint only).
- `src/data/auth-rules.ts`, `EMAIL_DOMAINS`: no `doktorant.pk.edu.pl`, and it is a role-to-single-domain map while the research needs a domain-to-role table; `validateSignUp` takes `role` and checks one domain.
- `src/state/session.tsx`: no 401 handling; add a path that calls `signOut` on a 401 while keeping the stored plan. `signOut` already clears locally first and revokes best-effort, which matches the recommendation.
- `src/state/session.tsx` `signInDemo` (and `authService.signInDemo`): must stay mock-only and be removed or unreachable once the backend replaces the mock.
- `src/state/session.tsx` `loadSession`: trusts the stored token without server validation; fine offline, but needs the 401 path above online.

## Risks and unconfirmed facts

- `doktorant.pk.edu.pl` is confirmed by PK IT's mail page, but the doctoral-student-gets-`student` rule is our proposal; `doktorant.admin.pk.edu.pl` is unconfirmed (404 pages, search snippet only).
- `pk.edu.pl` includes non-teaching and retired staff, so a `lecturer` role from the domain is too broad until linked to an imported lecturer record.
- Entra ID: PK tenant registration, user consent policy, group claims and cost are unconfirmed; PK IT must be asked. Mail-provider fees for the code e-mails are unconfirmed.
- Session cost was not benchmarked; the estimate (about 10^4 users, tens of requests per second) is an assumption. Sliding expiry and a cleanup job for expired sessions were not built in the POC.
- On web, `localStorage` is readable by any script on the page (XSS); an httpOnly cookie is a possible mitigation that needs CORS and CSRF work.

## Proposed follow-up tickets

1. **Backend: sign-up, e-mail verification code and sign-in** — own accounts, argon2id hashes, one-time code by e-mail, domain-to-role table in one place. ROADMAP K1; extends the SCRUM-42 acceptance criteria with the code step rather than a new ticket.
2. **Backend: server-side sessions** — opaque token, hash in DB, sliding 30 days with 90-day cap, logout and revoke-all, cleanup job, 401 on revoked or expired. ROADMAP K1; part of SCRUM-42.
3. **Backend: role assignments and admin seed** — `role_assignment` table, seed script from environment, assign and revoke `starosta` and `admin` with `assigned_by`. ROADMAP K2, J5.
4. **Backend: central authorization module** — role + ownership checks, default deny, as in the draft matrix. ROADMAP K1 (backend); K2–K4 reuse its rules.
5. **Frontend: verification step and 401 handling** — code screen, role derived from domain, doktorant domain, 401 path in `session.tsx`, contract update. ROADMAP C2, C6 (contract change with a note to the team).
6. **Ask PK IT about Entra ID** — tenant app registration, consent policy, mail domains; decides a later login upgrade. ROADMAP K1 (no scope beyond the research's open questions).
