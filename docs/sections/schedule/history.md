# schedule history (archived 2026-12-13)

> Archived snapshot of completed steps, resolved open questions, and historical handoff logs moved out of [schedule_todo.md](./schedule_todo.md) to keep active section context below 24 KB. Read only when tracing past decisions or regressions.

---
# schedule todo


Epics: SCRUM-58 Role screens: every app screen working on mock data · SCRUM-89 Plan import & group management backend · Created 2026-11-30.
Sources: SCRUM-62, SCRUM-63, SCRUM-72 (starosta panel, uses the group-changes contract); Figma "Student · Moja grupa i zmiana grupy" and "Student · Przeglądarka planu"; `StudentGrupy.dc.html`, `StarostaGrupa.dc.html` and `StudentFiltry.dc.html` in the prototype; Confluence "Model danych (ERD)" (tables `grupa`, `czlonkostwo_grupy`, `przypisanie_roli`, enum `status_prosby`); `docs/sections/schedule/architecture.md` (personalization never changes the official plan); SCRUM-91 (ROADMAP P3, P4; depends on SCRUM-83, SCRUM-90; drives SCRUM-84 and SCRUM-97); `contract/openapi.yaml` (`GET /groups`, `PUT /users/me/groups`); `backend/migrations/0005_university_schedule.sql` & `0006_groups.sql`; `backend/src/imports/plan-parser.ts` & `import-repo.ts` (SCRUM-90); `docs/sections/accounts/permissions.md` (`choose-own-groups`); unmerged PRs inspected for alignment: `origin/feat/SCRUM-84-semester-calendar-my-plan`, `origin/feat/SCRUM-97-group-choice-on-real-groups`, `origin/feat/SCRUM-55-starosta-endpoints`, `origin/feat/SCRUM-87-plan-repository-offline-copy`.


~~Ticket in progress: SCRUM-60 (all steps done, pull request pending; SCRUM-61, SCRUM-62, SCRUM-63 and SCRUM-72 merged) · Branch: feat/SCRUM-60-day-plan · Next step: none in SCRUM-60~~ (2026-12-08: SCRUM-60 merged to main; starting SCRUM-91 planning)
Ticket in progress: SCRUM-91 (all steps done, pull request pending) · Branch: feat/SCRUM-91-group-list-and-save-my-groups · Next step: none in SCRUM-91

Epics: SCRUM-58 Role screens: every app screen working on mock data · SCRUM-82 Plan from backend and offline sync · Created 2026-11-30.
Sources: SCRUM-62, SCRUM-63, SCRUM-72 (starosta panel, uses the group-changes contract); Figma "Student · Moja grupa i zmiana grupy" and "Student · Przeglądarka planu"; `StudentGrupy.dc.html`, `StarostaGrupa.dc.html` and `StudentFiltry.dc.html` in the prototype; Confluence "Model danych (ERD)" (tables `grupa`, `czlonkostwo_grupy`, `przypisanie_roli`, enum `status_prosby`); `docs/sections/schedule/architecture.md` (personalization never changes the official plan); SCRUM-87 (ROADMAP C3, C4); SCRUM-83 (`origin/feat/SCRUM-83-plan-api-contract:contract/openapi.yaml`); SCRUM-56 (`feat/SCRUM-56-http-client-and-auth-integration:src/services/http-client.ts`, `src/services/auth.ts`); SCRUM-95 (`origin/feat/SCRUM-95-week-day-plan-real-data:src/hooks/use-my-plan.ts`); Confluence "atrybuty jakosciowe" 1.1, 1.3, 3.1.

## Current state
SCRUM-97 (group choice on the groups of the imported plan): SCRUM-97.1–SCRUM-97.4 done, PR #32 review fixes applied, `GL*` read as dean groups · Branch: feat/SCRUM-97-group-choice-on-real-groups · Next step: PR #32 re-review; the remaining differences from `GET /groups` are in Open questions
Ticket in progress: SCRUM-87 (SCRUM-87.1–SCRUM-87.6 implemented + PR #43 review fixes applied; manual phone/browser verification & PR #43 merge pending) · Branch: feat/SCRUM-87-plan-repository-offline-copy · Next step: PR & manual verification checklist
Ticket in progress: SCRUM-95 (SCRUM-95.1–SCRUM-95.6 done, PR #36 waiting for review; the plan-file week now comes through the plan repository of SCRUM-87) · Branch: feat/SCRUM-95-week-day-plan-real-data · Next step: PR #36 review


## Steps

### SCRUM-62 My group: group change request (student)
- [x] SCRUM-62.1 Group-changes contract and group screen logic
  - Files: `src/services/group-changes-types.ts`, `src/data/group-changes.ts`, `src/data/__tests__/group-changes.test.ts`
  - Done when: tests cover Polish plurals of people and requests, group descriptions, the screen eyebrow, option and status labels, request dates, reason trimming, the send rule, splitting the pending request from the history, the starosta's waiting count without their own request, and the session sync.
  - Depends on: none
- [x] SCRUM-62.2 In-memory group-changes mock with demo data
  - Files: `src/data/mock-group-changes.ts`, `src/services/group-changes-mock.ts`, `src/services/group-changes.ts`, `src/services/__tests__/group-changes-mock.test.ts`
  - Done when: tests show sending, cancelling, every error code, approval changing the assignment and group sizes, rejection, moving a student, a full subgroup, copies returned, and the session's groups applying until the service changes them.
  - Depends on: SCRUM-62.1
- [x] SCRUM-62.3 Grupa tab with my groups and change requests
  - Files: `src/hooks/use-my-group.ts`, `src/components/group-change-form.tsx`, `src/components/group-requests.tsx`, `src/app/student/group.tsx`
  - Done when: a student sees their groups instead of the placeholder, cannot send without a new subgroup, can send and cancel a request, sees the history; a starosta sees the number of waiting requests and the way into the panel.
  - Depends on: SCRUM-62.1, SCRUM-62.2
- [x] SCRUM-62.4 Browser check and section docs
  - Files: `docs/sections/schedule/schedule_todo.md`, `docs/sections/schedule/architecture.md`
  - Done when: the student and starosta flows and a one-off approval are checked in the browser in light and dark mode, and the handoff entry is written.
  - Depends on: SCRUM-62.3

### SCRUM-61 Student weekly plan: holidays and .ics export
- [x] SCRUM-61.1 Semester calendar and plan dates
  - Files: `src/data/mock-semester.ts`, `src/data/semester.ts`, `src/data/__tests__/semester.test.ts`, `src/data/mock-schedule.ts`
  - Done when: tests cover days off, week A/B parity from the week A Monday and the dates of one weekday across the semester.
  - Depends on: none
- [x] SCRUM-61.2 Plan .ics file for the whole semester
  - Files: `src/data/ics-export.ts`, `src/data/__tests__/ics-export.test.ts`
  - Done when: tests cover the Europe/Warsaw time zone, week A/B, cancelled classes, days off, semester bounds, changes in the shown week only, escaping and line folding.
  - Depends on: SCRUM-61.1
- [x] SCRUM-61.3 Sharing, export sheet and holiday column
  - Files: `src/services/plan-export.ts`, `src/services/plan-export.web.ts`, `src/components/export-sheet.tsx`, `src/components/week-grid.tsx`, `package.json`
  - Done when: the sheet offers only the .ics file, shares or downloads it and shows an error on failure; the week shows the holiday column instead of classes.
  - Depends on: SCRUM-61.2
- [x] SCRUM-61.4 Browser check and section docs
  - Files: `docs/sections/schedule/schedule_todo.md`, `docs/sections/schedule/architecture.md`
  - Done when: the holiday column and the downloaded file are checked in the browser in light and dark mode, and the handoff entry is written.
  - Depends on: SCRUM-61.3
- [x] SCRUM-61.5 Current week and other semester weeks
  - Files: `src/data/semester.ts`, `src/data/plan-week.ts`, tests in `src/data/__tests__/`
  - Done when: tests cover today's week (the next one at the weekend, the first or last outside the semester), the week label across months and years, the live week moved to real dates, other weeks from the series and the class running now.
  - Depends on: SCRUM-61.4
- [x] SCRUM-61.6 Live week and week navigation on the student plan
  - Files: `src/state/schedule-store.tsx`, `src/hooks/use-now.ts`, `src/components/week-nav.tsx`, `src/app/student/plan.tsx`, `src/components/week-grid.tsx`
  - Done when: the plan opens on the current week and today, the arrows browse the semester, "Bieżący" returns, and the TERAZ card follows the clock.
  - Depends on: SCRUM-61.5
- [x] SCRUM-61.7 Lecturer screens with the dates of the current week
  - Files: `src/data/change-form.ts`, `src/app/lecturer/change.tsx`, `src/data/mock-lecturer.ts`, `src/app/lecturer/(tabs)/index.tsx`
  - Done when: the change form offers the days of the live week ("Tylko 30.11") and the lecturer header names its Monday; a change shows in the student's current week.
  - Depends on: SCRUM-61.6
### SCRUM-63 Plan browser with filters, add to plan and saved tabs
- [x] SCRUM-63.1 Field-plan contract and filtering logic
  - Files: `src/services/field-plan-types.ts`, `src/data/field-plan.ts`, `src/data/__tests__/field-plan.test.ts`, `src/data/mock-schedule.ts`
  - Done when: tests cover building the field plan from the student's plan, each filter alone and combined, the filter options, the counter plurals, tab names, card lines and merging added classes into the plan days.
  - Depends on: none
- [x] SCRUM-63.2 Saved tabs storage and field plan mock
  - Files: `src/data/plan-personalization.ts`, `src/data/mock-field-plan.ts`, `src/services/field-plan-mock.ts`, `src/services/field-plan.ts`, tests
  - Done when: tests show broken or old saved data starting empty, data kept per user, adding and removing classes, saving a tab without duplicates and the mock returning copies.
  - Depends on: SCRUM-63.1
- [x] SCRUM-63.3 Personalization provider and field plan hook
  - Files: `src/state/plan-personalization.tsx`, `src/hooks/use-field-plan.ts`, `src/app/_layout.tsx`, `src/components/settings-screen.tsx`, `src/components/ui/select-field.tsx`
  - Done when: lint, tsc and all tests pass; deleting the account also clears the user's tabs and added classes.
  - Depends on: SCRUM-63.2
- [x] SCRUM-63.4 Plan browser screen
  - Files: `src/app/student/browse.tsx`, `src/components/field-class-card.tsx`, `src/components/browse-automations.tsx`
  - Done when: the screen matches the prototype: filters, counter, clear, results with "Dodaj" / "W planie", empty state, saving a tab and the switch.
  - Depends on: SCRUM-63.3
- [x] SCRUM-63.5 Saved tabs and added classes in the plan
  - Files: `src/app/student/plan.tsx`
  - Done when: saved tabs show matching classes of the whole field in the day view, added classes show in "Główny", and both survive a restart.
  - Depends on: SCRUM-63.4
- [x] SCRUM-63.6 Browser check and section docs
  - Files: `docs/sections/schedule/schedule_todo.md`, `docs/sections/schedule/architecture.md`
  - Done when: the flows are checked in the browser in light and dark mode and the handoff entry is written.
  - Depends on: SCRUM-63.5

### SCRUM-72 Starosta panel: group change requests and subgroup assignment
- [x] SCRUM-72.1 Starosta panel labels and counts
  - Files: `src/data/starosta-panel.ts`, `src/data/__tests__/starosta-panel.test.ts`
  - Done when: tests cover the request time, the target occupancy and full groups, the reason, the decision labels and error messages, own requests, which requests are shown, the members of a subgroup and the move targets.
  - Depends on: none
- [x] SCRUM-72.2 Panel data and actions
  - Files: `src/hooks/use-starosta-panel.ts`, `src/services/__tests__/group-changes-mock.test.ts`
  - Done when: the hook loads requests, members and seats on focus and approves, rejects and moves with a double-tap lock; flow tests show a move freeing a seat for an approval.
  - Depends on: SCRUM-72.1
- [x] SCRUM-72.3 Starosta panel screen
  - Files: `src/app/starosta/index.tsx`
  - Done when: the screen matches StarostaGrupa.dc.html: header, tiles, requests with decisions, subgroup assignment with moves, loading and error states.
  - Depends on: SCRUM-72.2
- [x] SCRUM-72.4 Browser check and section docs
  - Files: `docs/sections/schedule/schedule_todo.md`, `docs/sections/schedule/architecture.md`
  - Done when: the flows are checked in the browser in light and dark mode and the handoff entry is written.
  - Depends on: SCRUM-72.3
### SCRUM-95 Student week and day plan on real data
- [x] SCRUM-95.1 Classes of every cohort from the plan files
  - Files: `src/data/plan-classes-import.ts`, `src/data/mock-plan-classes.ts`, `src/data/__tests__/plan-classes-fixtures.test.ts`
  - Done when: the static mock equals what the parser reads from the three files in `src/fixtures/plans` (551 classes after dropping exact duplicates) and `UPDATE_PLAN_MOCK=1` rewrites it.
  - Depends on: none
- [x] SCRUM-95.2 Week markers as date rules
  - Files: `src/data/plan-dates.ts`, `src/data/semester.ts`, `src/data/mock-schedule.ts`, `src/data/plan-week.ts`, `src/data/ics-export.ts`, tests in `src/data/__tests__/`
  - Done when: tests read all 55 markers of the files (A/B, "bez …", date lists, halves of the semester, every second week) and `meetsOn` checks week A/B and the date rule for the week and the .ics file.
  - Depends on: SCRUM-95.1
- [x] SCRUM-95.3 The student's week from their groups
  - Files: `src/data/student-plan.ts`, `src/data/plan-week.ts` (`classMeta`), `src/data/__tests__/student-plan.test.ts`, `src/data/__tests__/plan-week.test.ts`
  - Done when: tests cover whole-year classes, the picked groups, shared classes of two groups, electives / volunteers / PE left out, kinds, rooms, notes, stable ids and the sample changes from today on.
  - Depends on: SCRUM-95.2
- [x] SCRUM-95.4 Plan screen, export and week grid on the student's plan
  - Files: `src/hooks/use-my-plan.ts`, `src/app/student/plan.tsx`, `src/components/export-sheet.tsx`, `src/data/week-lanes.ts` (`gridHours`), `src/components/week-grid.tsx`
  - Done when: an account with groups from the plan sees its plan in the day, week and .ics; demo accounts see the demo plan; the grid spans 7:00–22:00 when classes run from 7:30 to 21:15.
  - Depends on: SCRUM-95.3
- [x] SCRUM-95.5 Browser check and section docs
  - Files: `docs/sections/schedule/schedule_todo.md`, `docs/sections/schedule/architecture.md`
  - Done when: INF sem. 1 (GL3, C2, J1) and MAT rok I (grupa 11, L1, 1) accounts are checked in week A and B, the day view and the .ics file; the demo Student is unchanged.
  - Depends on: SCRUM-95.4
- [x] SCRUM-95.6 The plan-file week through the plan repository (after SCRUM-87)
  - Files: `src/services/student-plan-mock.ts`, `src/services/plan-mock.ts`, `src/services/auth-mock.ts` (`parseSeededToken` exported), `src/data/student-plan.ts`, `src/app/student/plan.tsx`, tests in `src/services/__tests__/` and `src/data/__tests__/student-plan.test.ts`
  - Done when: `useMyPlan` is gone and the two sample changes come from the plan mock (`withSampleChanges`: the current week from today only, days off skipped, applied before the plan hash); the plan mock gives an account with plan groups its plan-file week for every date of the semester (date rules checked per date), each class with its group code or "cały rocznik"; demo accounts and accounts without plan groups get the demo plan; an end-to-end test goes from sign-up and group choice to the occurrences of one Tuesday, and another shows the .ics export holds exactly those meetings; the INF account (GL3, C2, J1) is checked in the browser in the day view and in week A and B.
  - Depends on: SCRUM-95.5, SCRUM-87

### SCRUM-60 Student main plan (day): customize sheet, hidden classes, Teams and plan states
- [x] SCRUM-60.1 Day plan rules, hidden classes and plan sync
  - Files: `src/data/day-plan.ts`, `src/data/plan-personalization.ts`, `src/services/plan-sync*.ts`, tests
  - Done when: tests cover the day content (day off, labs tab, all hidden, no classes), the hidden count plural, the plan state from the refresh result and the network, the change banner, and hiding and restoring classes kept per user on the device.
  - Depends on: none
- [x] SCRUM-60.2 Customize sheet and day plan screen
  - Files: `src/components/customize-plan-sheet.tsx`, `src/hooks/use-plan-sync.ts`, `src/state/plan-personalization.tsx`, `src/app/student/plan.tsx`
  - Done when: the header button and "+ Zakładka" open "Dostosuj swój plan" (no alert), hide mode and "Przywróć" work and survive a restart, remote classes show "Zdalnie" and "Teams", empty states, the change banner and the four plan states show as in the prototype.
  - Depends on: SCRUM-60.1
- [x] SCRUM-60.3 Browser check and section docs
  - Files: `docs/sections/schedule/schedule_todo.md`, `docs/sections/schedule/architecture.md`
  - Done when: the flows are checked in the browser in light and dark mode and the handoff entry is written.
  - Depends on: SCRUM-60.2


### SCRUM-91 Group list and "save my groups" endpoints
Epic `SCRUM-89` (ROADMAP P3, P4). Depends on `SCRUM-83` (`contract/openapi.yaml`) and `SCRUM-90` (`POST /imports/xlsx`), both merged on `main`; drives `SCRUM-84` (`GET /plans/my`) and consumed by `SCRUM-97`; later subgroup changes go through `SCRUM-92`.

- [x] SCRUM-91.1 Pure group rules, validation helpers, and PostgreSQL groups repository
  - Files: `backend/src/groups/group-rules.ts`, `backend/src/groups/groups-repo.ts`, `backend/test/group-rules.test.ts`, `backend/test/groups-repo.test.ts`
  - Done when: pure unit tests cover Polish group display-name derivation (`DEAN`, `LAB`, `EXERCISE`, `LANGUAGE`, `ELECTIVE`, `OTHER`), occupancy/`full` calculation (`capacity: null, full: false` until a capacity column exists), UUID validation, and cohort/kind/parent consistency rules; PostgreSQL integration tests verify (AC1) listing groups of an imported/seeded cohort with `parentGroupId`, `parentCode`, `size`, and optional `kind`/`parentGroupId` filters (falling back to caller's cohort when `cohortId` is omitted and caller has memberships), (AC2) transactional one-time save inserting `group_membership` rows (`DEAN` required, optional `LAB`/`EXERCISE`/`LANGUAGE`) returning `{ choice, planVersion, planHash }` whose persisted rows match `SCRUM-84`'s `plan-repo.ts` query to return classes of `GL1`, `L3`, `C2`, (AC3) atomic refusal (`already-chosen`) under both sequential and concurrent saves when the student already has any `group_membership` (locking the `app_user` row `FOR UPDATE` inside the transaction so cross-cohort re-saves are also prevented), and (AC4) validation error (`invalid-input`) when any group belongs to another cohort, has the wrong `group_kind`, or has a non-null `parent_group_id` that does not match `deanGroupId` (while allowing subgroups with `parent_group_id IS NULL`, such as language groups or combined exercise groups from `plan-parser.ts`).
  - Depends on: `SCRUM-83` (merged), `SCRUM-90` (merged), open questions on `409 already-chosen` vs `guard.ts` `403` and `GET /groups` query parameters.
- [x] SCRUM-91.2 `GET /groups` and `PUT /users/me/groups` Fastify routes and app/server wiring
  - Files: `backend/src/groups/routes.ts`, `backend/src/app.ts`, `backend/src/server.ts`, `backend/test/groups-routes.test.ts`
  - Done when: `GET /groups` (`student`, `starosta`, `lecturer`, `admin`) and `PUT /users/me/groups` (`student`, `starosta`; `403` for `lecturer`/`admin`; `401` when unauthenticated) validate query/body with `additionalProperties: false` and match `contract/openapi.yaml` responses (`200`, `400 invalid-input`, `401 unauthorized`, `403 forbidden`, `404 not-found`, `409 already-chosen`); `AppDeps.groups` is optional (matching `planImports`, `SCRUM-84`'s `plans`, and `SCRUM-55`'s `roleAssignments`) so existing tests using `stubAccountDeps()` remain unaffected; `npm --prefix backend run lint`, `npm --prefix backend run typecheck`, and `npm --prefix backend test` pass.
  - Depends on: SCRUM-91.1
- [x] SCRUM-91.3 End-to-end import -> group list -> save groups integration test
  - Files: `backend/test/groups-import-flow.test.ts` (and `contract/openapi.yaml` only if a contract change is approved from Open questions)
  - Done when: a PostgreSQL integration test runs `POST /imports/xlsx` (`SCRUM-90`) on a real PK timetable fixture, queries `GET /groups?cohortId=...` to verify dean groups and subgroups by kind (AC1), saves `DEAN` + `LAB` + `EXERCISE` via `PUT /users/me/groups` and verifies the resulting `group_membership` rows select the exact classes for those groups plus whole-cohort classes (`student_group_id IS NULL`) compatible with `SCRUM-84` (AC2), verifies a second `PUT /users/me/groups` fails with `409 already-chosen` (AC3), and verifies cross-cohort / wrong-kind / wrong-parent saves fail with `400 invalid-input` (AC4).
  - Depends on: SCRUM-91.2
- [x] SCRUM-91.4 Section docs, `AGENTS.md` update, and PR handoff
  - Files: `docs/sections/schedule/architecture.md`, `docs/sections/schedule/schedule_todo.md`, `AGENTS.md`, `backend/README.md`
  - Done when: `GET /groups` and `PUT /users/me/groups` plus handoffs to `SCRUM-84`, `SCRUM-92`, and `SCRUM-97` are documented, backend Definition of Done (`npm --prefix backend run lint`, `npm --prefix backend run typecheck`, `npm --prefix backend test`) is green, and the PR proposal is drafted.
  - Depends on: SCRUM-91.3

### SCRUM-87 App: plan from the backend with an offline copy on the phone
Epic `SCRUM-82` (ROADMAP C3, C4). Depends on `SCRUM-83` (`contract/openapi.yaml`) and `SCRUM-56` (`src/services/http-client.ts`); consumed by `SCRUM-95` and `SCRUM-96`.
Creates one plan repository used by every plan screen, loads from backend on start and pull-to-refresh, keeps an atomic per-user offline copy on the device, shows `OfflineBanner` with the last update time when offline, overlays personalization (tabs, hidden and added classes), and falls back to the contract mock when `EXPO_PUBLIC_API_URL` is unset.

- [x] SCRUM-87.1 Plan API contract types, OpenAPI-to-UI mapper and personalization overlay
  - Files: `src/services/plan-types.ts`, `src/data/plan-mapper.ts`, `src/data/__tests__/plan-mapper.test.ts`
  - Done when: `plan-types.ts` mirrors `SCRUM-83` `contract/openapi.yaml` (`GET /plans/version`, `GET /plans/my`, `GET /plans/lecturer`, `PlanOccurrence`, `SemesterCalendar`, `PlanError`, `PlanService`); `plan-mapper.ts` maps all 9 OpenAPI `ClassType` values to `ClassKind`, `DeliveryMode`/`OccurrenceStatus`/`ChangeKind`/`Recurrence`/`teamsLink`/`SemesterCalendar` into `ScheduleDay[]` + `SemesterCalendar` + `groupsLabel` while retaining `seriesId`, applies user personalization (`addedClasses`, `hiddenClassIds` matched by both `seriesId` and `id`, saved `tabs`) on top of any reloaded plan without mutating the official plan (AC3), and derives repository view/stale states; unit tests and root DoD pass.
  - Depends on: `SCRUM-83` (`contract/openapi.yaml`)
- [x] SCRUM-87.2 Versioned offline device plan cache (native file storage and web localStorage)
  - Files: `src/services/plan-cache-parse.ts`, `src/services/plan-cache.ts`, `src/services/plan-cache.web.ts`, `src/services/__tests__/plan-cache.test.ts`
  - Done when: after verifying Expo SDK 58 `expo-file-system` docs (`File`, `Directory`, `Paths.document`), native storage writes/reads/clears a versioned JSON envelope (`PLAN_CACHE_SCHEMA_VERSION = 1`: `userKey`, `role`, `planVersion`, `planHash`, `savedAt`, `lastSyncedAt`, `plan`) per `personalizationKey(user)` without touching `SCRUM-39`'s `src/services/plan-storage.ts`, `.web.ts` mirrors it on SSR-safe `localStorage`, and tests cover atomic whole-plan replacement, per-user isolation, malformed/old-schema rejection returning `null` (clean re-download), and non-throwing storage error handling; root DoD passes.
  - Depends on: SCRUM-87.1
- [x] SCRUM-87.3 Contract mock, HTTP plan service on shared client, and one-line entrypoint
  - Files: `src/services/http-client.ts`, `src/services/__tests__/http-client.test.ts`, `src/services/plan-mock.ts`, `src/services/plan-http.ts`, `src/services/plan.ts`, `src/services/__tests__/plan-mock.test.ts`, `src/services/__tests__/plan-http.test.ts`, `src/services/__tests__/plan.test.ts`
  - Done when: `http-client.ts` (from `SCRUM-56`) handles `304 Not Modified` as a typed success and exposes `planVersion` from `X-Plan-Version` alongside `etag` and `planHash`; `plan-mock.ts` implements `PlanService` per `SCRUM-83` on existing demo data (supporting `If-None-Match` → `not-modified` and `EXPO_PUBLIC_PLAN_SCENARIO=loading|first-offline|error`, ready to plug in `SCRUM-95`'s `MOCK_PLAN_CLASSES`); `plan-http.ts` uses `createHttpClient()` (never direct `fetch`) for `GET /plans/version`, `GET /plans/my` (`If-None-Match`, `304`, `401`, `403`, `409 groups-not-chosen`, `503`), and `GET /plans/lecturer` (`404 lecturer-not-linked`); `plan.ts` switches mock vs HTTP in one line via `EXPO_PUBLIC_API_URL` (AC4, never falling back to mock on invalid non-blank URL); unit tests and root DoD pass.
  - Depends on: SCRUM-87.1, `SCRUM-56` (`src/services/http-client.ts`), `SCRUM-83`
- [x] SCRUM-87.4 Single PlanRepository lifecycle and React provider
  - Files: `src/state/plan-repository-lifecycle.ts`, `src/state/plan-repository.tsx`, `src/state/__tests__/plan-repository-lifecycle.test.ts`, `src/app/_layout.tsx`
  - Done when: pure `createPlanRepositoryLifecycle` loads the cached plan immediately on mount/user change (local-first), refreshes on app start, pull-to-refresh, and offline→online reconnect (AC1), replaces the whole device copy atomically when `planVersion`/`planHash` changes, keeps the cached copy with `savedAt`/`lastSyncedAt` when offline or on server error (AC2), triggers `handleUnauthorized` on `401` while keeping the cached plan, and clears only the current user's cache via `clearCachedPlan`; `PlanRepositoryProvider` mounts inside `SessionProvider` + `PlanPersonalizationProvider` (above `RoomProposalsProvider`) in `src/app/_layout.tsx`, overlays `PlanPersonalizationProvider` (tabs, hidden and added classes) on every reload (AC3), and keeps mock-mode `applyChange`/`setTeamsUrl` working; lifecycle tests and root DoD pass.
  - Depends on: SCRUM-87.2, SCRUM-87.3
- [x] SCRUM-87.5 Wire every plan screen, pull-to-refresh, offline banner, export and account deletion
  - Files: `src/app/student/plan.tsx`, `src/app/lecturer/(tabs)/index.tsx`, `src/app/lecturer/change.tsx`, `src/components/export-sheet.tsx`, `src/hooks/use-field-plan.ts`, `src/state/room-proposals.tsx`, `src/components/settings-screen.tsx`, `src/hooks/use-plan-sync.ts`, `src/services/plan-sync.ts`, `src/services/plan-sync-mock.ts`, `src/services/plan-sync-types.ts`, `src/services/__tests__/plan-sync-mock.test.ts`, `src/state/schedule-store.tsx`
  - Done when: `student/plan.tsx` and `lecturer/(tabs)/index.tsx` read from `usePlanRepository()`, support pull-to-refresh via `RefreshControl` (AC1), show `OfflineBanner` with the last update time when offline (AC2), and preserve hidden/added classes and tabs on reload (AC3); `export-sheet.tsx`, `use-field-plan.ts`, `lecturer/change.tsx`, and `room-proposals.tsx` all read from `usePlanRepository()`; `settings-screen.tsx` calls `clearCachedPlan()` on permanent account deletion; superseded `plan-sync*` / `use-plan-sync` (and `schedule-store` once unreferenced) are removed cleanly; root DoD passes.
  - Depends on: SCRUM-87.4
- [x] SCRUM-87.6 Airplane-mode verification, architecture docs and PR readiness
  - Files: `docs/sections/schedule/architecture.md`, `docs/sections/schedule/schedule_todo.md`, `AGENTS.md`
  - Done when: root DoD (`npx expo lint`, `npx tsc --noEmit`, `npm test`) is green; manual checks verify mock boot without `EXPO_PUBLIC_API_URL` (AC4), pull-to-refresh saving to phone (AC1), airplane-mode/offline restart showing cached plan + `OfflineBanner` with last update time (AC2), hidden/added classes surviving reload (AC3), HTTP `200`/`304` + offline fallback against local backend/stub, and light/dark mode; `docs/sections/schedule/architecture.md` records the `expo-file-system` + `localStorage` storage choice and v1 cache shape for C5 reminders handoff; `AGENTS.md` updates "Exists vs planned"; handoff log and PR/Jira summary drafts are written.
  - Depends on: SCRUM-87.5


### SCRUM-97 Group choice on the groups of the imported plan
- [x] SCRUM-97.1 Plan-groups contract, groups read from the plan files and the mock
  - Files: `src/services/plan-groups*.ts`, `src/data/plan-groups-import.ts`, `src/data/mock-plan-groups.ts`, tests
  - Done when: tests cover the group classification, the parents of combined groups and a mock equal to what the plan files in `src/fixtures/plans` give.
  - Depends on: none
- [x] SCRUM-97.2 Sign-up and group choice on the cohorts of the plan
  - Files: `src/app/sign-up.tsx`, `src/app/group-choice.tsx`, `src/data/plan-groups.ts`, `src/hooks/use-plan-groups.ts`, `src/data/groups.ts`
  - Done when: a student picks a cohort at sign-up and its groups in step 2 (exercise group follows the lab group), and the choice is saved with `GroupChoice.plan`.
  - Depends on: SCRUM-97.1
- [x] SCRUM-97.3 Plan groups on the Grupa tab and in stored sessions
  - Files: `src/app/student/group.tsx`, `src/data/group-changes.ts`, `src/services/group-changes-mock.ts`, `src/services/auth-mock.ts`, `src/services/session-storage-parse.ts`
  - Done when: the Grupa tab lists plan groups with a note instead of the change form, and a stored session keeps `plan` after a restart.
  - Depends on: SCRUM-97.2
- [x] SCRUM-97.4 PR #32 review fixes
  - Files: `src/data/groups.ts`, `src/services/auth-http.ts`, `src/data/group-changes.ts`, `src/data/plan-groups.ts`, `src/app/group-choice.tsx`, `src/app/sign-up.tsx`, `src/app/student/group.tsx`, `src/components/ui/button.tsx`, `src/components/ui/select-field.tsx`, `src/data/role-assignments.ts`, `src/hooks/use-plan-groups.ts`
  - Done when: `auth-http` keeps `plan` and blank codes, badges and chips fit a 375 px screen, sign-up shows cohort loading and error states, `GL*` codes are dean groups as in `GET /groups` (`plan-groups-import.ts`, regenerated `mock-plan-groups.ts`), and tests pass after merging `main`.
  - Depends on: SCRUM-97.3

## Open questions
- [ ] Plan-groups model vs `GET /groups` / `PUT /users/me/groups` (SCRUM-91): (2026-12-08) `GL*` codes are dean groups in SCRUM-97 too, as in the backend parser and `validateGroupSelection`; the backend also reads the bare specialization labels `CY`/`DS`/`SIRR` as `DEAN`, SCRUM-97 skips them because only lectures use them. The backend gives `CY_C1`/`CY_C2` one parent from the plan column (`CY_GL1`, `CY_GL3`), so a `CY_GL2` or `CY_GL4` student cannot save either exercise group; SCRUM-97 leaves them open to the whole cohort and keeps every parent of `C2 (GL3+GL4)`. Also open: group UUIDs in `CohortGroup`, an endpoint for cohorts, and saving a cohort without groups (team: Mateusz Janecki with the backend, SCRUM-91 / SCRUM-97)
- [ ] PDF export of the week ("Jako PDF (ten tydzień)"): waits for the team's decision D10; the sheet offers only .ics until then
- [ ] A table for group change requests is missing from the ERD draft; proposed `prosba_zmiany_grupy` (team: SCRUM-47)
- [ ] Where personalization lives long term: device only (now) or synced to the account (team, with the backend)
- [ ] Remarks on plan-file classes (SCRUM-95): `PlanOccurrence` has no field for a remark, so markers the app cannot read ("co 2 tygodnie" without a start, "zamiennie") and notes such as "osoby zapisane" no longer show on the card since the week comes through the plan repository; add an optional `note` to the contract or drop them (team, SCRUM-83 / backend)

- [x] `PUT /users/me/groups` repeat-save status & guard interaction (`SCRUM-91` AC3 vs `permissions.ts`/`guard.ts`): (2026-12-08, decided) guard route by roles `['student', 'starosta']` and enforce one-time choice atomically inside the PostgreSQL transaction (`SELECT ... FROM app_user WHERE id = $1 FOR UPDATE` + checking `group_membership` via `can(..., 'choose-own-groups', ...)`), returning `409 { error: 'already-chosen' }` per `contract/openapi.yaml` without extra `ErrorResponse` fields (the app maps `already-chosen` to Polish UI copy pointing to a group change request).
- [x] `GET /groups` cohort lookup vs field+semester & `GET /cohorts` (`SCRUM-91` AC1 & `SCRUM-97`): (2026-12-08, decided) stay strictly on `contract/openapi.yaml` — `GET /groups?cohortId=&kind=&parentGroupId=` (flat `GroupInfo[]` with `parentGroupId`/`parentCode`, falling back to the signed-in student's cohort when `cohortId` is omitted and memberships exist, and `400 invalid-input` when neither `cohortId` nor memberships exist). Do not modify `contract/openapi.yaml` or add `GET /cohorts` in `SCRUM-91` (`SCRUM-97` handles cohort selection separately).
- [x] Group seat capacity (`student_group.capacity`): (2026-12-08, decided) do not add a new SQL migration in `SCRUM-91` (to avoid numbering collisions with open PRs `SCRUM-55` and `SCRUM-84`). Return `capacity: null, full: false` on `GroupInfo`, and defer `capacity` / `409 group-full` enforcement to `SCRUM-92`.
- [x] Cross-PR coordination with unmerged `SCRUM-84`, `SCRUM-55`, and `SCRUM-87`: (2026-12-08, decided) write `group_membership (user_id, student_group_id, cohort_id, group_kind)` and return `planHash: cohort.plan_hash ?? 'sha256:empty'` (`SCRUM-84`); keep `AppDeps.groups?: GroupsRepo` optional so `stubAccountDeps()` stays intact (`SCRUM-55`); require `parent_group_id === deanGroupId` only when `parent_group_id IS NOT NULL` (`SCRUM-90` `plan-parser.ts`); keep `SCRUM-91` under its own heading in `schedule_todo.md` (`SCRUM-87`).

- [x] Device storage module for `SCRUM-87` (`expo-file-system` `File`/`Paths.document` + `localStorage` on web vs `expo-sqlite`): recommend `expo-file-system` (already installed `~58.0.14`, used in `src/services/plan-export.ts`, no new native dependency) + `.web.ts` `localStorage` (team/user, `SCRUM-87`; blocks `SCRUM-87.2`) — Resolved 2026-12-07: confirmed `expo-file-system` (`File`, `Paths.document`) on native + `localStorage` in `.web.ts` with `schemaVersion: 1`.
- [x] Unmerged PR dependencies (`SCRUM-56` `feat/SCRUM-56-http-client-and-auth-integration` and `SCRUM-83` `origin/feat/SCRUM-83-plan-api-contract`) and `http-client.ts` gap (`304 Not Modified` currently falls through to `invalid-response` and `X-Plan-Version` header is not parsed yet): decide whether to fold the `304` + `X-Plan-Version` update into `SCRUM-56` before merge or include it in `SCRUM-87.3`, and confirm branch base (`main` after `SCRUM-56` + `SCRUM-83` merge vs branching off `SCRUM-56`) (team/Kacper Korpacki, `SCRUM-87` / `SCRUM-56`; blocks `SCRUM-87.3`) — Resolved 2026-12-07: handle `304 Not Modified` and `X-Plan-Version` in `SCRUM-87.3` (or pick up from `SCRUM-56` if already added there).
- [x] Coordination with unmerged `SCRUM-95` (`origin/feat/SCRUM-95-week-day-plan-real-data`): `SCRUM-95` introduces `src/hooks/use-my-plan.ts` and edits `src/app/student/plan.tsx` and `src/components/export-sheet.tsx`; confirm that whichever merges second integrates `MOCK_PLAN_CLASSES` / `studentPlanTemplate` behind `plan-mock.ts` / `usePlanRepository()` instead of keeping two parallel plan hooks (team, `SCRUM-87` / `SCRUM-95`) — Resolved 2026-12-08: `SCRUM-95` merges second and serves the template through `createPlanMock({ resolveStudentDays })`; `use-my-plan.ts` is removed, `plan.tsx` and `export-sheet.tsx` keep the `SCRUM-87` versions (SCRUM-95.6).
- [x] OpenAPI `ClassType` (9 values) → UI `ClassKind` (5 values) mapping and `304` timestamp display: confirm mapping `SEMINAR`/`PE`/`LECTURE_LAB`/`LECTURE_EXERCISE` onto existing `ClassKind` tokens (vs expanding `src/constants/theme.ts`) and displaying `lastSyncedAt` (updated on `200` and `304`) in `OfflineBanner` while keeping server `savedAt` in the cache envelope (team, `SCRUM-87` / `SCRUM-83`) — Resolved 2026-12-07: map all 9 `ClassType` values onto existing `theme.ts` `ClassKind` tokens and display `lastSyncedAt` (updated on `200` and `304`) in `OfflineBanner` while keeping server `savedAt` in cache.
- [x] Server vs local personalization (`MyPlanResponse.personalization.addedSeriesIds` / `hiddenSeriesIds`): keep local `PlanPersonalizationProvider` authoritative for tabs/added/hidden classes (unioning server-provided `hiddenSeriesIds` non-destructively) until backend personalization write endpoints exist (team, `SCRUM-87`) — Resolved 2026-12-07: confirmed local `PlanPersonalizationProvider` remains the source of truth so local hidden/added classes survive reloads.


## Handoff log
### 2026-11-30 · SCRUM-62.1–SCRUM-62.4
- Done: the `group-changes` contract (`src/services/group-changes-types.ts`, entry `group-changes.ts`) with an in-memory mock and demo data for GL1 (`src/data/mock-group-changes.ts`); pure logic and Polish copy in `src/data/group-changes.ts`; the `useMyGroup` hook; the Grupa tab with "TWOJE GRUPY", the change request form, the pending request with "Anuluj prośbę", the history, and the starosta card with the number of waiting requests.
- Next conversation needs to know:
  - SCRUM-72 builds the starosta panel on `listRequests`, `approve`, `reject`, `moveStudent` and `listMembers`; a starosta cannot decide their own request or move themselves (`own-request`), and approving or moving into a full subgroup returns `group-full`.
  - The service owns each student's assignment once it approved or moved them; before that the session's groups apply. The Grupa tab copies changed groups into the session with `updateUser`, so the plan header and the settings profile follow.
  - Only lab and exercise subgroups can be changed (decision of 30.11); the language group is shown but fixed.
  - The notification about the starosta's decision is not sent yet; SCRUM-72 adds it to the inbox.
  - Field names follow the ERD draft; a `prosba_zmiany_grupy` table is proposed for SCRUM-47.
- Fragile / not covered: the mock keeps its state in memory, so a page reload starts from the demo data again; after signing in again on a demo account the plan header shows the old lab until the Grupa tab is opened; the inbox demo data (#12) names the GL1 starosta "Ola Mróz", while the Grupa tab shows the demo starosta account "Marek Zieliński"; the starosta panel itself is still a placeholder.

### 2026-11-30 · SCRUM-62 review
- Done: a failed cancel stays on the ready screen and shows `cancelError` on the pending card, because `load()` runs only after a successful cancel. A second tap is ignored with `cancellingRef`. `load()` clears `cancelError`. The comment in `group-changes-mock.test.ts` is gone; the test name states the new sign-in.
- Next conversation needs to know: the same rule as send — reload only on success, so a network failure does not replace the action error with the full-screen "Nie udało się wczytać grup".
- Fragile / not covered: `useMyGroup` itself has no component test; the cancel outcome (success vs thrown request) is covered by `cancelOutcome` in `group-changes.test.ts`.

### 2026-11-30 · SCRUM-63.1–SCRUM-63.6
- Done: the `field-plan` contract with a mock of other groups' classes (`src/services/field-plan*`, `src/data/mock-field-plan.ts`); filtering, options, labels and merging in `src/data/field-plan.ts`; saved tabs and added classes per user on the device (`src/data/plan-personalization.ts`, `PlanPersonalizationProvider`); `useFieldPlan`; the plan browser screen as in the prototype; saved tabs and added classes in the plan; overlapping classes side by side in the week grid (`src/data/week-lanes.ts`).
- Next conversation needs to know:
  - A saved tab is a search over the whole field (decision of 30.11), shown only in the day view; "Główny" and "Tylko laby" show the student's plan plus added classes.
  - The student's own classes come from `ScheduleProvider` with fixed groups GL1 / L3 / C2; other groups come from the service. When the backend returns the whole field, `buildFieldPlan` drops duplicates by id.
  - SCRUM-60 owns "+ Zakładka", the "Dostosuj swój plan" sheet and managing (removing, renaming) saved tabs; this ticket has no way to remove a tab, as in the prototype.
  - "Dodawaj nowe zajęcia z filtra" is stored with the tab but has no effect until the backend sends new classes of the field.
  - Deleting the account clears the user's tabs and added classes.
  - Data is stored per `user.id|email` (the auth mock reuses `u-5`, `u-6`… after a reload) and keeps copies of added classes, so the plan shows them without the network; fresh field-plan data replaces the copies once loaded.
  - `tabLabel` and `saveTab` take the type labels / tab name from the caller, because `theme.ts` imports `global.css`, which Jest cannot load.
- Fragile / not covered: the mock field plan has only 3 classes of other groups; the plan browser starts with "dr Anna Nowak" picked, as the prototype does; personalization is device-only (open question above); everything sits in one secure-store / localStorage value, so it should stay small (the installed expo-secure-store has no size limit, older ones warned above 2 KB); a write that happens before the saved data has loaded would replace the other users' data (not reachable today); the provider and screens have no render tests (the repo has no render test setup).

### 2026-12-01 · SCRUM-61.1–SCRUM-61.4
- Done: the demo semester calendar (`src/data/mock-semester.ts`: 1.10.2026–31.01.2027, week A from 9.11, days off 11.11 and 23.12–6.01) with date helpers (`src/data/semester.ts`); plan dates and `recurrence` (`weekly` / `weekA` / `weekB`) in `mock-schedule.ts`; `buildPlanIcs` (`src/data/ics-export.ts`): one event per class meeting of the semester in Europe/Warsaw, without days off and cancelled meetings; `sharePlanFile` (`src/services/plan-export*`: share sheet on the phone via `expo-sharing`, download on the web); the export sheet with only the .ics option and an error message; the vertical holiday column in the week grid.
- Next conversation needs to know:
  - The shown (live) week comes from the live plan with lecturers' changes; every other week repeats `SCHEDULE_DAYS`, whose built-in demo changes count as the series values. A move or extra class on a day off is dropped. Since SCRUM-61.5–61.7 the live week is the current calendar week (see the entry below).
  - Classes added in the plan browser are not exported yet: pass them to `buildPlanIcs` (they meet every week).
  - The lecturer settings variant opens the same sheet; a lecturer export needs the lecturer's plan data, which the mock does not have yet.
  - PDF waits for the team's decision D10; the day view still shows classes on 11.11 until the "Dzień wolny" state of the day plan.
- Fragile / not covered: the semester dates and days off are demo data (the data model has no calendar table); the share sheet on a phone was not tried in Expo Go in this session, only the web download (the file content is covered by tests).

### 2026-12-01 · SCRUM-61.5–SCRUM-61.7
- Done: the plan follows the calendar. `ScheduleProvider` starts with the live week moved to the current week (`datedWeek` in `src/data/plan-week.ts`, `currentWeekMonday` in `src/data/semester.ts`: the next week at the weekend, the first or last week outside the semester) and gives `weekMonday` and `today`; the student plan opens on today, `WeekNav` browses every semester week (other weeks from `seriesWeek`: the series without one-time change marks, Teams links from the live plan), "Bieżący" returns; the TERAZ card comes from the clock (`runningClass`, `useNow` every 30 s) and shows only during a class; the lecturer form offers the days of the live week (`dateOptions`, `ChangeFormValues.original`) and the lecturer header names its Monday (`lecturerHeader`). `WEEK_LABEL`, `CURRENT_CLASS_BANNER`, `DATE_OPTIONS`, `ORIGINAL_DATE` and `LECTURER_HEADER` are gone.
- Next conversation needs to know:
  - The live plan (`src/data/live-plan.ts`, a reducer in `ScheduleProvider`) moves to the new week when the app comes back to the foreground (`AppState` `active`, also a browser tab shown again); single-date changes stay with their week, whole-series changes and Teams links live in `series` and apply from the live week on, in browsed weeks and in the .ics file.
  - A tab left visible over midnight does not move until it is hidden and shown again.
  - Day ids (`mon-9` …) stay as keys in every week; only `date`, `dayNumber` and `fullDateLabel` move.
  - The lecturer's own cards (TERAZ, Później) are still the static Monday demo; only the header and form dates follow the week. Inbox notifications keep their November dates (demo history).
  - Classes added in the plan browser show in every browsed week (`plan.tsx` merges them into the shown week); the .ics file does not have them yet.
- Fragile / not covered: the TERAZ card depends on the device clock, so a demo outside class hours or on a day off shows no card; the change form marks days off but still allows them; the day view still shows classes on a day off until the day plan's "Dzień wolny" state.

### 2026-12-01 · SCRUM-72.1–SCRUM-72.4
- Done: the starosta panel replaces the PoC placeholder (`src/app/starosta/index.tsx`): header "Panel starosty · GL1" with the back arrow to the Grupa tab, tiles to the room proposal and message screens, "PROŚBY O ZMIANĘ GRUPY · N" with approve / reject and the decision status kept for the visit, "PRZYDZIAŁ DO PODGRUP LAB" with seats per subgroup and "Przenieś" to free subgroups; `useStarostaPanel` and pure helpers in `src/data/starosta-panel.ts`.
- Next conversation needs to know:
  - Subgroup tiles show seats taken from the service (e.g. "L3 · 16"), not the number of listed people as in the prototype; the list shows only the demo members.
  - In the demo L3 is full, so Natalia's request (L2 → L3) needs a move out of L3 first; full targets are disabled in "Przenieś".
  - The starosta's own request shows a note instead of buttons and is left out of N, as on the Grupa tab; nobody can decide it in the app yet.
  - Decisions do not create notifications; the student sees the status and new groups on the Grupa tab.
  - Request times ("dziś, 9:40", "wczoraj") are relative to the moment the panel loaded.
- Fragile / not covered: only lab subgroups can be reassigned (as in the prototype); the mock keeps everything in memory, so a reload restores the demo data.

### 2026-12-02 · SCRUM-60.1–SCRUM-60.3
- Done: the day plan has no PoC alert any more. "Dostosuj plan" and "+ Zakładka" open `CustomizePlanSheet` (new tab and add classes go to the plan browser, the third option starts hide mode); "Ukryj u mnie" hides a class series, kept per user on the device as `hiddenClassIds` in the plan personalization (also left out of the week view), "Przywróć" brings them back; remote classes show "Zdalnie" and a "Teams" button with the lecturer's link; empty states and "Dzień wolny" come from `dayContent`; the newest unread change or cancellation shows as a banner; plan states come from `usePlanSync` (`plan-sync` mock and `useNetworkStatus`).
- Next conversation needs to know:
  - The plan states are demo data until offline storage (ROADMAP C3): `EXPO_PUBLIC_PLAN_SCENARIO=loading|first-offline|error npx expo start` shows the other states; losing the network shows the offline state with the stored plan.
  - Without a network `usePlanSync` does not call the service; it keeps the stored plan and refreshes again once the network returns. While "Spróbuj ponownie" runs, the error or no-network screen stays on with a busy button (`retrying`). A failure recorded while offline (`fromOffline`) reads as loading once the network is back (`shownSync`), so no refresh error flashes.
  - Removing an added class also drops it from the hidden classes; the sheet has no hide option while the plan is not on screen.
  - The change banner only hides for the visit ("Zamknij"); it does not mark the notification as read.
  - "Ukryj u mnie" is a button under the card; the shared `ClassCard` is unchanged.
- Fragile / not covered: the loading and first-start-offline states were checked in unit tests, not in the browser; real push notifications are out of scope.

### 2026-12-06 · SCRUM-95.1–SCRUM-95.5
- Done: an account whose groups were picked from the plan (SCRUM-97 `GroupChoice.plan`) sees its real plan from the PK plan files in the day view, the week view and the .ics file, on real dates. The classes of each cohort are a static mock (`MOCK_PLAN_CLASSES`) checked against the parser; `readWeekMarker` turns the plan's week markers into `recurrence` plus a `DateRule` (`only`, `except`, `from`, `until`, `everyOtherWeekFrom`); `studentPlanTemplate` keeps the student's classes as a Monday-to-Friday template; `useMyPlan` gives the plan screen and the export sheet either that plan or the demo plan. The week grid widens from 8:00–16:00 to the hours of the shown week.
- Next conversation needs to know:
  - Only `student/plan.tsx` and `export-sheet.tsx` read `useMyPlan`. `ScheduleProvider`, the lecturer screens, room proposals and the plan browser (`use-field-plan`) stay on the demo plan, so a lecturer's change never reaches a plan-file account and classes added in Przeglądaj (demo classes) show in its plan until SCRUM-96.
  - Two sample changes are applied in the app to the current week of a plan-file account (`sampleChanges`): the first lab / exercise / project in a room from today moves to s. 3.12, the first lecture is cancelled. They are demo data only; once the backend sends the effective plan they go away (the app does not reapply changes to server data).
  - Class ids are `<cohortId>#<day>-<position of the row on that day in the file>`; they stay the same whichever groups are picked, but change when the plan file changes.
  - Markers the app cannot read ("co 2 tygodnie" without a start, "zamiennie") meet every week with the marker as a note on the card; remarks such as "osoby zapisane" are notes too. Labels that are no group of the cohort (specialisation tags, "grupa 22 S") count as whole-year; electives ("grupa obieralna"), volunteers and PE ("gr. N", kind WF) are left out.
  - The plan states of SCRUM-60 (`usePlanSync`, demo data) show for plan-file accounts too: without a network the plan screen keeps showing the plan-file week under the offline banner. A real stored copy of the student's plan on the phone still waits for the plan repository (L-5).
- Fragile / not covered: the mock is about 117 KB in the app bundle; rooms come as written in the file (e.g. "s. N"); the semester calendar is still demo data, and its week A (from 9.11) matches the INF file's legend ("tydzień A od 28.09"), not checked against MAT; a signed-up account disappears after a page reload (mock in memory).

### 2026-12-08 · SCRUM-95.6
- Done: merged `main` (SCRUM-87 plan repository) through the SCRUM-97 branch and moved the plan-file week behind it: `studentDaysForToken` reads the mock token, finds the account in the mock directory and returns `studentPlanTemplate` for its plan groups (or `null`); the default plan mock passes it as `resolveStudentDays`, so the day, the week, TERAZ and the .ics file read the plan-file week from `usePlanRepository()`. `useMyPlan` is removed and the two sample changes moved into the mock (`sampleChangesForToken` passed as `adjustStudentOccurrences`, applied before the plan hash so the stored copy refreshes when they move to another day); classes carry their own group (`cardGroup`: the cohort group code, "cały rocznik" for whole-year lectures, else the label from the plan). The SCRUM-87 `plan-mock.ts` now calls `meetsOn(calendar, item, date)` with the whole class, so date rules hold per date.
- Next conversation needs to know:
  - Changes touch two SCRUM-87 / auth files: `plan-mock.ts` (the `meetsOn` call, the optional `adjustStudentOccurrences` hook and the default resolver) and `auth-mock.ts` (`parseSeededToken` exported); `plan-mapper.ts` is unchanged.
  - Remarks are dropped on the way through `PlanOccurrence` (open question above), and the mapper writes rooms that do not start with a digit without "s." (e.g. "W1").
  - Lecturer demo changes use demo class ids, so they never reach a plan-file account; changes come from the repository once the backend sends them.
  - In mock mode a signed-up account is in memory only: after a page reload the session expires and its plan-file week is gone with it.
- Fragile / not covered: checked in the browser at 375 px for INF sem. 1 (GL3, C2, J1) on Tuesday 8.12, the week 7–11.12 (week A) and the week 14–18.12 (week B, without the week-A classes); the sample changes on Tuesday 8.12 (Logika WYK cancelled, Logika ĆW in s. 3.12); the .ics path is covered by a test (every week of the semester from the mapped occurrences gives exactly the mock's meetings on teaching days); the MAT account was not re-checked after the move. The SCRUM-87 mock also lists meetings on days off (11.11, the winter break); the day view, the week grid and the .ics leave those days out.

### 2026-12-08 · SCRUM-95 PR #36 review fixes
- Done: lectures written for "gr. N" in the plan files stay in the plan (INF sem. 3 Architektura systemów komputerowych, INF sem. 5 Podstawy transmisji danych), PE is left out by its kind only; the plan mock returns the cohort and group codes of a plan-file account in `GET /plans/my`, `GET /plans/version` and the plan hash (`resolveStudentProfile`, `studentProfileForToken`: `CohortInfo` read from the plan label, no faculty in the files); sample changes check the account without building the template, use the mock's calendar and never move a class already in s. 3.12; the week grid ignores days off and invalid times for its hours, has a 32 px hour column and less side padding in overlapping tiles; dates without a year fall in the summer semester's own year and the second half of a one-week calendar has a date; the .ics leaves out an empty "Prowadzący" line.
- Then the three layout notes too (`src/data/week-tile.ts`): overlapping tiles keep 2 dp from the column edges and between lanes; a change sign takes one line where it fits and two otherwise ("ODWO-/ŁANE", "PRZE-/NIESIONE", "DODAT-/KOWE", "ZMIANA/SALI"), by the column width measured on layout; rows a tile cannot hold go in a fixed order (kind label, second title line, sign, room), so a 45-minute tile shows a one-line title and the room. In an overlap lane or a 45-minute tile the sign is left out; the border or the struck-through title still marks the change.
- Next conversation needs to know: sign widths in `week-tile.ts` are measured for 9 px Inter ExtraBold; a font change needs them measured again.
- Fragile / not covered: checked in the browser at 375 px (INF GL3, C2, J1): the week 7–11.12 with the 22:00 hour and the overlapping LEK / ĆW tiles, and the holiday week 28.12–1.01 at 8:00–16:00; and (Matematyka Stosowana ROK I, grupa 11 S, 13 S) the 45-minute tiles and both sample signs. Native font scaling is not checked on a device.

### 2026-12-08 · SCRUM-91 planning
- Done: switched to updated `main` (`bad9721`), created branch `feat/SCRUM-91-group-list-and-save-my-groups`, inspected `origin/main` (`SCRUM-83`, `SCRUM-90`, `SCRUM-50`, `SCRUM-53`, `SCRUM-56`) and unmerged PR branches (`SCRUM-84`, `SCRUM-97`, `SCRUM-55`, `SCRUM-87`, `SCRUM-93`, `SCRUM-95`), and added the 4-step `SCRUM-91` backend plan and open questions to `docs/sections/schedule/schedule_todo.md`.
- Next conversation needs to know:
  - `SCRUM-83` (`contract/openapi.yaml`) and `SCRUM-90` (`POST /imports/xlsx`) are already merged on `main`; `SCRUM-84` (`GET /plans/my`, `GET /plans/version`) and `SCRUM-97` (frontend group choice on real groups) are still open PRs.
  - `SCRUM-84`'s `plan-repo.ts` reads `group_membership (user_id, student_group_id, cohort_id, group_kind)` directly, and uses `cohort.plan_hash ?? 'sha256:empty'`; `PUT /users/me/groups` writing these rows and returning `{ choice, planVersion, planHash }` will plug into `SCRUM-84` with zero contract changes.
  - `SCRUM-90`'s `plan-parser.ts` sets `parent_group_id` on `LAB`/`EXERCISE` subgroups under a single `GL*` dean group, and leaves `parent_group_id = NULL` on cohort-wide `LANGUAGE` groups and combined subgroups (`C2 (GL3+GL4)`), so subgroup validation must require `parent_group_id === deanGroupId` ONLY when `parent_group_id IS NOT NULL`.
  - Confirm the Open questions (especially `409 already-chosen` vs `guard.ts` `403`, and `cohortId` vs field/semester or `GET /cohorts`) before starting `SCRUM-91.1`.
- Fragile / not covered: no production code or tests were written yet; `GET /plans/my` is not on `main` yet so AC2 will be verified against `group_membership` + `class_series` SQL matching `SCRUM-84` until `SCRUM-84` merges.

### 2026-12-08 · SCRUM-91.1
- Done: resolved the four `SCRUM-91` Open questions per team decisions; implemented pure group rules in `backend/src/groups/group-rules.ts` (`formatGroupDisplayName`, `computeGroupOccupancy`, `toGroupInfo`, `isUuid`, `isGroupKind`, `validateGroupSelection`), PostgreSQL repository in `backend/src/groups/groups-repo.ts` (`createGroupsRepo` with `listGroups` and transactional `saveMyGroups` using `SELECT ... FOR UPDATE` on `app_user` + `can(..., 'choose-own-groups', ...)`), unit tests in `backend/test/group-rules.test.ts`, and PostgreSQL integration tests in `backend/test/groups-repo.test.ts` (721/721 backend tests passing).
- Next conversation needs to know:
  - `SCRUM-91.2` wires `GET /groups` (`['student', 'starosta', 'lecturer', 'admin']`) and `PUT /users/me/groups` (`['student', 'starosta']`) in `backend/src/groups/routes.ts`, adds optional `groups?: GroupsRepo` to `AppDeps` in `backend/src/app.ts`, and wires `createGroupsRepo(pool)` in `backend/src/server.ts`.
  - `groupsRepo.saveMyGroups({ userId, role, cohortId, deanGroupId, labGroupId, exerciseGroupId, languageGroupId })` returns discriminated union `{ ok: true, choice, planVersion, planHash }` or `{ ok: false, error: 'invalid-input' | 'not-found' | 'forbidden' | 'already-chosen' }`, and `listGroups({ callerUserId, cohortId, kind, parentGroupId })` returns `{ ok: true, cohortId, groups }` or `{ ok: false, error: 'invalid-input' | 'not-found' }`.
  - `formatGroupDisplayName` avoids doubling `"Grupa językowa ..."` / `"Grupa obieralna ..."` when imported group codes from `plan-parser.ts` already begin with that prefix.
- Fragile / not covered: HTTP Fastify routes and schema validation (`additionalProperties: false`) are not wired yet (`SCRUM-91.2`); `capacity` is returned as `null` with `full: false` until `SCRUM-92` adds a capacity column.

### 2026-12-08 · SCRUM-91.2
- Done: wired `GET /groups` (`['student', 'starosta', 'lecturer', 'admin']`) and `PUT /users/me/groups` (`['student', 'starosta']`) in `backend/src/groups/routes.ts` with Fastify JSON Schemas (`additionalProperties: false`, UUID pattern and `GroupKind` enum matching `contract/openapi.yaml`), added optional `groups?: GroupsRepo` to `AppDeps` in `backend/src/app.ts`, wired `createGroupsRepo(pool)` in `backend/src/server.ts`, and added route/validation/error-mapping tests in `backend/test/groups-routes.test.ts`.
- Next conversation needs to know:
  - `SCRUM-91.3` should add the end-to-end PostgreSQL integration test in `backend/test/groups-import-flow.test.ts` exercising `POST /imports/xlsx` -> `GET /groups?cohortId=...` -> `PUT /users/me/groups` (including `group_membership` + `class_series` compatibility check, `409 already-chosen` on repeat save, and `400 invalid-input` on cross-cohort/wrong-kind/wrong-parent saves).
  - Consistent with `accounts/routes.ts` and `app.ts` (Fastify default `removeAdditional: true`), `additionalProperties: false` on `GET /groups` querystring and `PUT /users/me/groups` body strips undeclared fields before reaching the handler rather than failing with 400 (tested in `groups-routes.test.ts`, matching `sign-in.test.ts` / `resend-code.test.ts`).
- Fragile / not covered: `groups-routes.test.ts` uses an in-memory `GroupsRepo` stub and `MemorySessionStore` so HTTP/AJV/guard behavior is verified fast without DB; full `POST /imports/xlsx` -> `GET /groups` -> `PUT /users/me/groups` against PostgreSQL is covered next in `SCRUM-91.3`.

### 2026-12-08 · SCRUM-91.3
- Done: added PostgreSQL end-to-end integration tests in `backend/test/groups-import-flow.test.ts` exercising `POST /imports/xlsx` (`inf-zima-2026-2027.xlsx` for Informatyka I sem 3 and Informatyka II sem 2 `CY`, plus `mat-zima-2026-2027.xls` for Matematyka) -> `GET /groups` (filtering by `kind` and `parentGroupId`, omitted `cohortId` fallback before vs after saving, live `size` increment) -> `PUT /users/me/groups` (`DEAN` + `EXERCISE` + `LANGUAGE` on sem 3 and `DEAN` + `LAB` + `EXERCISE` with parent link on `CY`, `SCRUM-84`-compatible `group_membership` + `class_series`/`class_occurrence` filtering including `student_group_id IS NULL`), re-import preserving memberships and blocking repeat saves with `409 already-chosen`, `400 invalid-input` for cross-cohort/wrong-kind/wrong-parent selections, `404 not-found` for missing cohort/group UUIDs, `403 forbidden` for `lecturer`/`admin`, and concurrent `PUT /users/me/groups` race (`200` + `409`).
- Next conversation needs to know:
  - `SCRUM-91.4` is the final documentation and PR-handoff step (`docs/sections/schedule/architecture.md`, `docs/sections/schedule/schedule_todo.md`, `AGENTS.md`, `backend/README.md`).
  - `inf-zima-2026-2027.xlsx` sem 3 has `DEAN`, `EXERCISE`, `LANGUAGE`, `ELECTIVE`, `OTHER` and whole-cohort (`student_group_id IS NULL`) series, while `CY` (II degree sem 2) has `DEAN`, `LAB`, and parent-linked `EXERCISE` (`CY_C1 -> CY_GL1`, `CY_C2 -> CY_GL3`); testing both cohorts together covers every group kind and parent-link rule on real PK fixtures.
- Fragile / not covered: `capacity` remains `null` and `full` remains `false` until `SCRUM-92` adds seat-limit enforcement; `GET /plans/my` itself is not on `main` yet (`SCRUM-84`), so plan-row selection is verified directly against `class_series`/`class_occurrence` + `group_membership` SQL.

### 2026-12-08 · SCRUM-91.4
- Done: documented `GET /groups` and `PUT /users/me/groups` plus handoffs to `SCRUM-84`, `SCRUM-92`, and `SCRUM-97` in `docs/sections/schedule/architecture.md`, updated `AGENTS.md`, `backend/README.md`, and `docs/sections/schedule/schedule_todo.md`, added realistic edge-case coverage in `backend/test/group-rules.test.ts`, `backend/test/groups-repo.test.ts`, and `backend/test/groups-routes.test.ts`, verified full backend Definition of Done, and drafted the PR handoff.
- Next conversation needs to know:
  - `SCRUM-91` is complete and ready for PR to `main`; `SCRUM-84` (`GET /plans/my`, `GET /plans/version`) and `SCRUM-97` (frontend group choice on real groups) can integrate directly with `group_membership` and `GET /groups` / `PUT /users/me/groups` without contract changes.
  - `SCRUM-92` owns adding `student_group.capacity`, `409 group-full` enforcement, and group change request endpoints (`POST/GET /group-change-requests`).
- Fragile / not covered: `capacity` stays `null` and `full` stays `false` until `SCRUM-92`; `GET /cohorts` (or cohort discovery for initial group choice) is deferred to `SCRUM-97`.

### 2026-12-07 · SCRUM-87 todo preparation
- Done: audited `main` (`0d4f137`) and unmerged PR branches `feat/SCRUM-56-http-client-and-auth-integration` (`cd81660`), `origin/feat/SCRUM-83-plan-api-contract` (`e34def1`), `origin/feat/SCRUM-95-week-day-plan-real-data` (`096b3d6`), and `origin/feat/SCRUM-97-group-choice-on-real-groups` (`569f0b9`); added steps `SCRUM-87.1`–`SCRUM-87.6`, open questions, and current-state header to `docs/sections/schedule/schedule_todo.md` with no production code or git changes.
- Next conversation needs to know:
  - Confirm the `SCRUM-87` open questions (storage choice `expo-file-system` + `.web.ts` `localStorage`, branch base vs `SCRUM-56`/`SCRUM-83`, `http-client.ts` `304` + `X-Plan-Version` handling, `SCRUM-95` `useMyPlan` convergence, `ClassType` → `ClassKind` mapping), create branch `feat/SCRUM-87-plan-repository-offline-copy`, and start `SCRUM-87.1`.
  - Keep `SCRUM-39`'s `src/services/plan-storage.ts` untouched (admin XLSX import storage); `SCRUM-87` uses a separate `plan-cache*` module for the user's offline plan copy.
- Fragile / not covered: `feat/SCRUM-56-http-client-and-auth-integration`'s `src/services/http-client.ts` currently returns `invalid-response` on HTTP `304` and does not parse `X-Plan-Version`, both needed by `SCRUM-83`'s `GET /plans/my` and `GET /plans/version`; `origin/feat/SCRUM-95-week-day-plan-real-data` also edits `src/app/student/plan.tsx` and `src/components/export-sheet.tsx` via `useMyPlan`, so merge coordination is required.

### 2026-12-07 · SCRUM-87.1
- Done: created `src/services/plan-types.ts` mirroring `origin/feat/SCRUM-83-plan-api-contract:contract/openapi.yaml` (`GET /plans/version`, `GET /plans/my`, `GET /plans/lecturer`, `PlanOccurrence`, `SemesterCalendar`, `PlanError`, `PlanService`), created `src/data/plan-mapper.ts` (all 9 `ClassType` values mapped to existing `ClassKind` tokens, `DeliveryMode`/`OccurrenceStatus`/`PlanChangeKind`/`Recurrence`/`teamsLink`/`SemesterCalendar`/`groupsLabel` mapped into `PlanScheduleDay[]` retaining `seriesId`, `applyPersonalizationOverlay` keeping local `PlanPersonalizationProvider` authoritative without mutating the official plan, and `derivePlanRepositoryState` preferring `lastSyncedAt` over `savedAt` and detecting version/hash mismatches), added 16 unit tests in `src/data/__tests__/plan-mapper.test.ts`, and closed the four confirmed `SCRUM-87` open questions in `docs/sections/schedule/schedule_todo.md`.
- Next conversation needs to know:
  - `SCRUM-87.2` should verify Expo SDK 58 `expo-file-system` docs (`File`, `Directory`, `Paths.document`) before implementing `plan-cache*` (`schemaVersion: 1`, storing both server `savedAt` and `lastSyncedAt` per `personalizationKey(user)`) without touching `SCRUM-39`'s `src/services/plan-storage.ts`.
  - `PlanScheduleClassItem` extends `ScheduleClassItem` with optional `seriesId?: string` so `PlanScheduleDay[]` is mutually assignable with `ScheduleDay[]`; use `hiddenIdsForDay(day, effectiveHiddenIds)` when calling `dayContent` so hiding by `seriesId` also triggers "Wszystkie zajęcia tego dnia ukryte".
  - `mapClassType` maps `SEMINAR`, `PE` -> `'exercise'`, and `LECTURE_LAB`, `LECTURE_EXERCISE` -> `'lecture'` (matching `SCRUM-95` `w/c` / `w+l` convention).
- Fragile / not covered: `src/services/plan-types.ts` and `src/data/plan-mapper.ts` are not wired into `plan-cache*`, `plan-http.ts`, or screens yet (`SCRUM-87.2`–`SCRUM-87.5`); `SCRUM-95` (`useMyPlan`) merge coordination remains open.

### 2026-12-07 · SCRUM-87.2
- Done: verified Expo SDK 58 (`~58.0.14`) `expo-file-system` API (`Directory`, `File`, `Paths.document`, `File.move(..., { overwrite: true })`); created `src/services/plan-cache-parse.ts` (`PLAN_CACHE_SCHEMA_VERSION = 1` envelope with `schemaVersion`, `userKey`, `role`, `planVersion`, `planHash`, `savedAt`, `lastSyncedAt`, `plan`, strict validator rejecting malformed/old-schema/cross-user payloads and malformed occurrences, plus filesystem-safe `planCacheFileName` and `planCacheWebKey`), `src/services/plan-cache.ts` (atomic write via `.tmp` file + `move(..., { overwrite: true })` under `Paths.document/plan-cache`), `src/services/plan-cache.web.ts` (SSR-safe `localStorage` mirror), and `src/services/__tests__/plan-cache.test.ts` (round-trip for student/starosta/lecturer, atomic replacement and failed write/move preservation, per-user isolation, malformed/old-schema rejection, and non-throwing error handling); left `SCRUM-39`'s `src/services/plan-storage.ts` untouched.
- Next conversation needs to know:
  - `loadCachedPlan(userOrKey)` and `clearCachedPlan(userOrKey)` accept either `{ id, email }` or `personalizationKey(user)`; `saveCachedPlan(input)` validates the envelope before writing and defaults `schemaVersion` to `1`.
  - When `SCRUM-87.3` updates `http-client.ts` for `304 Not Modified` and `X-Plan-Version`, `SCRUM-87.4` should preserve `savedAt` and `plan` on `304` while updating `lastSyncedAt` via `saveCachedPlan`.
  - `SCRUM-87.3` depends on unmerged `feat/SCRUM-56-http-client-and-auth-integration` (`src/services/http-client.ts`) and `origin/feat/SCRUM-83-plan-api-contract` (`contract/openapi.yaml`).
- Fragile / not covered: native `expo-file-system` behavior is unit-tested against an in-memory `File`/`Directory`/`Paths.document` mock (real device/Expo Go offline persistence check waits for `SCRUM-87.5`/`SCRUM-87.6` once screens read from `PlanRepository`); `SCRUM-95` (`useMyPlan`) merge coordination remains open.

### 2026-12-07 · SCRUM-87.3
- Done: brought `src/services/http-client.ts` and `src/services/__tests__/http-client.test.ts` from `feat/SCRUM-56-http-client-and-auth-integration` onto the branch and extended `createHttpClient` to handle `304 Not Modified` as a typed success (`data: undefined`) and parse `X-Plan-Version` (`parsePlanVersion`, preserving `0`) alongside `ETag` and `X-Plan-Hash`; implemented `src/services/plan-mock.ts` (`createPlanMock`, `buildMockOccurrencesFromSchedule`, full-semester/single-week `SCHEDULE_DAYS` + `WINTER_SEMESTER_2026` + `LECTURER_CLASSES` demo data, `If-None-Match` → `not-modified`, `EXPO_PUBLIC_PLAN_SCENARIO=ready|loading|first-offline|error`, `AbortSignal` support, and `scheduleDays` / `resolveStudentDays` hooks ready for `SCRUM-95`'s `MOCK_PLAN_CLASSES` / `studentPlanTemplate`); implemented `src/services/plan-http.ts` (`createPlanHttp` on `createHttpClient()` for `GET /plans/version`, `GET /plans/my`, and `GET /plans/lecturer` with runtime payload validation and mapping of `304`, `401`, `403`, `404 lecturer-not-linked`, `409 groups-not-chosen`, `503 unavailable`, and network/timeout errors); added one-line entrypoint `src/services/plan.ts` (`isMockPlan` + `planService`, never falling back to mock on invalid non-blank `EXPO_PUBLIC_API_URL`); added unit tests in `http-client.test.ts`, `plan-mock.test.ts`, `plan-http.test.ts`, and `plan.test.ts`.
- Next conversation needs to know:
  - `SCRUM-87.4` should wire `planService` (`src/services/plan.ts`), `plan-cache` (`src/services/plan-cache.ts`), `plan-mapper` (`src/data/plan-mapper.ts`), `SessionProvider`, and `PlanPersonalizationProvider` into `createPlanRepositoryLifecycle` and `PlanRepositoryProvider`.
  - `planService.getMyPlan` returns `{ ok: true, status: 'not-modified', etag?, planVersion?, planHash? }` on `304`; `SCRUM-87.4` should preserve the cached `plan` and server `savedAt` while updating `lastSyncedAt` in `saveCachedPlan`.
  - When `SCRUM-56` merges to `main`, `src/services/http-client.ts` and `http-client.test.ts` in this branch are strict supersets (adding `304` and `X-Plan-Version`).
- Fragile / not covered: `plan-http.ts` is tested against stub `HttpClient` and mock `fetch` responses (`SCRUM-87.6` covers live backend/stub integration); `src/services/plan-storage.ts` (`SCRUM-39`) was left untouched; `SCRUM-95` (`useMyPlan`) merge coordination remains open.

### 2026-12-07 · SCRUM-87.4
- Done: created pure `createPlanRepositoryLifecycle` and `applyMockPlanOverrides` (`src/state/plan-repository-lifecycle.ts`) handling local-first `loadCachedPlan` on mount/account switch, conditional `If-None-Match` and full `200`/`304` refresh on app start, pull-to-refresh, group change, and `offline -> online` reconnect, aborting in-flight requests on offline transition/switch, preserving server `savedAt` and `plan` on `304` while updating `lastSyncedAt`, triggering `handleUnauthorized` on `401` without deleting the cached plan, tracking `409 groups-not-chosen` / `404 lecturer-not-linked` and `remoteVersionRef` stale mismatches, and isolating `clearCurrentUserCache`; implemented `PlanRepositoryProvider` and `usePlanRepository` (`src/state/plan-repository.tsx`) overlaying `PlanPersonalizationProvider` (`addedClasses`, `hiddenClassIds` by `id`/`seriesId`, `tabs`), exposing `daysForWeek`/`overlayDays`/`occurrences`/`calendar`/`weekMonday`/`bannerTimestamp`/`isRefreshing`/`retry`/`clearCurrentUserCache`, and keeping mock-mode `applyChange`/`setTeamsUrl` live across role views; mounted `<PlanRepositoryProvider>` inside `<SessionProvider>` + `<PlanPersonalizationProvider>` above `<RoomProposalsProvider>` in `src/app/_layout.tsx`; added 15 lifecycle and mock-override unit tests in `src/state/__tests__/plan-repository-lifecycle.test.ts`.
- Next conversation needs to know:
  - `SCRUM-87.5` should migrate `src/app/student/plan.tsx`, `src/app/lecturer/(tabs)/index.tsx`, `src/app/lecturer/change.tsx`, `src/components/export-sheet.tsx`, `src/hooks/use-field-plan.ts`, and `src/state/room-proposals.tsx` from `useSchedule()`/`usePlanSync()` to `usePlanRepository()`, wire `clearCurrentUserCache()` in `src/components/settings-screen.tsx` on permanent account deletion, and remove `ScheduleProvider` (`src/state/schedule-store.tsx`) and `plan-sync*` / `use-plan-sync.ts` once unreferenced.
  - `usePlanRepository().daysForWeek(shownMonday, fieldClasses)` returns `{ days, unfilteredDays, officialDays }` directly from cached `occurrences` (with mock overrides and personalization overlay); pass `hiddenIdsForDay(fullDay, effectiveHiddenIds)` to `dayContent` so hiding by `seriesId` matches `dayContent` empty states.
  - `usePlanRepository().bannerTimestamp` resolves `lastSyncedAt` (updated on `200` and `304`) before server `savedAt`, matching the confirmed `OfflineBanner` decision.
- Fragile / not covered: `PlanRepositoryProvider` and `_layout.tsx` have no component render tests (Jest suite covers pure lifecycle, mapper, cache, and mock overrides; real UI wiring and offline airplane-mode check happen in `SCRUM-87.5`–`SCRUM-87.6`); `ScheduleProvider` stays mounted in `_layout.tsx` until `SCRUM-87.5` migrates its consumers; `SCRUM-95` (`useMyPlan`) merge coordination remains open.

### 2026-12-07 · SCRUM-87.5
- Done: migrated `src/app/student/plan.tsx`, `src/app/lecturer/(tabs)/index.tsx`, `src/app/lecturer/change.tsx`, `src/components/export-sheet.tsx`, `src/hooks/use-field-plan.ts`, and `src/state/room-proposals.tsx` from `useSchedule()`/`usePlanSync()` to `usePlanRepository()`; wired `RefreshControl` pull-to-refresh (`reason: 'manual', force: true`) and `OfflineBanner` (displaying `bannerTimestamp` / `lastSyncedAt` and `version-mismatch` stale copy) plus `409 groups-not-chosen` / `404 lecturer-not-linked` / `unavailable` screen states on student and lecturer plan screens; switched student hiding to `seriesId ?? id` with `hiddenIdsForDay(...)`; switched `useFieldPlan` to `officialDays` and `ExportSheet` to `semesterMondays(calendar)` via `daysForWeek(monday).days`; wired `clearCurrentUserCache()` into `src/components/settings-screen.tsx` on permanent account deletion; removed `ScheduleProvider` from `src/app/_layout.tsx`, updated comment in `src/state/plan-personalization.tsx`, and deleted superseded `use-plan-sync.ts`, `plan-sync.ts`, `plan-sync-mock.ts`, `plan-sync-types.ts`, `plan-sync-mock.test.ts`, and `schedule-store.tsx`; added 6 realistic edge-case unit tests in `src/state/__tests__/plan-repository-lifecycle.test.ts`.
- Next conversation needs to know:
  - `SCRUM-87.6` is the final step: run manual verification (mock boot without `EXPO_PUBLIC_API_URL`, pull-to-refresh persistence, airplane-mode/offline restart with `OfflineBanner`, personalization reload survival, HTTP `200`/`304` + offline fallback against local backend/stub, light & dark mode), update `docs/sections/schedule/architecture.md` (documenting `expo-file-system` + `localStorage` storage choice and v1 cache envelope for C5 reminders handoff) and `AGENTS.md` ("Exists vs planned"), and prepare the PR + Jira summary.
  - `student/plan.tsx` guards empty `planDays` (before initial cache/fetch) so `selectedDay` is optional and `dayStrip` does not render before data exists; `lecturer/change.tsx` uses `dayId` `'thu'` (matching `mapOccurrencesToWeekDays`) with a fallback week option list when `days` is empty.
  - Note: running `npx expo lint` in a restricted sandbox may require `EXPO_NO_TELEMETRY=1` if Expo CLI cannot write to `~/.expo/state.json`.
- Fragile / not covered: screen JSX components (`student/plan.tsx`, `lecturer/(tabs)/index.tsx`, `lecturer/change.tsx`, `export-sheet.tsx`, `settings-screen.tsx`) have no React Native component render tests; manual airplane-mode, pull-to-refresh, and light/dark UI checks are scheduled for `SCRUM-87.6`; `SCRUM-95` (`useMyPlan`) merge coordination remains open.

### 2026-12-07 · SCRUM-87.6
- Done: updated `docs/sections/schedule/architecture.md` (replaced removed `ScheduleProvider`/`usePlanSync` references with `PlanRepositoryProvider`/`planService` and documented the `expo-file-system` + `localStorage` device storage decision, atomic `.tmp` + `move` writes, `PLAN_CACHE_SCHEMA_VERSION = 1` envelope shape, and C5 reminders handoff contract), updated `AGENTS.md` ("Exists vs planned" reflecting `SCRUM-87` and unmerged `SCRUM-83` OpenAPI status), ran full root Definition of Done (`npx expo lint`, `npx tsc --noEmit`, `npm test` — 55 suites / 675 tests passed), and prepared manual airplane-mode/HTTP verification instructions plus commit/PR/Jira drafts.
- Next conversation needs to know:
  - `SCRUM-87` is code-complete on `feat/SCRUM-87-plan-repository-offline-copy`; before merging the PR, run the manual phone/browser checks listed in the PR body (mock boot, pull-to-refresh persistence, airplane-mode restart + `OfflineBanner` timestamp, hidden/added class survival across reload, HTTP `200`/`304` + offline fallback against local backend/stub, and light/dark mode).
  - Merge order coordination: `SCRUM-87` carries a strict superset of `feat/SCRUM-56-http-client-and-auth-integration`'s `src/services/http-client.ts` (adding `304 Not Modified` and `X-Plan-Version`) and matches `origin/feat/SCRUM-83-plan-api-contract`'s `contract/openapi.yaml`; `origin/feat/SCRUM-95-week-day-plan-real-data` (`useMyPlan`) still needs integration behind `plan-mock.ts` / `usePlanRepository()`.
- Fragile / not covered: interactive browser and phone airplane-mode checks could not be executed in this session (`chrome_devtools` MCP failed to connect because `DevToolsActivePort` was absent, and no physical device/Expo Go was attached), so end-to-end UI rendering, pull-to-refresh gesture, and light/dark visual checks remain for manual execution before merge.

### 2026-12-08 · SCRUM-87 PR #43 review fixes
- Done:
  - Fixed saved-tab day matching in `src/data/field-plan.ts` (`classesForDay` now compares weekday prefixes via `dayPrefix` so `OTHER_GROUP_CLASSES` like `tue-10` display under `'tue'` from `mapOccurrencesToWeekDays`).
  - Fixed non-network initial download error handling (`server-error`, `unavailable`, `forbidden`, `invalid-input`, `unauthorized`) via `isNonNetworkPlanError` / `initialPlanFetchErrorCopy` in `src/data/day-plan.ts`, `src/app/student/plan.tsx`, and `src/app/lecturer/(tabs)/index.tsx` so online 500/403/400 errors no longer show the `wifioff` screen.
  - Fixed mock-mode group header (`resolveGroupsLabel` in `src/state/plan-repository-lifecycle.ts` and `src/state/plan-repository.tsx`) to prefer `user.groups` in mock mode so `group-choice.tsx`, `Grupa` tab, and starosta panel updates reflect immediately, while keeping `envelope.plan.groups` authoritative in HTTP mode.
  - Fixed two loading-hang edge cases in `src/state/plan-repository-lifecycle.ts` (`304` when `!cachedStudent && skipIfNoneMatch` now calls `handleErrorResult('server-error', ...)`; `sameUser` token rotation now triggers a forced refresh instead of letting the old request drop silently).
  - Serialized native `saveCachedPlan`/`clearCachedPlan` per `userKey` with unique `.tmp` filenames in `src/services/plan-cache.ts` (and awaited pending writes in `loadCachedPlan`).
  - Added `deriveLecturerCalendar` in `src/data/plan-mapper.ts` (wired into `PlanRepositoryProvider` and `mapLecturerPlanResponse`) so lecturer plans outside `WINTER_SEMESTER_2026` derive a fallback date span from `occurrences` instead of clamping to Jan 2027, and documented the `LecturerPlanResponse.semester` contract follow-up in `docs/sections/schedule/architecture.md`.
  - Wired foreground return (`AppState` `'active'` from background/inactive) in `src/state/plan-repository.tsx` to trigger conditional `refresh({ reason: 'start' })`, matching `docs/sections/schedule/architecture.md`.
  - Extracted shared strict payload validators into `src/services/plan-parse.ts` used by both `src/services/plan-http.ts` and `src/services/plan-cache-parse.ts`, cleaned up post-merge whitespace in `src/services/http-client.ts` and `src/services/__tests__/http-client.test.ts`, and updated `docs/sections/schedule/schedule_todo.md` Current state.
- Next conversation needs to know:
  - Follow-up contract item: add optional/required `semester` to `LecturerPlanResponse` in `contract/openapi.yaml` so future-semester lecturer plans also receive exact `daysOff` and `weekAStart`.
- Fragile / not covered: screen JSX changes (`student/plan.tsx`, `lecturer/(tabs)/index.tsx`, `PlanRepositoryProvider` `AppState` hook) are backed by pure unit tests (`field-plan.test.ts`, `day-plan.test.ts`, `plan-mapper.test.ts`, `plan-cache.test.ts`, `plan-repository-lifecycle.test.ts`), not React Native render tests.

### 2026-12-08 · SCRUM-97 PR #32 review fixes
- Done: merged `main` (SCRUM-84, SCRUM-87, SCRUM-91); one parser and deep copy for a stored `GroupChoice` (`parseGroupChoice`, `copyGroupChoice` in `src/data/groups.ts`) used by `auth-http`, `auth-mock`, session storage, group changes and session refresh, so blank codes and `plan` survive a restart in HTTP mode; badges of at most four characters (`11 S`, `GL1`, initials), two columns for codes of five or six characters, chips and buttons that grow instead of clipping, sheet options that keep the check icon; cohort loading, error and no-plan states at sign-up; `idle` status in `useCohortGroups`; no starosta role for a student with plan groups.
- Next conversation needs to know: `GL*` codes are dean groups (`DEAN_CODE` in `plan-groups-import.ts`, section "Grupa dziekańska"), so an INF choice has `deanGroup` = GL and `lab` = ''; the rest of the model differences is the open question above; `formatGroupsLabel` (`src/data/plan-mapper.ts`, SCRUM-87) leaves out `languageGroup` and returns an empty label for a cohort without a dean group in HTTP mode, which matters once the backend saves plan groups.
- Fragile / not covered: the 375 px layout was checked in the browser (II st. sem. 2 CY, Matematyka Stosowana I st. ROK I); `adjustsFontSizeToFit` on the badge works on native only, the web relies on the four-character badge.
