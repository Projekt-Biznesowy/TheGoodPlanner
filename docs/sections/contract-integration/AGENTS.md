# Contract and integration: AGENTS.md

Rules for the contract-integration section: the Phase 0 contract, the mock API, the API client layer and switching each feature to the real backend. The root `AGENTS.md` applies in full. Design detail is in `architecture.md` next to this file; the step plan is in `contract-integration_todo.md`.

## Scope

- Jira: no epic yet. The bootstrap conversation proposes one to the user and waits for it to exist.
- Requirements (`docs/product/prd.md`, `docs/product/srs.md`): shared OpenAPI 3.1 API contract (`contract/openapi.yaml`), single frontend API client layer, CI, and feature-by-feature backend integration (auth → plan → groups → change notices → push → export).
- Owner of integration: Kacper Korpacki. Every change to the contract is announced to the team.

## Read before starting

- `docs/product/prd.md`, `docs/product/srs.md`, and `contract/openapi.yaml`.
- Confluence: "Model danych (ERD)" (to be reconciled with the MVP), "atrybuty jakosciowe" (plan hash header, session), the permission matrix draft from SCRUM-41.
- Code: `src/services/auth-types.ts` and `src/services/auth.ts` as the pattern every domain follows.

## Owned paths

- The contract files (location chosen by the first step and added to the root repository map; it must be readable by both frontend and backend without either importing the other).
- The mock API.
- `src/services/` entry points (`<domain>.ts`) when switching from mock to HTTP; the shared HTTP client.
- The CI workflow, once it exists.

## Session workflow

- **Bootstrap:** align contract steps per domain (auth, plan import, groups, plan, change notices, notifications, export), keeping CI running the root definition of done on pull requests, then one integration step per feature.
- **Contract steps:** each domain step writes endpoints, payloads with examples and errors, and updates the frontend contract types in the same change. Domain owners review their part; the agent drafts the team announcement for the user.
- **Integration steps (C6):** switch a feature only when both sides are merged. One step = one domain entry point switched + a manual end-to-end check of that feature + a fallback note if the backend is down.
- **Release steps:** the end-to-end check from `docs/product/prd.md` on a real PK plan: admin imports, student picks a group, lecturer submits a change, student's plan updates and a push arrives, plan still works offline.

## Section checks

- Root definition of done.
- The mock API answers every MVP endpoint in the contract (Phase 0 done-criterion).
- CI changes: the workflow runs green on a test pull request before it is required.

## Rules

- The contract is the only shared artifact between frontend and backend; no shared runtime code.
- A payload shape changes only through a contract change, never in a screen or an endpoint first.
- The error format is one shape for every endpoint, and the app maps it to Polish messages in one place.
- Switching an entry point from mock to HTTP is a one-line change in `src/services/<domain>.ts`; if it needs more, the contract or the client layer is wrong, so stop and fix that first.
- CI and repository configuration changes need the user's approval before they are made.

## Handoffs

- Every section: consumes the contract for its domain and reports needed changes here.
- Accounts: login is the first feature switched.
