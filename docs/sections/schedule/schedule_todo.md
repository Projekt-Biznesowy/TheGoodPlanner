# schedule todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-30.
Sources: SCRUM-62, SCRUM-72 (starosta panel, uses the contract built here); Figma "Student · Moja grupa i zmiana grupy"; `StudentGrupy.dc.html` and `StarostaGrupa.dc.html` in the prototype; Confluence "Model danych (ERD)" (tables `grupa`, `czlonkostwo_grupy`, `przypisanie_roli`, enum `status_prosby`).

## Current state
Ticket in progress: SCRUM-62 · Branch: feat/SCRUM-62-my-group · Next step: SCRUM-62.1

## Steps

### SCRUM-62 My group: group change request (student)
- [ ] SCRUM-62.1 Group-changes contract and group screen logic
  - Files: `src/services/group-changes-types.ts`, `src/data/group-changes.ts`, `src/data/__tests__/group-changes.test.ts`
  - Done when: tests cover Polish plurals of people and requests, group descriptions, the screen eyebrow, option and status labels, request dates, reason trimming, the send rule, splitting the pending request from the history, the starosta's waiting count without their own request, and the session sync.
  - Depends on: none
- [ ] SCRUM-62.2 In-memory group-changes mock with demo data
  - Files: `src/data/mock-group-changes.ts`, `src/services/group-changes-mock.ts`, `src/services/group-changes.ts`, `src/services/__tests__/group-changes-mock.test.ts`
  - Done when: tests show sending, cancelling, every error code, approval changing the assignment and group sizes, rejection, moving a student, a full subgroup, copies returned, and the session's groups applying until the service changes them.
  - Depends on: SCRUM-62.1
- [ ] SCRUM-62.3 Grupa tab with my groups and change requests
  - Files: `src/hooks/use-my-group.ts`, `src/components/group-change-form.tsx`, `src/components/group-requests.tsx`, `src/app/student/group.tsx`
  - Done when: a student sees their groups instead of the placeholder, cannot send without a new subgroup, can send and cancel a request, sees the history; a starosta sees the number of waiting requests and the way into the panel.
  - Depends on: SCRUM-62.1, SCRUM-62.2
- [ ] SCRUM-62.4 Browser check and section docs
  - Files: `docs/sections/schedule/schedule_todo.md`, `docs/sections/schedule/architecture.md`
  - Done when: the student and starosta flows and a one-off approval are checked in the browser in light and dark mode, and the handoff entry is written.
  - Depends on: SCRUM-62.3

## Open questions
- [ ] A table for group change requests is missing from the ERD draft; proposed `prosba_zmiany_grupy` (team: SCRUM-47)

## Handoff log
