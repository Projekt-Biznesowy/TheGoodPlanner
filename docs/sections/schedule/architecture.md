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
- Plan from the plan files (SCRUM-95): for an account with groups picked from the plan, `useMyPlan` (`src/hooks/use-my-plan.ts`) builds the week from the classes of its cohort (`MOCK_PLAN_CLASSES`, static parser output) with `studentPlanTemplate` (`src/data/student-plan.ts`): whole-year classes plus the picked groups' classes, as a Monday-to-Friday template with week A/B and date rules read from the plan's week markers (`readWeekMarker` in `src/data/plan-dates.ts`, checked by `meetsOn`). The week, the day, TERAZ and the .ics file then use the same `datedWeek` / `browsedWeek` / `buildPlanIcs` as the demo plan. Demo accounts keep the demo plan from `ScheduleProvider`. When the plan endpoint (L-2) arrives, the template is replaced by the server's plan for the student's groups.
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

## Device storage

- The storage module for the plan is a decision of the first C3 step: candidates are an Expo module for files or SQLite, checked against the current SDK docs. Record the choice and its reason here.
- The stored record holds the whole plan, its hash or version, and the fetch time.
- Reminders (changes-notifications section) read this store, so its shape is part of the handoff.

## Open questions

- Export format and channel (P7): `.ics` file, PDF for printing (meeting 28.10), or both.
- Where personalization (tabs, filters, hidden classes) lives: device only, or synced to the account.
- Week A/B calendar source for the semester.
