# schedule todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-30.
Sources: SCRUM-62, SCRUM-72 (starosta panel, uses the contract built here); Figma "Student · Moja grupa i zmiana grupy"; `StudentGrupy.dc.html` and `StarostaGrupa.dc.html` in the prototype; Confluence "Model danych (ERD)" (tables `grupa`, `czlonkostwo_grupy`, `przypisanie_roli`, enum `status_prosby`).

## Current state
Ticket in progress: SCRUM-61 (all steps done, pull request pending) · Branch: feat/SCRUM-61-week-ics-export · Next step: none in SCRUM-61; the plan browser's added classes join the export and the browsed weeks once both pull requests are merged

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

## Open questions
- [ ] PDF export of the week ("Jako PDF (ten tydzień)"): waits for the team's decision D10; the sheet offers only .ics until then
- [ ] A table for group change requests is missing from the ERD draft; proposed `prosba_zmiany_grupy` (team: SCRUM-47)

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

### 2026-12-01 · SCRUM-61.1–SCRUM-61.4
- Done: the demo semester calendar (`src/data/mock-semester.ts`: 1.10.2026–31.01.2027, week A from 9.11, days off 11.11 and 23.12–6.01) with date helpers (`src/data/semester.ts`); plan dates and `recurrence` (`weekly` / `weekA` / `weekB`) in `mock-schedule.ts`; `buildPlanIcs` (`src/data/ics-export.ts`): one event per class meeting of the semester in Europe/Warsaw, without days off and cancelled meetings; `sharePlanFile` (`src/services/plan-export*`: share sheet on the phone via `expo-sharing`, download on the web); the export sheet with only the .ics option and an error message; the vertical holiday column in the week grid.
- Next conversation needs to know:
  - The shown (live) week comes from the live plan with lecturers' changes; every other week repeats `SCHEDULE_DAYS`, whose built-in demo changes count as the series values. A move or extra class on a day off is dropped. Since SCRUM-61.5–61.7 the live week is the current calendar week (see the entry below).
  - Classes added in the plan browser (PR #17) are not exported yet: once both pull requests are merged, pass them to `buildPlanIcs` (they meet every week).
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
  - Classes added in the plan browser (PR #17) join the browsed weeks and the export once both pull requests are merged.
- Fragile / not covered: the TERAZ card depends on the device clock, so a demo outside class hours or on a day off shows no card; the change form marks days off but still allows them; the day view still shows classes on a day off until the day plan's "Dzień wolny" state.

