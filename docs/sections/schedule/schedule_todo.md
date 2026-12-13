# schedule todo

Epics: SCRUM-58 Role screens · SCRUM-82 Plan from backend and offline sync · SCRUM-89 Plan import & group management backend · Archive: [`history.md`](./history.md) (completed `SCRUM-60`, `SCRUM-61`, `SCRUM-62`, `SCRUM-63`, `SCRUM-72`, `SCRUM-87`, `SCRUM-91`, `SCRUM-95`, `SCRUM-97`).

## Current state
No active ticket in progress (`SCRUM-60`–`SCRUM-63`, `SCRUM-72`, `SCRUM-87`, `SCRUM-91`, `SCRUM-95`, `SCRUM-97` are merged on `main`). Backend serves `GET /groups`, `PUT /users/me/groups`, `GET /plans/version`, and `GET /plans/my`; frontend runs `PlanRepositoryProvider` + offline cache (`SCRUM-87`) and `.ics` export (`SCRUM-61`). Next work: connect `src/services/plan-groups.ts` / `group-choice.tsx` to real `GET /groups` + `PUT /users/me/groups` (plus `GET /cohorts`), group seat capacity & change requests (`SCRUM-92`), and lecturer plan endpoint (`SCRUM-85`).

## Steps
All steps for `SCRUM-60`–`SCRUM-63`, `SCRUM-72`, `SCRUM-87`, `SCRUM-91`, `SCRUM-95`, and `SCRUM-97` are completed and archived in [`history.md`](./history.md). Add the next Jira ticket heading here when starting new work (e.g. `SCRUM-85`, `SCRUM-92`).

## Open questions
- [ ] Align `plan-groups` (`SCRUM-97`) with backend `GET /groups` / `PUT /users/me/groups` (`SCRUM-91`): resolve `CY_C1`/`CY_C2` multi-parent handling, `CY`/`DS`/`SIRR` bare specialization labels, group UUIDs in `CohortGroup`, adding `GET /cohorts`, and saving a cohort without subgroups (team, `SCRUM-91` / `SCRUM-97`).
- [ ] PDF export of the week (`"Jako PDF (ten tydzień)"`): currently `.ics` only until team confirms whether PDF printing stays out of MVP (team).
- [ ] Long-term personalization storage: local device only (current) vs synced backend write endpoints for `plan_entry` (`ADDED_CLASS`, `HIDDEN_CLASS`, `CUSTOM_CLASS`) (team).
- [ ] Remarks on plan-file classes (`SCRUM-95`): `PlanOccurrence` has no `note` field for unparsed remarks (`"co 2 tygodnie"`, `"zamiennie"`, `"osoby zapisane"`); decide whether to add an optional `note` to `contract/openapi.yaml` or drop them (team, `SCRUM-83`).
- [ ] Include `semester` calendar metadata in `LecturerPlanResponse` in `contract/openapi.yaml` so lecturer `.ics` export does not fall back to `WINTER_SEMESTER_2026` (`SCRUM-85` / `SCRUM-87`).

## Handoff log
### 2026-12-13 · SCRUM-106 archive
- Done: repaired duplicate header from merge conflict and archived completed `SCRUM-60`–`SCRUM-97` steps and handoffs (82 KB) into [`history.md`](./history.md); synced `Current state` with merged `main`.
- Next conversation needs to know: read [`history.md`](./history.md) only when tracing past decisions or regressions.
