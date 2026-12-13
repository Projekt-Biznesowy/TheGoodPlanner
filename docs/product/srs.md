# Software Requirements Specification (SRS) — TheGoodPlanner

> **Related documents:** [`prd.md`](./prd.md) (v1.1) · [`docs/architecture.md`](../architecture.md) · [`contract/openapi.yaml`](../../contract/openapi.yaml) · [`docs/database/AGENTS.md`](../database/AGENTS.md)

## 1. Introduction

This document specifies verifiable target behavior for **TheGoodPlanner**. Every requirement derives from a goal in [`prd.md`](./prd.md). Because the SRS covers the full MVP target, each requirement is tagged with its current status (*implemented*, *partial*, or *planned*).

- **System boundary:** TheGoodPlanner client app (Android, iOS, web), backend API server, and local device cache.
- **External systems:** PK faculty timetable files, SMTP server (verification/reset e-mails), external push delivery service, and the device OS.
- **Requirement prefixes:** `KON` (accounts/auth), `IMP` (plan import), `GRP` (groups), `PLN` (schedule & personalization), `OFF` (offline behavior), `ZMN` (change notices & proposals), `POW` (notifications & reminders), `EKS` (export), `NF` (non-functional quality).

## 2. Operating environment and external constraints

- **Platforms:** Android, iOS, and web browsers (mobile layouts usable from **375 px** width).
- **Allowed e-mail domains:** `student.pk.edu.pl`, `doktorant.pk.edu.pl` (role `student`), and `pk.edu.pl` (role `lecturer`).
- **UI language:** All user-facing UI text and error messages are in **Polish**.
- **Timetable formats:** PK spreadsheets (`.xlsx`, `.xls`) and text-layer `.pdf` files (IMF weekly grid and FK Planer day cards).

## 3. Functional requirements

### 3.1 Summary table

| ID | Requirement | Status |
| --- | --- | --- |
| `KON-01` | Accounts can only be created with PK domains (`student.pk.edu.pl`, `doktorant.pk.edu.pl` → `student`; `pk.edu.pl` → `lecturer`). The server derives the role from the domain and ignores any client-supplied role. | Implemented |
| `KON-02` | Verification and reset codes are 6 digits, valid for 15 minutes, limited to 5 attempts, and single-use. | Implemented |
| `KON-03` | Sign-in returns the same `401` error for unknown e-mail and wrong password. Rate limits apply per e-mail (5 / 15 min) and per IP (50 / 15 min) with retry timing. | Implemented |
| `KON-04` | Sessions expire after 30 days of inactivity (90 days max). Revoking a role takes effect on the next request without signing the user out. | Implemented |
| `IMP-01` | Admin uploads a `.xlsx` or `.xls` plan (≤ 10 MB) for a cohort and receives a row-level report (valid count, error count, warnings, new `plan_version`). Invalid or empty-result imports fail without modifying the existing plan. Non-admin roles receive `403`. | Implemented |
| `IMP-02` | Admin uploads a text-layer `.pdf` in `grid` layout (1 file) or `cards` layout (1–7 day files), ≤ 10 MB per file. Scans without a text layer, unknown layouts, or reader timeouts are rejected (`422`) without modifying the existing plan. | Implemented |
| `IMP-03` | Re-importing a cohort plan replaces class series/occurrences while preserving existing `student_group` records and `group_membership` assignments. | Implemented |
| `GRP-01` | Students save their group choice once; repeat saves are rejected (`409`). All selected groups must belong to the same cohort. | Partial *(backend `GET /groups` and `PUT /users/me/groups` implemented; frontend `src/app/group-choice.tsx` / `src/services/plan-groups.ts` still pending integration)* |
| `PLN-01` | User schedule is built from the cohort base plan, the user's groups, and semester calendar rules (week A/B, holidays), ready to apply lecturer change notices. | Partial *(served by `backend/src/plans/`; lecturer change-notice submission not yet implemented)* |
| `PLN-02` | Personalization (hidden, added, and custom classes) never alters the official cohort plan or its `plan_version`/`plan_hash`. | Partial *(device-side personalization and backend `GET /plans/my` read-side for `ADDED_CLASS`/`HIDDEN_CLASS` implemented; backend write endpoints and `CUSTOM_CLASS` not yet implemented)* |
| `ZMN-01` | Lecturers can cancel a class, change room/time, or add a class for a single occurrence or a series. Changing another lecturer's class returns `403`. Each accepted change increments `plan_version`/`plan_hash` and retains override history. | Planned |
| `ZMN-02` | *Starosta* proposes a room change for their dean group; proposals require lecturer approval and never overwrite an active lecturer change. | Planned |
| `POW-01` | Change notifications are delivered to members of affected groups. | Planned |
| `POW-02` | Users receive local reminders for upcoming classes from their cached schedule. | Planned |
| `EKS-01` | Users can export their full-semester schedule to an `.ics` file. | Implemented |

### 3.2 Offline decision table (`OFF-01`)

| Situation | App behavior |
| --- | --- |
| Offline, cached snapshot exists | Display the cached plan with an offline banner showing `lastSyncedAt`. |
| Offline, no cached snapshot | Display an offline / no-connection screen. |
| Server error, cached snapshot exists | Display the cached plan with a stale/update-error warning. |
| Server error, no cached snapshot | Display an error state with a **„Spróbuj ponownie”** retry button. |
| Push announced a newer version, fetch failed | Display **„Plan może być nieaktualny”** *(planned, requires push)*. |

## 4. Business rules

- **`R1` (Change precedence & override history):** Lecturer changes take precedence over *starosta* room proposals. Between equal-priority changes, the newer one wins and the previous is marked overridden. Withdrawing an active change restores the base imported value or the remaining active change.
- **`R2` (Effective role hierarchy):** Computed server-side on every request: `admin` > `starosta` > domain role (`student` or `lecturer`).
- **`R3` (1:1 *starosta* scope):** One dean group has at most one active *starosta*, and one *starosta* moderates at most one dean group.
- **`R4` (Cohort plan version bumps):** `plan_version` and `plan_hash` increment only on admin re-import, approved group-assignment changes affecting the cohort plan, or accepted lecturer change notices. Individual student personalization never bumps them.

## 5. Authorization matrix (default deny)

Every action not explicitly granted is denied. Accessing a foreign or nonexistent resource returns the same **`403`** response. The detailed 15-action backend matrix lives in [`docs/sections/accounts/permissions.md`](../sections/accounts/permissions.md).

| Action | Student | Starosta | Lecturer | Admin |
| --- | --- | --- | --- | --- |
| Import semester plan | No | No | No | Yes |
| One-time group choice | Own account, once | Own account, once | No | No |
| Approve/reject group change | No | Own scope, not own request | No | No |
| Edit group assignments | No | Own scope, not target self | No | No |
| Submit class change notice | No | No | Own classes only | No |
| Edit Teams link on class | No | No | Own classes only | No |
| Assign/revoke *starosta* role | No | No | No | Yes |

## 6. External interfaces

- **UI:** Polish-only copy, light/dark themes aligned with Figma, explicit handling of all 4 states (**loading**, **empty**, **error** with „Spróbuj ponownie”, and **offline banner**).
- **API:** Plan API contract (imports, plans, groups, group change requests, change notices) in [`contract/openapi.yaml`](../../contract/openapi.yaml) (OpenAPI 3.1); auth and starosta endpoints are documented in [`backend/README.md`](../../backend/README.md). Application errors use `{ "error": "<code>" }` (unmatched-route 404s in `backend/src/app.ts` use Fastify's default 404 shape). Plan reads emit `ETag`, `X-Plan-Version`, and `X-Plan-Hash` and support `304 Not Modified`.
- **Transport:** Credentials and API traffic require **HTTPS** in production.
- **SMTP:** 6-digit verification and password reset codes are sent via SMTP and never written to application logs.

## 7. Data rules

- Each cohort owns one official plan version (`plan_version`) and hash (`plan_hash`).
- Class series belong to a cohort; occurrences represent concrete dated instances per the semester calendar.
- User e-mails are unique case-insensitively.
- Deleting a user account removes server-side account data *(planned backend endpoint)* and clears the local offline plan cache on the device *(implemented)*.
- Physical PostgreSQL 17 schema (**27 tables, 17 enums** across `backend/migrations/0001`–`0010`): [`docs/database/AGENTS.md`](../database/AGENTS.md) and [`docs/database/schema-details.md`](../database/schema-details.md) (always verify physical tables, columns, and enums against `backend/migrations/*.sql`).

## 8. Non-functional requirements

| ID | Area | Requirement | Verification |
| --- | --- | --- | --- |
| `NF-01` | Performance | Weekly schedule opens in **< 2 s**; cached plan renders before network response arrives. | Device check |
| `NF-02` | Latency | Within **10 s** of saving a change, the updated plan is fetchable and the notification is handed to the push provider. | Demo measurement |
| `NF-03` | Reliability | Failed imports leave the current plan unchanged; failed push deliveries are retried while the in-app inbox record persists. | Integration test |
| `NF-04` | Security | Default-deny server authorization; passwords `10–256` chars hashed per OWASP (`argon2id`); zero passwords/tokens/codes in logs. | Permission tests, log check |
| `NF-05` | Privacy | Collect minimal PII (PK e-mail on `app_user`, imported lecturer names on `lecturer`; no phone numbers); personal customizations are visible only to their owner. | Schema inspection |
| `NF-06` | Accessibility | At least **WCAG 2.1 AA** contrast in light and dark modes; color is never the sole indicator of meaning. | Screen inspection |
| `NF-07` | Usability | Most frequent actions (open today's plan, submit a change notice) take at most **3 taps** from the start screen. | User test |

## 9. Traceability

| PRD goal | SRS requirements | Jira tickets | Key tests |
| --- | --- | --- | --- |
| Plan available offline & exported | `OFF-01`, `PLN-01`, `PLN-02`, `EKS-01` | `SCRUM-87`, `SCRUM-61` | `plan-repository-lifecycle.test.ts`, `plan-cache.test.ts`, `plan-routes.test.ts`, `plans-integration.test.ts`, `plan-expander.test.ts`, `plan-personalization.test.ts`, `plan-export-web.test.ts` |
| Faculty timetable reaches students | `IMP-01`, `IMP-02`, `IMP-03`, `GRP-01` | `SCRUM-90`, `SCRUM-99`, `SCRUM-100`, `SCRUM-91` | `plan-import-routes.test.ts`, `plan-import.test.ts`, `pdf-import-routes.test.ts`, `pdf-reader-runner.test.ts`, `pdf-reader-map.test.ts`, `groups-routes.test.ts`, `groups-import-flow.test.ts`, `backend/pdf-reader/tests/` |
| PK-only accounts & access control | `KON-01`–`KON-04`, `R2`, `R3`, `NF-04` | `SCRUM-42`, `SCRUM-52`, `SCRUM-53`, `SCRUM-55` | `sign-up.test.ts`, `sign-in.test.ts`, `sign-in-limit.test.ts`, `verify-email.test.ts`, `verification-code.test.ts`, `password-reset-confirm.test.ts`, `authorization.test.ts`, `ownership.test.ts`, `role-assignment-routes.test.ts`, `sql-injection.test.ts`, `log-redaction.test.ts`, `secrets-hygiene.test.ts` |
| Changes reach affected users | `ZMN-01`, `ZMN-02`, `POW-01`, `POW-02`, `R1` | Planned | Pending |
