# Schedule: architecture

## Purpose

Every user sees a plan built from their groups, with applied change notices, and it keeps working without a connection (ROADMAP P4–P7, F5, C3, C4).

## Current state (mock mode + plan repository)

- `PlanRepositoryProvider` (`src/state/plan-repository.tsx`, pure coordinator `src/state/plan-repository-lifecycle.ts`) is the single source of truth for student, starosta, and lecturer plans across the app (`SCRUM-87`). It reads the per-user offline cache first, refreshes via `planService` (`src/services/plan.ts`, switching in one line between `src/services/plan-mock.ts` and `src/services/plan-http.ts` backed by `src/services/http-client.ts` based on `EXPO_PUBLIC_API_URL`), overlays local `PlanPersonalizationProvider` state without mutating the official plan, and keeps mock-mode `applyChange(notice)` and `setTeamsUrl(classId, url)` live across role views (superseding the removed PoC `ScheduleProvider` and `usePlanSync`).
- `ScheduleClassItem` in `src/data/mock-schedule.ts` carries optional `remote?: boolean` and `teamsUrl?: string` (`mon-4` *Hurtownie danych* taught by `dr Anna Nowak`, linked from `src/data/mock-lecturer.ts` `lect-hd` / `later-hd`). Mapped API occurrences (`PlanScheduleClassItem` in `src/data/plan-mapper.ts`) retain `seriesId?: string` alongside `remote` and `teamsUrl`. URL validation (`https://teams.microsoft.com/…` only, Polish error messages) lives in `src/data/teams-link.ts`, and pure lecturer day-plan state/badge helpers live in `src/data/lecturer-plan.ts`.
- Lecturer day plan (`src/app/lecturer/(tabs)/index.tsx`) and lecturer tab bar (`src/app/lecturer/(tabs)/_layout.tsx`) wire live unread notification counts from `useNotifications()` (`SCRUM-64`) and pending room proposals from `useRoomProposals()` (SCRUM-66). Both student and lecturer plan screens wire `RefreshControl` pull-to-refresh and `OfflineBanner` (displaying `lastSyncedAt` and `version-mismatch` stale copy).
- Cross-section handoffs from SCRUM-66:
  - `room-proposals` contract, entry point, mock service, and provider (`src/services/room-proposals-types.ts`, `room-proposals.ts`, `room-proposals-mock.ts`, `src/data/room-proposals.ts`, `src/data/mock-room-proposals.ts`, `src/state/room-proposals.tsx`, mounted in `src/app/_layout.tsx`) are scaffolded for `SCRUM-68` (`changes-notifications`), which will build `src/app/lecturer/(tabs)/proposals.tsx` and align field names with Phase 0 / `SCRUM-47`.
  - Student-side rendering of `ClassCard` `remote` and `onPressTeams` from `ScheduleClassItem` in `src/app/student/plan.tsx` belongs to `SCRUM-60`.
- `src/data/groups.ts` defines the group model of the PoC: field of study, dean group (`GL1`…), lab and exercise subgroups, and the one-time choice saved through `authService.saveGroupChoice`.
- Group choice on the groups of the imported plan (SCRUM-97): the `plan-groups` contract (`src/services/plan-groups-types.ts`, entry point `plan-groups.ts`, mock `plan-groups-mock.ts`) lists the cohorts of the plan (`listCohorts`) and the groups of one cohort (`cohortGroups`, `CohortGroup` with `parentCodes`). The mock serves `MOCK_PLAN_COHORTS` (`src/data/mock-plan-groups.ts`), generated from the plan files in `src/fixtures/plans` by `groupsFromOferta` (`src/data/plan-groups-import.ts`) and pinned to them by a test. Sign-up and `group-choice.tsx` pick from these cohorts; the choice is saved as `GroupChoice.plan { cohortId, groups }` next to the compatibility codes `deanGroup`/`lab`/`exercise` (blank when the cohort has no such group). `parseGroupChoice`/`copyGroupChoice` (`src/data/groups.ts`) are the only parser and deep copy of a stored choice (session storage, `auth-mock`, `auth-http`). The Grupa tab shows plan groups with a note instead of the change form (requests cover demo groups only), and the admin cannot make such a student a starosta (`plan-groups` in `checkAssignment`). As in `GET /groups` (SCRUM-91), `GL*` codes (`GL1`, `CY_GL1`, `SIRR_GL`) are dean groups. The model still differs from it: no group UUIDs, several parents per group instead of one `parentGroupId`, and no endpoint for cohorts; see the open question in `schedule_todo.md`.
- Plan tabs (`main`, `labs`), week grid with week A/B and the holiday column, week navigation, the `TERAZ` card from the clock, the `.ics` export sheet (see Week export below).
- On the device: the session, the settings (SCRUM-65), the plan personalization below, and the versioned per-user offline plan cache (`src/services/plan-cache*`, see Device storage below).
- Week export (SCRUM-61): `buildPlanIcs` (`src/data/ics-export.ts`) turns the plan into one .ics event per class meeting of the semester (Europe/Warsaw, week A/B, no days off or cancelled meetings) from `repo.calendar` (for lecturers, `deriveLecturerCalendar` keeps `WINTER_SEMESTER_2026` when occurrences fall inside it and falls back to the occurrence date span in later semesters because `LecturerPlanResponse` in `contract/openapi.yaml` omits `semester` — follow-up for accurate `daysOff`/`weekAStart`); `ExportSheet` (`src/components/export-sheet.tsx`) reads semester weeks from `usePlanRepository().daysForWeek(monday).days`; `sharePlanFile` shares it on the phone (`expo-sharing`) or downloads it on the web; the week grid shows days off as a holiday column.
- Current week (SCRUM-61 / SCRUM-87): `PlanRepositoryProvider` computes the live week (`weekMonday`, `currentWeekMonday`), `daysForWeek(monday, fieldClasses)` maps cached semester occurrences (`mapOccurrencesToWeekDays`) and overlays personalization, and refreshes when returning to foreground (`AppState` `active`) or reconnecting (`offline -> online`); the lecturer change form (`src/app/lecturer/change.tsx`) and header take their dates from `usePlanRepository().days`.
- Group change requests (SCRUM-62): the `group-changes` contract with an in-memory mock (`src/services/group-changes*`) keeps requests and each student's assignment; the Grupa tab (`src/app/student/group.tsx`, `useMyGroup`) shows the groups, sends and cancels requests and copies groups changed by the service into the session. The starosta methods (`listRequests`, `approve`, `reject`, `moveStudent`, `listMembers`) serve the starosta panel.
- Day plan (SCRUM-60 / SCRUM-87): `src/app/student/plan.tsx` reads from `usePlanRepository()`, takes the day content from `dayContent` (`src/data/day-plan.ts`) with `hiddenIdsForDay`, overlays hidden classes from `PlanPersonalizationProvider` (matched by `seriesId ?? id` per user on the device), shows `OfflineBanner` / `ErrorState` / `LoadingState` from repository `viewState`, and shows the change banner from the notifications inbox; `CustomizePlanSheet` opens the plan browser or hide mode.
- Starosta panel (SCRUM-72): `src/app/starosta/index.tsx` with `useStarostaPanel` (`src/hooks/use-starosta-panel.ts`) loads the group's requests, members and subgroup seats (from `getMyGroups`, no contract change) on focus, approves, rejects and moves lab students with a double-tap lock, and keeps the decisions of the current visit on screen; labels and counts are pure functions in `src/data/starosta-panel.ts`.
- Plan from the plan files (SCRUM-95): for an account with groups picked from the plan, `useMyPlan` (`src/hooks/use-my-plan.ts`) builds the week from the classes of its cohort (`MOCK_PLAN_CLASSES`, static parser output) with `studentPlanTemplate` (`src/data/student-plan.ts`): whole-year classes plus the picked groups' classes, as a Monday-to-Friday template with week A/B and date rules read from the plan's week markers (`readWeekMarker` in `src/data/plan-dates.ts`, checked by `meetsOn`). The week, the day, TERAZ and the .ics file then use the same `datedWeek` / `browsedWeek` / `buildPlanIcs` as the demo plan. Demo accounts keep the demo plan from `ScheduleProvider`. When the plan endpoint (L-2) arrives, the template is replaced by the server's plan for the student's groups.
- Plan browser (SCRUM-63 / SCRUM-87): the `field-plan` contract with a mock (`src/services/field-plan*`) plus `usePlanRepository().officialDays` make the field plan (`buildFieldPlan`); saved tabs (searches over the whole field) and classes added from the browser are kept per user on the device by `PlanPersonalizationProvider` and never change the official plan; the week grid places overlapping classes side by side (`dayLanes`).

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

- **Storage choice (SCRUM-87, verified against Expo SDK 58 `~58.0.14`):**
  - **Native (`src/services/plan-cache.ts`):** `expo-file-system` (`Directory`, `File`, `Paths.document`) storing one JSON envelope per user under `Paths.document/plan-cache/` (`planCacheFileName(userKey)` = `plan-<slug>-<fnv1a64>.json`). Writes and clears are serialized per `userKey` and atomic: serialized JSON is written to a uniquely suffixed `.tmp` sibling file and moved over the target with `temp.move(target, { overwrite: true })`, cleaning up `.tmp` on failure. Chosen over `expo-sqlite` because the effective plan is always replaced atomically as a whole document (quality attributes 3.1), needs no relational query layer or SQLite native dependency, and reuses the `expo-file-system` module already installed for `.ics` export. Kept strictly separate from `SCRUM-39`'s `src/services/plan-storage.ts` (admin XLSX import metadata).
  - **Web (`src/services/plan-cache.web.ts`):** SSR-safe `localStorage` using `planCacheWebKey(userKey)` = `thegoodplanner.plan-cache.v1:<encodeURIComponent(userKey)>`.
  - **Per-user isolation & cleanup:** `userKey` is `personalizationKey(user)` (`<id>|<normalizedEmail>`). `parseCachedPlan(raw, expectedUserKey)` rejects cross-user payloads, malformed occurrences, and unknown schema versions (returning `null` for a clean re-download). `clearCachedPlan(user)` removes only that user's copy on permanent account deletion (`settings-screen.tsx`), while `401` sign-out leaves the stored plan intact.
- **V1 cache envelope shape (`PLAN_CACHE_SCHEMA_VERSION = 1` in `src/services/plan-cache-parse.ts`):**
  - Union of `CachedStudentPlanEnvelope` (`role: 'student' | 'starosta'`, `plan: MyPlanResponse`) and `CachedLecturerPlanEnvelope` (`role: 'lecturer'`, `plan: LecturerPlanResponse`):
    - `schemaVersion: 1`
    - `userKey: string`
    - `role: 'student' | 'starosta' | 'lecturer'`
    - `planVersion: number` (non-negative integer)
    - `planHash: string`
    - `savedAt: string` (server timestamp `MyPlanResponse.savedAt` or `LecturerPlanResponse.updatedAt`; preserved across HTTP `304 Not Modified`)
    - `lastSyncedAt: string` (device sync timestamp updated on both HTTP `200` and `304`; shown in `OfflineBanner`)
    - `plan`: full `MyPlanResponse` (`cohort`, `groups`, `semester: SemesterCalendar`, `occurrences: PlanOccurrence[]`, `personalization`) or `LecturerPlanResponse` (`lecturerId`, `displayName`, `occurrences: PlanOccurrence[]`).
- **Handoff to C5 local reminders (`changes-notifications` section):**
  - Reminders can read `loadCachedPlan(user)` directly (`src/services/plan-cache.ts` / `.web.ts`) on background/startup or consume `usePlanRepository()` (`occurrences`, `calendar`, `effectiveHiddenIds`, `planVersion`, `planHash`) in mounted screens.
  - When scheduling local notifications offline from the v1 envelope:
    1. Read `plan.occurrences` and skip occurrences with `status === 'CANCELLED'` or dates matching `plan.semester.daysOff` (for student/starosta envelopes).
    2. Exclude occurrences whose `seriesId` or `id` is in `effectiveHiddenIds` (local `PlanPersonalizationProvider.hiddenClassIds` unioned with `plan.personalization.hiddenSeriesIds`), and include user-added classes from `PlanPersonalizationProvider`.
    3. Reschedule all upcoming reminders as a whole whenever `planVersion` or `planHash` changes so cancelled or moved classes never leave stale alarms.

## Open questions

- Export format and channel (P7): `.ics` file, PDF for printing (meeting 28.10), or both.
- Where personalization (tabs, filters, hidden classes) lives: device only, or synced to the account.
- Week A/B calendar source for the semester.
