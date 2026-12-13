# Contract and integration: AGENTS.md

Rules for the contract-integration section: the shared OpenAPI 3.1 contract, shared HTTP client, CI workflows, and switching each frontend domain from mocks to Fastify. Root [`AGENTS.md`](../../../AGENTS.md) applies in full. Design detail is in [`architecture.md`](./architecture.md); the active plan is in [`contract-integration_todo.md`](./contract-integration_todo.md).

## Scope

- **Jira:** epics `SCRUM-45` (Phase 0 groundwork, contract, backend skeleton) and `SCRUM-82` (plan from backend & offline sync); done: `SCRUM-46`–`SCRUM-51`, `SCRUM-56`, `SCRUM-83`, `SCRUM-84`.
- **Requirements (`docs/product/prd.md`, `docs/product/srs.md`):** shared OpenAPI 3.1 contract (`contract/openapi.yaml` for Plan API; `backend/README.md` for auth/starosta), single frontend API client layer (`src/services/http-client.ts`), GitHub Actions CI (`.github/workflows/ci.yml`), and incremental domain integration (auth, plan, and admin import done; next: groups, starosta, change notices, room proposals, push/notifications).
- **Integration owner:** Kacper Korpacki. Every contract change is announced to the team.

## Read before starting

- [`docs/product/prd.md`](../../product/prd.md), [`docs/product/srs.md`](../../product/srs.md), [`contract/openapi.yaml`](../../../contract/openapi.yaml), and [`backend/README.md`](../../../backend/README.md).
- Code: `src/services/http-client.ts`, `src/services/auth*.ts`, `src/services/plan*.ts`, `src/services/plan-import*.ts`, `.github/workflows/ci.yml`.

## Owned paths

- `contract/openapi.yaml`
- `src/services/http-client.ts` and `<domain>.ts` entry points when switching mock ↔ HTTP
- `.github/workflows/ci.yml` and shared backend bootstrap (`backend/src/app.ts`, `config.ts`, `env.ts`, `db.ts`, `server.ts`)

## Workflow & section checks

- **Contract changes:** update `contract/openapi.yaml` (with example payloads and error codes) and corresponding `src/services/<domain>-types.ts` together, and draft a short team announcement for the user.
- **Integration steps:** switch a domain only after its backend endpoints are merged. One step = wire `<domain>-http.ts` via `http-client.ts` + one-line switch in `<domain>.ts` + unit tests + manual end-to-end check + backend-down fallback verification.
- **Checks:** root frontend and backend DoD; CI workflow changes require user approval before editing and must pass green on a PR.

## Rules

- `contract/openapi.yaml` (and `backend/README.md` for auth/starosta) is the shared contract; frontend (`src/`) and backend (`backend/`) never import runtime code from each other.
- Payload shapes change only via the contract, never ad-hoc in a screen or endpoint first.
- All application errors use `{ "error": "<code>" }` and map to Polish UI copy in one place (unmatched-route 404s in `backend/src/app.ts` use Fastify's default 404 format).
- Switching a domain from mock to HTTP is a one-line switch in `src/services/<domain>.ts`; if screens require changes, fix the contract or client layer first.

## Handoffs

- **Every section:** consumes the contract for its domain and reports required payload changes here.
- **Next integrations:** groups (`plan-groups.ts` → `GET /groups`, `PUT /users/me/groups`), starosta (`role-assignments.ts` → `/admin/starostas`), and change notices (`change-notices.ts` → `/change-notices`).
