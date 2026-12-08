# Schedule: architecture

## Purpose

Every user sees a plan built from their groups, with applied change notices, and it keeps working without a connection (ROADMAP P4–P7, F5, C3, C4).

## Current state (PoC on mock data)

- `ScheduleProvider` (`src/state/schedule-store.tsx`) holds the mock plan in memory; the lecturer's change form updates the student plan live (SCRUM-38), and `setTeamsUrl(classId, url)` updates a class's Microsoft Teams link via the pure immutable helper in `src/data/schedule-changes.ts` (SCRUM-66).
- `ScheduleClassItem` in `src/data/mock-schedule.ts` carries optional `remote?: boolean` and `teamsUrl?: string` (`mon-4` *Hurtownie danych* taught by `dr Anna Nowak`, linked from `src/data/mock-lecturer.ts` `lect-hd` / `later-hd`). URL validation (`https://teams.microsoft.com/…` only, Polish error messages) lives in `src/data/teams-link.ts`, and pure lecturer day-plan state/badge helpers live in `src/data/lecturer-plan.ts`.
- Lecturer day plan (`src/app/lecturer/(tabs)/index.tsx`) and lecturer tab bar (`src/app/lecturer/(tabs)/_layout.tsx`) wire live unread notification counts from `useNotifications()` (`SCRUM-64`) and pending room proposals from `useRoomProposals()` (SCRUM-66).
- Cross-section handoffs from SCRUM-66:
  - `room-proposals` contract, entry point, mock service, and provider (`src/services/room-proposals-types.ts`, `room-proposals.ts`, `room-proposals-mock.ts`, `src/data/room-proposals.ts`, `src/data/mock-room-proposals.ts`, `src/state/room-proposals.tsx`, mounted in `src/app/_layout.tsx`) are scaffolded for `SCRUM-68` (`changes-notifications`), which will build `src/app/lecturer/(tabs)/proposals.tsx` and align field names with Phase 0 / `SCRUM-47`.
  - Student-side rendering of `ClassCard` `remote` and `onPressTeams` from `ScheduleClassItem` in `src/app/student/plan.tsx` belongs to `SCRUM-60`.
- `src/data/groups.ts` defines the group model of the PoC: field of study, dean group (`GL1`…), lab and exercise subgroups, and the one-time choice saved through `authService.saveGroupChoice`.
- Plan tabs (`main`, `labs`), week grid with week A/B and the holiday column, week navigation, the `TERAZ` card from the clock, the `.ics` export sheet (see Week export below).
- On the device: the session, the settings (SCRUM-65) and the plan personalization below; the plan itself is not stored yet.
- Week export (SCRUM-61): `buildPlanIcs` (`src/data/ics-export.ts`) turns the plan into one .ics event per class meeting of the semester (Europe/Warsaw, week A/B, no days off or cancelled meetings) from the demo semester calendar (`src/data/mock-semester.ts`); `sharePlanFile` shares it on the phone (`expo-sharing`) or downloads it on the web; the week grid shows days off as a holiday column.
- Current week (SCRUM-61): the live plan in `ScheduleProvider` is the current calendar week (`datedWeek`, `currentWeekMonday`), so lecturers' changes land there; other semester weeks are built from the series (`seriesWeek` in `src/data/plan-week.ts`) for the week navigation; the lecturer change form and header take their dates from the live week.
- Group change requests (SCRUM-62): the `group-changes` contract with an in-memory mock (`src/services/group-changes*`) keeps requests and each student's assignment; the Grupa tab (`src/app/student/group.tsx`, `useMyGroup`) shows the groups, sends and cancels requests and copies groups changed by the service into the session. The starosta methods (`listRequests`, `approve`, `reject`, `moveStudent`, `listMembers`) serve the starosta panel.
- Day plan (SCRUM-60): `src/app/student/plan.tsx` takes the day content from `dayContent` (`src/data/day-plan.ts`), hidden classes from the plan personalization (`hiddenClassIds`, per user on the device), the plan state from `usePlanSync` (`src/services/plan-sync*` mock plus `useNetworkStatus`) and the change banner from the notifications inbox; `CustomizePlanSheet` opens the plan browser or hide mode.
- Starosta panel (SCRUM-72): `src/app/starosta/index.tsx` with `useStarostaPanel` (`src/hooks/use-starosta-panel.ts`) loads the group's requests, members and subgroup seats (from `getMyGroups`, no contract change) on focus, approves, rejects and moves lab students with a double-tap lock, and keeps the decisions of the current visit on screen; labels and counts are pure functions in `src/data/starosta-panel.ts`.
- Plan browser (SCRUM-63): the `field-plan` contract with a mock (`src/services/field-plan*`) plus the student's live plan make the field plan (`buildFieldPlan`); saved tabs (searches over the whole field) and classes added from the browser are kept per user on the device by `PlanPersonalizationProvider` and never change the official plan; the week grid places overlapping classes side by side (`dayLanes`).

## Target

```
backend: groups + imported classes + active change notices ──► effective plan + version/hash
                                                                     │  GET plan (hash in header)
app:  plan service (contract + mock/HTTP) ──► device store (whole plan + hash + fetched-at)
                                                                     │
      plan screen reads the store first ◄────────────────────────────┘
      push "plan changed" (hash) ──► fetch ──► replace the store
      fetch fails and local hash ≠ pushed hash ──► "plan może być nieaktualny" notice
```

- **Effective plan** (Confluence architecture 3.1): import creates series and occurrences; changes apply to one occurrence or to all future occurrences of a series; lecturer beats starosta; for equal priority the newer change wins and the older one becomes `NADPISANA`.
- **My plan:** occurrences of the user's groups plus added classes minus hidden ones (`wpis_planu`), referencing classes and occurrences rather than copying them, so changes reach the plan automatically.
- **Recompute** the whole plan on every update (quality attributes 1.3) and download the whole plan when the version differs (3.1).
- **Groups:** one-time choice by the student; later changes are requests the starosta approves; the starosta can edit group assignments (ROADMAP).

## Backend groups API (SCRUM-91)

- **Endpoints (`backend/src/groups/routes.ts`):**
  - `GET /groups`: accessible to all signed-in roles (`['student', 'starosta', 'lecturer', 'admin']`). Accepts optional `cohortId`, `kind` (`GroupKind`), and `parentGroupId` query parameters with `additionalProperties: false` (Fastify strips unknown fields per `app.ts` defaults). When `cohortId` is omitted, falls back to the caller's first `group_membership.cohort_id`, or returns `400 { error: 'invalid-input' }` if the caller has no memberships yet. Missing explicit `cohortId` returns `404 { error: 'not-found' }`. Returns `{ cohortId, groups: GroupInfo[] }` ordered by kind (`DEAN`, `EXERCISE`, `LAB`, `LANGUAGE`, `ELECTIVE`, `OTHER`) then `code`.
  - `PUT /users/me/groups`: guarded on the route by `['student', 'starosta']` (`403 { error: 'forbidden' }` for `lecturer`/`admin`). Validates `{ cohortId, deanGroupId, labGroupId?, exerciseGroupId?, languageGroupId? }` (`additionalProperties: false`) and executes atomically in a PostgreSQL transaction (`backend/src/groups/groups-repo.ts`).
- **One-time choice & permissions:** Inside the transaction, `saveMyGroups` locks `SELECT id FROM app_user WHERE id = $1 FOR UPDATE`, checks existing `group_membership` rows, and calls `can({ userId, role, hasChosenGroups }, 'choose-own-groups', { target: { userId } })`. Sequential or concurrent repeat saves (even across cohorts) return `409 { error: 'already-chosen' }` matching `contract/openapi.yaml` without leaking extra fields.
- **Validation & display rules (`backend/src/groups/group-rules.ts`):**
  - `formatGroupDisplayName` derives Polish `GroupInfo.name` values (`Grupa dziekańska GL1`, `Laboratorium L3`, `Ćwiczenia C2`, `Grupa językowa J1`, `Grupa obieralna ...`, `Grupa ...`) without duplicating prefixes already present on imported codes (such as `grupa językowa J5 (mieszana)`).
  - `validateGroupSelection` checks that all selected groups exist (`404 not-found` otherwise), belong to `cohortId`, match their expected `group_kind`, and — when `parent_group_id IS NOT NULL` — match `deanGroupId` (returning `400 invalid-input` otherwise). Subgroups with `parent_group_id IS NULL` (cohort-wide `LANGUAGE` groups and combined exercises such as `C2 (GL3+GL4)` produced by `plan-parser.ts`) are allowed with any dean group in the cohort.
  - `AppDeps.groups?: GroupsRepo` in `backend/src/app.ts` is optional so test suites calling `stubAccountDeps()` remain unaffected.
- **Handoffs:**
  - **To `SCRUM-84` (`GET /plans/my`, `GET /plans/version`):** `PUT /users/me/groups` inserts `group_membership (user_id, student_group_id, cohort_id, group_kind)` and returns `{ choice, planVersion, planHash }` with `planHash: cohort.plan_hash ?? 'sha256:empty'`, matching `plan-repo.ts` queries (`student_group_id IS NULL OR student_group_id IN (SELECT student_group_id FROM group_membership ...)`).
  - **To `SCRUM-92` (seat limits & group change requests):** No SQL migration was added in `SCRUM-91` to avoid migration-number collisions with open PRs; `computeGroupOccupancy` currently returns `capacity: null, full: false`. `SCRUM-92` adds `student_group.capacity` and `409 group-full` enforcement, plus `POST/GET /group-change-requests` for changes after the one-time choice.
  - **To `SCRUM-97` (frontend group choice on real groups):** Consumes `GET /groups?cohortId=...` (`GroupInfo[]` with `parentGroupId`/`parentCode`) and `PUT /users/me/groups`. Listing cohorts (`GET /cohorts` or similar) remains out of scope for `SCRUM-91` and belongs to `SCRUM-97`.

## Device storage

- The storage module for the plan is a decision of the first C3 step: candidates are an Expo module for files or SQLite, checked against the current SDK docs. Record the choice and its reason here.
- The stored record holds the whole plan, its hash or version, and the fetch time.
- Reminders (changes-notifications section) read this store, so its shape is part of the handoff.

## Open questions

- Export format and channel (P7): `.ics` file, PDF for printing (meeting 28.10), or both.
- Where personalization (tabs, filters, hidden classes) lives: device only, or synced to the account.
- Week A/B calendar source for the semester.
