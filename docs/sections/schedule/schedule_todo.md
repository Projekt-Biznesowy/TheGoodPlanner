# schedule todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-30.
Sources: SCRUM-63; Figma "Student · Przeglądarka planu"; `StudentFiltry.dc.html` in the prototype; `docs/sections/schedule/architecture.md` (personalization never changes the official plan).

## Current state
Ticket in progress: SCRUM-63 (all steps done, pull request pending) · Branch: feat/SCRUM-63-plan-browser · Next step: none in SCRUM-63; SCRUM-60 adds "+ Zakładka" and managing tabs

## Steps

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

## Open questions
- [ ] Where personalization lives long term: device only (now) or synced to the account (team, with the backend)

## Handoff log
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
