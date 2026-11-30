# schedule todo

Epic: SCRUM-58 Role screens: every app screen working on mock data (ROADMAP P6, J3) · Created 2026-11-30 by the bootstrap conversation.
Sources: SCRUM-66, SCRUM-58, SCRUM-64 (notifications contract on main), SCRUM-68 (room proposals, contract scaffolded here), SCRUM-60 (student plan card consumer); ROADMAP P6, J3; `docs/sections/schedule/AGENTS.md`, `docs/sections/schedule/architecture.md`, `docs/sections/changes-notifications/architecture.md`; Figma prototype (`2psznqm4DbjKt1JHQhzV0C`, frames `6:1204` "Prowadzący · Plan dnia i link Teams", `6:1380` "Prowadzący · Propozycje sal", and `6:344` student remote card).

## Current state
Ticket in progress: SCRUM-66 · Branch: feat/SCRUM-66-lecturer-plan-teams-counters · Next step: SCRUM-66.3

## Steps

### SCRUM-66 Lecturer day plan: saved Teams link and live counters
- [x] SCRUM-66.1 Teams link validation, linked remote class in mock schedule, and pure updater
  - Files: `src/data/teams-link.ts`, `src/data/__tests__/teams-link.test.ts`, `src/data/mock-schedule.ts`, `src/data/mock-lecturer.ts`, `src/data/schedule-changes.ts`, `src/data/__tests__/schedule-changes.test.ts`
  - Done when: pure `validateTeamsLink` accepts only `https://teams.microsoft.com/…` URLs (trimming whitespace, rejecting non-HTTPS, other/spoofed hosts, bare root or empty input with a Polish error message); `ScheduleClassItem` in `src/data/mock-schedule.ts` adds `remote?: boolean` and `teamsUrl?: string` and includes a remote class taught by `dr Anna Nowak` linked from `src/data/mock-lecturer.ts` (`later-hd` / `lect-hd`); pure immutable `setTeamsUrl(days, classId, url)` and `findClassTeamsUrl(days, classId)` in `src/data/schedule-changes.ts` are unit tested; `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: none
- [x] SCRUM-66.2 Save Teams link in ScheduleProvider
  - Files: `src/state/schedule-store.tsx`
  - Done when: `ScheduleProvider` / `useSchedule()` exposes `setTeamsUrl(classId: string, url: string)` backed by the pure updater from `SCRUM-66.1`, so saving a link updates the shared plan read by both lecturer and student screens without mutating state; `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: SCRUM-66.1
- [ ] SCRUM-66.3 Minimal room-proposals contract, mock service, and state provider (for SCRUM-68)
  - Files: `src/services/room-proposals-types.ts`, `src/data/mock-room-proposals.ts`, `src/data/room-proposals.ts`, `src/services/room-proposals-mock.ts`, `src/services/room-proposals.ts`, `src/state/room-proposals.tsx`, `src/app/_layout.tsx`, `src/data/__tests__/room-proposals.test.ts`, `src/services/__tests__/room-proposals-mock.test.ts`
  - Done when: follows the one-API-client-layer pattern (`*-types.ts`, `*-mock.ts`, entry point, provider mounted in `src/app/_layout.tsx` guarding stale user responses like `NotificationsProvider`); mock starts with the 2 waiting lecturer proposals from Figma `6:1380` (GL1 Ola Mróz `2.14 → 3.12`, GL7 Bartek Lis `2.14 → 1.07`); pure helpers compute `countPendingProposals` and dynamic Polish subtitle; tests verify deciding 1 of 2 waiting proposals (`accepted` or `rejected`) lowers the pending count to 1 and deciding both lowers it to 0; `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: none
- [ ] SCRUM-66.4 Wire saved Teams link, validation, and live counters on lecturer day plan and tab bar
  - Files: `src/app/lecturer/(tabs)/index.tsx`, `src/app/lecturer/(tabs)/_layout.tsx`, `src/data/lecturer-plan.ts`, `src/data/__tests__/lecturer-plan.test.ts`
  - Done when: lecturer remote class reads saved `teamsUrl` from `useSchedule()`, toggles `"Link Teams dodany · zmień"` (pre-filling the saved link when editing), validates via `validateTeamsLink` showing inline Polish error on `TextField` and saving nothing on invalid input, and persists valid links via `setTeamsUrl`; header bell badge and `accessibilityLabel` read `useNotifications()` (`unreadCount`, `badgeFor`, `unreadLabel`) hiding the badge at 0; `"Propozycje zmiany sali"` card count/subtitle and `Propozycje` tab badge read `useRoomProposals()` (`pendingCount`, `badgeFor`, dynamic subtitle); `theme.test.ts`, `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: SCRUM-66.1, SCRUM-66.2, SCRUM-66.3
- [ ] SCRUM-66.5 End-to-end verification, light/dark check, and section docs update
  - Files: `docs/sections/schedule/architecture.md`, `docs/sections/schedule/schedule_todo.md`
  - Done when: all acceptance criteria are verified (invalid link shows Polish error and saves nothing; valid Teams link persists in `ScheduleProvider` on the linked remote class; deciding 1 of 2 waiting proposals updates card count and tab badge to 1), light and dark mode on mobile and web widths match Figma `6:1204`, `docs/sections/schedule/architecture.md` records the Teams link field and `room-proposals` handoff, `schedule_todo.md` is ticked with handoff log, and `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: SCRUM-66.1, SCRUM-66.2, SCRUM-66.3, SCRUM-66.4

## Open questions
- [ ] Merge coordination for `docs/sections/schedule/schedule_todo.md`: unmerged branches `feat/SCRUM-62-my-group` and `feat/SCRUM-63-plan-browser` also create `schedule_todo.md` independently; combine ticket headings and handoff logs when merging to `main` (team, SCRUM-58).
- [ ] Cross-section handoff for `room-proposals`: `SCRUM-66.3` scaffolds `src/services/room-proposals*` and `src/state/room-proposals.tsx` so live counters work immediately; `SCRUM-68` (in `changes-notifications`) should extend this contract/mock instead of creating a parallel one, and align field names with Phase 0 / `SCRUM-47` once agreed (team, SCRUM-68 / SCRUM-47).
- [ ] Student-side visual button for AC1: `src/app/student/plan.tsx` (owned by `SCRUM-60`) does not pass `remote` or `onPressTeams` to `ClassCard` yet (`ClassCard` already supports both props); `SCRUM-60` should wire them from `ScheduleClassItem.remote` / `teamsUrl` (team, SCRUM-60).
- [ ] Clearing an already-saved Teams link: decide whether submitting an empty field removes the link or shows a validation error — default in `SCRUM-66.1` is to reject empty input with a Polish error message per AC2 unless a dedicated remove action is requested (product/team, SCRUM-66).

## Handoff log
### 2026-11-30 · bootstrap
- Done: created `docs/sections/schedule/schedule_todo.md` with steps `SCRUM-66.1`–`SCRUM-66.5` on branch `feat/SCRUM-66-lecturer-plan-teams-counters` from Jira `SCRUM-66` (Epic `SCRUM-58`, ROADMAP `P6` / `J3`), Figma frames `6:1204` & `6:1380`, and user decisions (schedule section todo, minimal `room-proposals` contract for `SCRUM-68`, linked remote class in `mock-schedule.ts` while leaving `student/plan.tsx` to `SCRUM-60`). Baseline `npm test` passes (22 suites, 227 tests).
- Next conversation needs to know: start with `SCRUM-66.1` (or `SCRUM-66.3` in parallel). `SCRUM-64` (`useNotifications`, `badgeFor`, `unreadLabel`) is already on `main` (lecturer starts with 2 unread). `TextField` already supports an `error` prop with red border + alert icon, and `ClassCard` already supports `remote` + `onPressTeams`. Remember `theme.ts` imports `global.css`, which Jest cannot load, so pure modules under `src/data/` tested in Jest must not import runtime values from `theme.ts` (type-only imports are fine). Follow React Compiler rules (no synchronous `setState` in `useEffect`), no color literals outside `theme.ts`, and Polish UI copy / English code.
- Fragile / not covered: `src/app/student/plan.tsx` is intentionally untouched until `SCRUM-60`; `src/app/lecturer/(tabs)/proposals.tsx` stays a placeholder until `SCRUM-68` builds the decision UI on top of `useRoomProposals()`; `schedule_todo.md` will need a markdown merge with `SCRUM-62` and `SCRUM-63` once their PRs land.

### 2026-11-30 · SCRUM-66.1
- Done: added `validateTeamsLink` in `src/data/teams-link.ts` (accepts only `https://teams.microsoft.com/…` with a non-empty path, normalizes scheme/host, returns Polish error messages), added `remote?: boolean` and `teamsUrl?: string` on `ScheduleClassItem` in `src/data/mock-schedule.ts` with `mon-4` (`Hurtownie danych`, 14:00–15:30, `dr Anna Nowak`, `remote: true`; displaced `Inżynieria oprogramowania` moved to `wed-3` 12:30–14:00), linked `lect-hd` and `later-hd` in `src/data/mock-lecturer.ts` via `studentClassId: 'mon-4'`, added `findClassTeamsUrl` and `setTeamsUrl` in `src/data/schedule-changes.ts`, and added unit tests in `src/data/__tests__/teams-link.test.ts` and `src/data/__tests__/schedule-changes.test.ts`. Verified `npx expo lint`, `npx tsc --noEmit`, and `npm test` (23 suites, 242 tests).
- Next conversation needs to know: proceed with `SCRUM-66.2` (expose `setTeamsUrl(classId: string, url: string)` in `src/state/schedule-store.tsx` backed by `setTeamsUrl` from `src/data/schedule-changes.ts`) or `SCRUM-66.3` (no dependency on `SCRUM-66.2`). `validateTeamsLink(raw)` returns `{ ok: true; url: string } | { ok: false; error: string }`, and `LECTURER_LATER` items now carry `studentClassId: string | null` (`later-hd` → `'mon-4'`).
- Fragile / not covered: `ScheduleProvider` does not expose `setTeamsUrl` yet (`SCRUM-66.2`), and the lecturer/student screens do not read or write `teamsUrl` yet (`SCRUM-66.4` and `SCRUM-60`).

### 2026-11-30 · SCRUM-66.2
- Done: exposed `setTeamsUrl(classId: string, url: string)` on `ScheduleProvider` / `useSchedule()` in `src/state/schedule-store.tsx` backed by `setTeamsUrl` from `src/data/schedule-changes.ts`, updating `days` immutably without mutating state. Verified `npx expo lint`, `npx tsc --noEmit`, and `npm test` (23 suites, 242 tests).
- Next conversation needs to know: proceed with `SCRUM-66.3` for the minimal `room-proposals` contract, mock service, and state provider, then `SCRUM-66.4` to wire `useSchedule().setTeamsUrl` and live counters in the lecturer day plan.
- Fragile / not covered: `ScheduleProvider` holds changes in memory only until offline storage (C3); the lecturer screen does not call `setTeamsUrl` or read `teamsUrl` yet until `SCRUM-66.4`, and `src/app/student/plan.tsx` remains for `SCRUM-60`.
