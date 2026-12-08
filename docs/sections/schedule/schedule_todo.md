# schedule todo

Epics: SCRUM-58 Role screens: every app screen working on mock data · SCRUM-89 Plan import & group management backend · Created 2026-11-30.
Sources: SCRUM-62, SCRUM-63, SCRUM-72 (starosta panel, uses the group-changes contract); Figma "Student · Moja grupa i zmiana grupy" and "Student · Przeglądarka planu"; `StudentGrupy.dc.html`, `StarostaGrupa.dc.html` and `StudentFiltry.dc.html` in the prototype; Confluence "Model danych (ERD)" (tables `grupa`, `czlonkostwo_grupy`, `przypisanie_roli`, enum `status_prosby`); `docs/sections/schedule/architecture.md` (personalization never changes the official plan); SCRUM-91 (ROADMAP P3, P4; depends on SCRUM-83, SCRUM-90; drives SCRUM-84 and SCRUM-97); `contract/openapi.yaml` (`GET /groups`, `PUT /users/me/groups`); `backend/migrations/0005_university_schedule.sql` & `0006_groups.sql`; `backend/src/imports/plan-parser.ts` & `import-repo.ts` (SCRUM-90); `docs/sections/accounts/permissions.md` (`choose-own-groups`); unmerged PRs inspected for alignment: `origin/feat/SCRUM-84-semester-calendar-my-plan`, `origin/feat/SCRUM-97-group-choice-on-real-groups`, `origin/feat/SCRUM-55-starosta-endpoints`, `origin/feat/SCRUM-87-plan-repository-offline-copy`.

## Current state
~~Ticket in progress: SCRUM-60 (all steps done, pull request pending; SCRUM-61, SCRUM-62, SCRUM-63 and SCRUM-72 merged) · Branch: feat/SCRUM-60-day-plan · Next step: none in SCRUM-60~~ (2026-12-08: SCRUM-60 merged to main; starting SCRUM-91 planning)
Ticket in progress: SCRUM-91 (all steps done, pull request pending) · Branch: feat/SCRUM-91-group-list-and-save-my-groups · Next step: none in SCRUM-91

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

## Open questions
- [ ] PDF export of the week ("Jako PDF (ten tydzień)"): waits for the team's decision D10; the sheet offers only .ics until then
- [ ] A table for group change requests is missing from the ERD draft; proposed `prosba_zmiany_grupy` (team: SCRUM-47)
- [ ] Where personalization lives long term: device only (now) or synced to the account (team, with the backend)
- [x] `PUT /users/me/groups` repeat-save status & guard interaction (`SCRUM-91` AC3 vs `permissions.ts`/`guard.ts`): (2026-12-08, decided) guard route by roles `['student', 'starosta']` and enforce one-time choice atomically inside the PostgreSQL transaction (`SELECT ... FROM app_user WHERE id = $1 FOR UPDATE` + checking `group_membership` via `can(..., 'choose-own-groups', ...)`), returning `409 { error: 'already-chosen' }` per `contract/openapi.yaml` without extra `ErrorResponse` fields (the app maps `already-chosen` to Polish UI copy pointing to a group change request).
- [x] `GET /groups` cohort lookup vs field+semester & `GET /cohorts` (`SCRUM-91` AC1 & `SCRUM-97`): (2026-12-08, decided) stay strictly on `contract/openapi.yaml` — `GET /groups?cohortId=&kind=&parentGroupId=` (flat `GroupInfo[]` with `parentGroupId`/`parentCode`, falling back to the signed-in student's cohort when `cohortId` is omitted and memberships exist, and `400 invalid-input` when neither `cohortId` nor memberships exist). Do not modify `contract/openapi.yaml` or add `GET /cohorts` in `SCRUM-91` (`SCRUM-97` handles cohort selection separately).
- [x] Group seat capacity (`student_group.capacity`): (2026-12-08, decided) do not add a new SQL migration in `SCRUM-91` (to avoid numbering collisions with open PRs `SCRUM-55` and `SCRUM-84`). Return `capacity: null, full: false` on `GroupInfo`, and defer `capacity` / `409 group-full` enforcement to `SCRUM-92`.
- [x] Cross-PR coordination with unmerged `SCRUM-84`, `SCRUM-55`, and `SCRUM-87`: (2026-12-08, decided) write `group_membership (user_id, student_group_id, cohort_id, group_kind)` and return `planHash: cohort.plan_hash ?? 'sha256:empty'` (`SCRUM-84`); keep `AppDeps.groups?: GroupsRepo` optional so `stubAccountDeps()` stays intact (`SCRUM-55`); require `parent_group_id === deanGroupId` only when `parent_group_id IS NOT NULL` (`SCRUM-90` `plan-parser.ts`); keep `SCRUM-91` under its own heading in `schedule_todo.md` (`SCRUM-87`).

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

