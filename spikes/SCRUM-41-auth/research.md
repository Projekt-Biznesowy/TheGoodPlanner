# SCRUM-41 research

## 1. Login methods

| Method | What it needs (keys, app registration, university IT approval) | Tells us the role? | Tells us the groups? | Cost | Expo library | Source |
|---|---|---|---|---|---|---|
| (a) Own accounts + one-time code to a PK e-mail | Our own backend and a mail-sending service; no university approval. Needs a PK e-mail to receive the code; PK student mail runs on Microsoft Outlook [1] | No, only the e-mail domain hints at it (section 2) | No | Mail provider fee: unconfirmed | None needed (`expo-secure-store`, already in the project) | [1] |
| (b) eHMS (PK Virtual Dean's Office) | Exists: login by NIU or PESEL, or self-registration with album number and PESEL [2][3]. No public API, OAuth or SSO found, so integration would need PK IT: no public source | Unconfirmed (students and staff have separate eHMS logins [1]) | Unconfirmed (no public API) | Unconfirmed | None; no OAuth/OIDC endpoint found | [1][2][3] |
| (c) USOS | PK's login page lists eHMS, Outlook, Exchange, SIP and eod, and no USOS [1]. No public source says PK runs USOS | n/a, no PK USOS found | n/a | n/a | n/a | [1] |
| (d) Microsoft Entra ID (PK Microsoft 365 tenant) | PK students get Office 365 (Teams) [4]; student mail goes through Microsoft Outlook [1]. Registering an app needs a tenant admin role such as Cloud Application Administrator [5], so a single-tenant app lives in the tenant that owns it: for PK users that means PK IT must register it or approve it. Tenant admins may block user consent [6]. Whether PK does: unconfirmed | E-mail/name only; a role rule would be ours (unconfirmed) | No (group claims need tenant setup: unconfirmed) | Unconfirmed in cited docs | `expo-auth-session` (+ `expo-crypto`), generic OIDC via `useAutoDiscovery` [7]; Expo has no Microsoft guide [8] | [1][4][5][6][7][8] |
| (e) Google | Google Cloud OAuth client. No public source that PK uses Google accounts, so users would need a private account proving nothing about PK | No | No | Unconfirmed | `@react-native-google-signin/google-signin`, recommended by Expo for Google [7]; guide [9] | [7][9] |

### Recommendation (question 1: which login method)
Use (a) for the MVP: own accounts verified by a one-time code to a PK e-mail. It needs no keys or approval from PK IT, so the timeline does not depend on a university decision, and it fits the existing auth contract and mock. Entra ID (d) is the best later upgrade because PK students do have Microsoft 365 [4], but tenant registration and consent rules are unconfirmed and must be asked of PK IT. eHMS (b) has no public integration path and USOS (c) does not appear to be used at PK, so the "eHMS/USOS" button planned in the meeting note should be dropped from the MVP. Google (e) proves no PK affiliation. Role detection by e-mail domain is a separate question, handled in section 2.

### Sources
1. https://pk.edu.pl/en/login-to-pk-systems/ (student: Outlook Mail, eHMS; staff: Exchange, eHMS, SIP, eod; no USOS)
2. https://ehms.pk.edu.pl/help.php?id=regStud (eHMS self-registration; no API/SSO mentioned)
3. https://wieik.pk.edu.pl/student/wirtualny-dziekanat-ehms/ (eHMS login by NIU or PESEL)
4. https://ced.pk.edu.pl/wp-content/uploads/2023/10/TeamsTutorialStudentPL.pdf (Office 365/Teams for PK students; the linked di.pk.edu.pl pages returned HTTP 500)
5. https://learn.microsoft.com/en-us/entra/identity-platform/howto-create-service-principal-portal
6. https://learn.microsoft.com/en-us/entra/identity-platform/application-consent-experience
7. https://docs.expo.dev/versions/latest/sdk/auth-session.md
8. https://docs.expo.dev/guides/authentication.md (no Microsoft/Entra provider covered)
9. https://docs.expo.dev/guides/google-authentication.md

## 2. Role source, starosta and admin

### PK e-mail domains

| Domain | Who uses it | Status | Role it gives in the app |
|---|---|---|---|
| `student.pk.edu.pl` | students | confirmed [1] | `student` |
| `pk.edu.pl` | employees (incl. organizational accounts) and retired staff | confirmed [1] | `lecturer` (see caveat) |
| `doktorant.pk.edu.pl` | doctoral students | confirmed [1] | `student` (see below) |
| `doktorant.admin.pk.edu.pl` | doctoral students' Office 365 mailbox | unconfirmed: seen only in a search snippet; the page itself returned 404 [2] | none until confirmed |
| faculty subdomains (`mech.pk.edu.pl`, `it.pk.edu.pl`, ...) | faculty websites | confirmed as web hosts only [3]; no page shows them as mail domains | none |

Caveats: `pk.edu.pl` is also used by non-teaching staff (e.g. `kancelaria@`, `szkoladoktorska@`), so the domain proves PK employment, not teaching. A domain only proves the mailbox belongs to PK; it never grants `starosta` or `admin`.

### Doctoral students
Proposal: `doktorant.pk.edu.pl` is accepted at sign-up and gives `student`. They attend classes and need a plan, and they are not employees. Some also teach; for them the admin can add `lecturer` as a second assignment later. This is a team decision, not something PK publishes. The domain-to-role mapping must live in one table in one place, so adding a domain is a one-line change.

### Starosta assignment
- Granted by an admin action that inserts a `role_assignment` row: role `starosta`, scope = group (or year), `assigned_by` = admin id, active = true. The target must already be a verified `student`.
- Who decides: the list of starostas comes from outside the app (ROADMAP); the admin only records it.
- Revoke: set active = false (never delete the row), so history and `assigned_by` stay. The user keeps the `student` role and their plan, and loses moderation rights on the next request, because the server checks the active row on every protected action.
- The client reads the role from the session only for navigation; the server decides permissions.

### Question 2 answer (where roles come from)
The base role (`student` or `lecturer`) is derived by the server from the verified PK e-mail domain at sign-up, while `starosta` and `admin` come only from active `role_assignment` rows created by an admin, never from the client or from the domain.

### Question 3 answer (admin: one seeded admin account vs admin role on a normal account)
Recommendation: seed only the first admin (a server-side script, credentials from environment variables, never in the repo); every further admin is a normal account given an `admin` `role_assignment` by an existing admin. Reason: one shared seeded account has no personal accountability, so `assigned_by` and the audit trail would all point at one identity, while role rows give per-person grants, revocation and a record of who granted what. The seed is still needed to break the bootstrap loop (no admin exists to assign the first one). Demo and test accounts stay in mock data, and the seed script must refuse to run in production with default or empty credentials.

### Sources
1. https://cc.pk.edu.pl/poczta-elektroniczna/ (PK IT center, e-mail for students, doctoral students and employees)
2. https://www.pk.edu.pl/index.php/pl/office-365 and https://szkoladoktorska.pk.edu.pl/en/office-365-for-cracow-university-of-technology/ (both returned 404 when fetched; the domain came from a search snippet)
3. https://pk.edu.pl/index.php?Itemid=189&catid=12&id=2548%3Apoczta2&lang=pl&option=com_content&view=article (faculty website hosts, no mail domains)
