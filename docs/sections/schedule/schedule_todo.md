# schedule todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-30.
Sources: SCRUM-62, SCRUM-72 (starosta panel, uses the contract built here); Figma "Student · Moja grupa i zmiana grupy"; `StudentGrupy.dc.html` and `StarostaGrupa.dc.html` in the prototype; Confluence "Model danych (ERD)" (tables `grupa`, `czlonkostwo_grupy`, `przypisanie_roli`, enum `status_prosby`).

## Current state
Ticket in progress: SCRUM-61 · Branch: feat/SCRUM-61-week-ics-export · Next step: SCRUM-61.1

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
- [ ] SCRUM-61.1 Semester calendar and plan dates
  - Files: `src/data/mock-semester.ts`, `src/data/semester.ts`, `src/data/__tests__/semester.test.ts`, `src/data/mock-schedule.ts`
  - Done when: tests cover days off, week A/B parity from the week A Monday and the dates of one weekday across the semester.
  - Depends on: none
- [ ] SCRUM-61.2 Plan .ics file for the whole semester
  - Files: `src/data/ics-export.ts`, `src/data/__tests__/ics-export.test.ts`
  - Done when: tests cover the Europe/Warsaw time zone, week A/B, cancelled classes, days off, semester bounds, changes in the shown week only, escaping and line folding.
  - Depends on: SCRUM-61.1
- [ ] SCRUM-61.3 Sharing, export sheet and holiday column
  - Files: `src/services/plan-export.ts`, `src/services/plan-export.web.ts`, `src/components/export-sheet.tsx`, `src/components/week-grid.tsx`, `package.json`
  - Done when: the sheet offers only the .ics file, shares or downloads it and shows an error on failure; the week shows the holiday column instead of classes.
  - Depends on: SCRUM-61.2
- [ ] SCRUM-61.4 Browser check and section docs
  - Files: `docs/sections/schedule/schedule_todo.md`, `docs/sections/schedule/architecture.md`
  - Done when: the holiday column and the downloaded file are checked in the browser in light and dark mode, and the handoff entry is written.
  - Depends on: SCRUM-61.3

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

