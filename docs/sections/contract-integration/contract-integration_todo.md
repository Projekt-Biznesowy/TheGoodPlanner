# contract-integration todo

Epics: SCRUM-45 Phase 0: Shared groundwork, API contract and backend skeleton · SCRUM-82 Plan from backend and offline sync · Archive: [`history.md`](./history.md) (completed `SCRUM-46`, `SCRUM-47`, `SCRUM-48`, `SCRUM-49`, `SCRUM-50`, `SCRUM-51`, `SCRUM-56`, `SCRUM-83`, `SCRUM-84`).

## Current state
No active ticket in progress (`SCRUM-46`–`SCRUM-51`, `SCRUM-56`, `SCRUM-83`, `SCRUM-84` are merged on `main`). Integrated domains: auth (`SCRUM-56`), plans (`SCRUM-87`), admin XLSX/PDF import (`SCRUM-93`, `SCRUM-100`). Next integrations: groups (`GET /groups`, `PUT /users/me/groups`), starosta assignment (`/admin/starostas`), lecturer change notices (`SCRUM-86`/`SCRUM-94`), room proposals, and notifications.

## Steps
All completed Phase 0 and integration steps are archived in [`history.md`](./history.md). Add the next integration or contract ticket heading here when starting new work.

## Open questions
- [ ] Confirm GitHub branch protection / required CI checks (`App` and `Backend` jobs from `.github/workflows/ci.yml`) on `main` (team, `SCRUM-48`).
- [ ] Decide whether `/auth/*`, `/admin/starostas*`, `/room-proposals*`, and `/notifications*` should be added to [`contract/openapi.yaml`](../../../contract/openapi.yaml) (currently scoped to Plan API) or kept in a separate OpenAPI spec (integration owner).

## Handoff log
### 2026-12-13 · SCRUM-106 archive
- Done: archived completed `SCRUM-46`–`SCRUM-56`/`SCRUM-83`/`SCRUM-84` steps and handoffs (81 KB) into [`history.md`](./history.md); synced `Current state` with merged `main`.
- Next conversation needs to know: read [`history.md`](./history.md) only when tracing past decisions or regressions.
