# Schedule: AGENTS.md

Rules for the schedule section: groups, main plan, offline plan cache, sync, personalization, and `.ics` export. Root [`AGENTS.md`](../../../AGENTS.md) applies in full. Design detail is in [`architecture.md`](./architecture.md); the active plan is in [`schedule_todo.md`](./schedule_todo.md).

## Scope

- **Jira:** epics `SCRUM-58`, `SCRUM-82`, and `SCRUM-89` (done: `SCRUM-60`–`SCRUM-63`, `SCRUM-72`, `SCRUM-84`, `SCRUM-87`, `SCRUM-91`, `SCRUM-95`, `SCRUM-97`; planned: `SCRUM-85` lecturer plan, `SCRUM-92` group capacity & change requests, real `GET /groups` frontend wiring).
- **Requirements (`docs/product/srs.md`):** `GRP-01` (one-time group choice and starosta-approved swaps), `PLN-01` (`backend/src/plans/` effective plan endpoints), `PLN-02` (user-only personalization), `OFF-01` (offline cache and version/hash sync), `EKS-01` (`.ics` export), plus optional Teams links per class.
- **Out of scope:** campus maps, locations/commute routes, make-up class requests, and two-way Google Calendar sync.

## Read before starting

- Active Jira ticket and acceptance criteria.
- API contract: [`contract/openapi.yaml`](../../../contract/openapi.yaml) (`/plans/*`, `/groups`, `/users/me/groups`, `/group-change-requests/*`).
- Physical DB schema: [`docs/database/AGENTS.md`](../../database/AGENTS.md) and `backend/migrations/0005`, `0006`, `0009`.
- Code: `src/state/plan-repository.tsx`, `src/state/plan-repository-lifecycle.ts`, `src/state/plan-personalization.tsx`, `src/services/plan*.ts`, `src/services/plan-cache*.ts`, `src/services/plan-groups*.ts`, `src/services/group-changes*.ts`, `src/services/field-plan*.ts`, `src/data/plan-mapper.ts`, `src/data/groups.ts`, `src/data/ics-export.ts`, `src/components/week-grid.tsx`, `src/components/export-sheet.tsx`, `src/app/student/`, `src/app/starosta/`, `backend/src/groups/`, `backend/src/plans/`.

## Owned paths

- **Frontend:** `src/state/plan-repository*.ts(x)`, `src/state/plan-personalization.tsx`, `src/services/plan*.ts`, `src/services/group-changes*.ts`, `src/services/field-plan*.ts`, `src/data/plan-*.ts`, `src/data/day-plan.ts`, `src/data/groups.ts`, `src/data/ics-export.ts`, `src/data/semester.ts`, `src/data/week-*.ts`, `src/data/starosta-panel.ts`, `src/data/teams-link.ts`, `src/app/student/`, `src/app/starosta/`.
- **Backend:** `backend/src/groups/`, `backend/src/plans/`.

## Section checks

- Root frontend and/or backend Definition of Done.
- Pure schedule logic (filtering, mapping, week A/B, holidays, stale detection, `.ics` export, group rules) is unit tested in `src/data/__tests__/` or `backend/test/`.
- Manual airplane-mode check for any offline storage or sync change (app opens stored plan and shows `lastSyncedAt` / stale notice when version differs).

## Rules

- Plan screens read from `usePlanRepository()` (backed by device storage `plan-cache*`) and never block rendering on the network.
- Device snapshots are replaced atomically as a whole document when `planVersion` or `planHash` differs; no partial patches.
- The server computes the effective plan (`backend/src/plans/`); the app does not reapply change notices to server occurrences.
- User personalization (saved tabs, filters, hidden/added/custom classes) never alters the official cohort plan or its `plan_version`/`plan_hash`.
- Cache schema changes bump `PLAN_CACHE_SCHEMA_VERSION` (`src/services/plan-cache-parse.ts`) and trigger a clean re-download; never read an old format as the new one.
- One-time group choice (`PUT /users/me/groups`) locks `app_user FOR UPDATE` and returns `409 already-chosen` on repeats; later changes go through starosta-approved requests.

## Handoffs

- **Plan-import:** imported cohort classes, groups, rooms, and lecturers feed `GET /groups` and `GET /plans/my`.
- **Changes-notifications:** accepted change notices update occurrences and bump `plan_version`/`plan_hash`; push signals trigger plan sync; local reminders read `plan-cache*`.
- **App-shell:** `ClassCard`, `WeekGrid`, `OfflineBanner`, and state primitives.
