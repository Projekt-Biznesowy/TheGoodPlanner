# schedule todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-30.
Sources: SCRUM-63; Figma "Student · Przeglądarka planu"; `StudentFiltry.dc.html` in the prototype; `docs/sections/schedule/architecture.md` (personalization never changes the official plan).

## Current state
Ticket in progress: SCRUM-63 · Branch: feat/SCRUM-63-plan-browser · Next step: SCRUM-63.1

## Steps

### SCRUM-63 Plan browser with filters, add to plan and saved tabs
- [ ] SCRUM-63.1 Field-plan contract and filtering logic
  - Files: `src/services/field-plan-types.ts`, `src/data/field-plan.ts`, `src/data/__tests__/field-plan.test.ts`, `src/data/mock-schedule.ts`
  - Done when: tests cover building the field plan from the student's plan, each filter alone and combined, the filter options, the counter plurals, tab names, card lines and merging added classes into the plan days.
  - Depends on: none
- [ ] SCRUM-63.2 Saved tabs storage and field plan mock
  - Files: `src/data/plan-personalization.ts`, `src/data/mock-field-plan.ts`, `src/services/field-plan-mock.ts`, `src/services/field-plan.ts`, tests
  - Done when: tests show broken or old saved data starting empty, data kept per user, adding and removing classes, saving a tab without duplicates and the mock returning copies.
  - Depends on: SCRUM-63.1
- [ ] SCRUM-63.3 Personalization provider and field plan hook
  - Files: `src/state/plan-personalization.tsx`, `src/hooks/use-field-plan.ts`, `src/app/_layout.tsx`, `src/components/settings-screen.tsx`, `src/components/ui/select-field.tsx`
  - Done when: lint, tsc and all tests pass; deleting the account also clears the user's tabs and added classes.
  - Depends on: SCRUM-63.2
- [ ] SCRUM-63.4 Plan browser screen
  - Files: `src/app/student/browse.tsx`, `src/components/field-class-card.tsx`, `src/components/browse-automations.tsx`
  - Done when: the screen matches the prototype: filters, counter, clear, results with "Dodaj" / "W planie", empty state, saving a tab and the switch.
  - Depends on: SCRUM-63.3
- [ ] SCRUM-63.5 Saved tabs and added classes in the plan
  - Files: `src/app/student/plan.tsx`
  - Done when: saved tabs show matching classes of the whole field in the day view, added classes show in "Główny", and both survive a restart.
  - Depends on: SCRUM-63.4
- [ ] SCRUM-63.6 Browser check and section docs
  - Files: `docs/sections/schedule/schedule_todo.md`, `docs/sections/schedule/architecture.md`
  - Done when: the flows are checked in the browser in light and dark mode and the handoff entry is written.
  - Depends on: SCRUM-63.5

## Open questions
- [ ] Where personalization lives long term: device only (now) or synced to the account (team, with the backend)

## Handoff log
