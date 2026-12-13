# plan-import todo

Epics: SCRUM-35 Plan import · SCRUM-89 Plan import & group management backend · Archive: [`history.md`](./history.md) (completed `SCRUM-39`, `SCRUM-40`, `SCRUM-80`, `SCRUM-81`, `SCRUM-90`, `SCRUM-93`, `SCRUM-99`, `SCRUM-100`).

## Current state
No active ticket in progress (`SCRUM-39`, `SCRUM-40`, `SCRUM-80`, `SCRUM-81`, `SCRUM-90`, `SCRUM-93`, `SCRUM-99`, `SCRUM-100` are merged on `main`). Admin XLSX/XLS and text-layer PDF (`grid` IMF, `cards` FK Planer) imports work end-to-end against the Fastify backend. Next work: `GET /cohorts` selector (replacing `EXPO_PUBLIC_DEFAULT_COHORT_ID`), PDF cohort mismatch check, and cleanup of legacy client parser/root `xlsx` once mocks no longer need it.

## Steps
All steps for `SCRUM-39`, `SCRUM-40`, `SCRUM-80`, `SCRUM-81`, `SCRUM-90`, `SCRUM-93`, `SCRUM-99`, and `SCRUM-100` are completed and archived in [`history.md`](./history.md). Add the next Jira ticket heading here when starting new work.

## Open questions
- [ ] Confirm what `K01`/`K02` mean in the IMF grid: the PDF reader maps them to `lab` (computer lab groups) whereas the spike reference CSV marked `other` (team / IMF timetable office, `SCRUM-99`).
- [ ] FK Planer publishes the full Informatyka schedule as public JSON (`https://ii.pk.edu.pl/~fkruzel/fk-planer-lti/public/plan-st/snapshot.php`): evaluate as a future structured source after verifying absence of student PII (team, `SCRUM-35`).
- [ ] Post-MVP security follow-up: replace `xlsx@0.18.5` (known CVEs, kept for legacy `.xls` MAT files) with a patched SheetJS tarball (`>=0.20.x`) or drop `.xls` in favor of `exceljs` (`SCRUM-90`).
- [ ] Confirm whether Jira epic `SCRUM-79` description still needs updating to reflect that text-layer PDF import (`SCRUM-99`, `SCRUM-100`) is in MVP (`PRD v1.1`, `ADR-001`).

## Handoff log
### 2026-12-13 · SCRUM-106 archive
- Done: archived completed `SCRUM-39`–`SCRUM-100` steps and handoffs (86 KB) into [`history.md`](./history.md); synced `Current state` with merged `main`.
- Next conversation needs to know: read [`history.md`](./history.md) only when tracing past decisions or regressions.
