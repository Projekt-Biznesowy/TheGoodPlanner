# AGENTS.md

Every rule that can break the project is stated here. Section files in `docs/sections/<section>/AGENTS.md` add local detail and never relax a rule from this file.

## Project

TheGoodPlanner is a mobile-first class schedule app for Politechnika Krakowska (PK), built with Expo (React Native, Expo Router) for Android, iOS, and web, with a Node 24 + Fastify v5 + PostgreSQL 17 backend.

- **MVP roles:** `student`, `lecturer`, `starosta` (student with group-moderation rights, assigned by admin), `admin` (`src/services/auth-types.ts`). Keep `starosta` untranslated across code and docs; never rename role ids without updating the contract.
- **MVP flow:** admin imports PK semester plan (`.xlsx`/`.xls` or text-layer `.pdf`: IMF grid or FK Planer day cards) once per semester → students pick groups once → each user gets a plan built from their groups → lecturer submits a change notice → system updates the plan and notifies affected users.
- **Offline-first:** user's plan and upcoming-class reminders work from device storage. Change notifications are online only.
- **Out of MVP:** campus maps, locations, commute routes, make-up class requests, Google Calendar sync, and image-only/scanned plan files without a text layer (PNG/scans).

## Sources of truth and priority

| Priority | Source | What it decides |
|---|---|---|
| 1 | Jira ticket in `SCRUM` (https://projektbiznesowy.atlassian.net/jira/software/projects/SCRUM/boards/1) | scope, acceptance criteria, timebox, dependencies |
| 2 | Parent epic in Jira | in/out of scope for the whole area |
| 3 | Confluence `PB` Docs (https://projektbiznesowy.atlassian.net/wiki/spaces/PB/folder/12353537) & [`docs/decisions.md`](./docs/decisions.md) | quality attributes, ERD decisions, PK sources, prototype, accepted ADRs |
| 4 | [`docs/product/prd.md`](./docs/product/prd.md) & [`docs/product/srs.md`](./docs/product/srs.md) | MVP product scope, verifiable target requirements, glossary |
| 5 | [`docs/architecture.md`](./docs/architecture.md) & `docs/sections/<section>/architecture.md` | system and section structure |
| 6 | `docs/sections/<section>/<section>_todo.md` | active step plan, open questions, recent handoff |

- **Verify tickets against code:** Jira/Confluence decide **intent and scope**, not live file layouts. Always verify technical details against `src/`, `backend/`, `contract/openapi.yaml`, and `backend/migrations/*.sql`; report mismatches instead of blindly overwriting code.
- **Conflicts:** newer decisions win (`prd.md` v1.1 and `srs.md` supersede October Confluence pages containing maps, make-up classes, and Next.js). Report every conflict to the user; never resolve silently.
- **Atlassian MCP:** read Jira/Confluence via MCP when connected; otherwise ask the user to paste the ticket. Never guess acceptance criteria. Never mutate Jira or Confluence unless asked in this conversation (draft text for the user instead).

## Exists vs planned

**Exists** (auth, plan, and admin XLSX/PDF import call Fastify when `EXPO_PUBLIC_API_URL` is set; other domains run on mocks):
- **Frontend:** role-based routing, onboarding/auth/group-choice screens, persistent offline session (`expo-secure-store` / `localStorage`), shared `http-client.ts`, `theme.ts` + UI primitives + 4 screen states (`SCRUM-59`), offline plan repository & cache (`SCRUM-87`), `.ics` export (`SCRUM-61`), admin XLSX/PDF import (`SCRUM-93`, `SCRUM-100`), PoC role screens on mocks (`SCRUM-60`–`SCRUM-77`, `SCRUM-95`, `SCRUM-97`), Jest tests.
- **Backend:** Fastify v5 + PostgreSQL 17 + CI (`SCRUM-48`), accounts/sessions/e-mail codes/reset (`SCRUM-42`, `SCRUM-49`, `SCRUM-52`), default-deny authorization (`SCRUM-53`), starosta assignment (`SCRUM-55`), XLSX/XLS import (`SCRUM-90`), PDF import via `pdfplumber` (`SCRUM-99`), groups (`SCRUM-91`: `GET /groups`, `PUT /users/me/groups`), plans (`SCRUM-84`: `GET /plans/version`, `GET /plans/my`).

**Planned (does not exist yet):** group change requests & seat-capacity enforcement (`SCRUM-92`), lecturer plan (`SCRUM-85`) & change notices (`SCRUM-86`/`SCRUM-94`), room proposals backend, notification inbox/outbox worker, Expo Push delivery, local offline reminders, backend account deletion, and backend plan export. Do not search for, import, or describe them as existing.

> **Details:** read [`docs/project-status.md`](./docs/project-status.md) when checking module integration status or troubleshooting.

## Repository map

```text
src/            Expo app: app/ (routes only), components/ (ui/ primitives), constants/theme.ts,
                data/ (pure logic & mocks), hooks/, services/ (*-types.ts, *.ts, *-mock.ts, *-http.ts), state/
backend/        Fastify v5 API: src/ (accounts/, auth/, groups/, imports/, plans/, mail/, session/),
                migrations/ (0001..0010 .sql), scripts/ (migrate, reset, seed, seed-plan, seed-admin),
                pdf-reader/ (Python 3.13 pdfplumber CLI + tests), test/ (node:test), docker-compose.yml, README.md
contract/       openapi.yaml (OpenAPI 3.1 Plan API contract; auth/starosta endpoints live in backend/README.md)
scripts/        dev-all.mjs (npm run dev:all: DB + migrations + venv + API + Expo web)
.agents/        skills/ (4 Agent Skills), subagents/ (4 canonical reviewers), hooks/session-start.mjs
.claude/        settings.json (secret/push guardrails, SessionStart hook), agents/ adapters; root CLAUDE.md
.gemini/        settings.json (v2 context/tool config); root .geminiignore (secret guardrails) & GEMINI.md
.github/        workflows/ci.yml, pr-guide.yml, copilot-instructions.md
docs/           product/ (prd.md, srs.md), decisions.md, project-status.md, architecture.md, workflow-templates.md,
                database/ (AGENTS.md, CLAUDE.md, schema-details.md, ERD), sections/<section>/ (AGENTS.md, architecture.md, *_todo.md, history.md)
SETUP.md        Polish local setup guide
```

Frontend (`src/`) and backend (`backend/`) are separate npm packages and never import from each other. Root lint, typecheck, and Jest ignore `backend/` and `spikes/`.

## Commands & Definition of done

Uses `npm` (`package-lock.json`). Add frontend deps with `npx expo install <pkg>` (never `npm install <pkg>`); add backend deps with `npm install <package>` inside `backend/`. Run full local stack with `npm run dev:all`. Full script list: [`README.md`](./README.md) and [`backend/README.md`](./backend/README.md).

**Frontend DoD (from repo root):**
```sh
npx expo lint
npx tsc --noEmit
npm test
```

**Backend DoD (with PostgreSQL running & `TEST_DATABASE_URL` set for `test`):**
```sh
npm --prefix backend run lint
npm --prefix backend run typecheck
npm --prefix backend test
```
*(When changing `backend/pdf-reader/`, also run `unittest discover -s backend/pdf-reader/tests`.)* Report exact command outputs; if any check is skipped, state which and why.

## Session workflow

One conversation implements one step of one section todo file (one Jira ticket). Start a new conversation for a new feature.

1. **Locate work:** get the Jira key (`SCRUM-N`), read the ticket/epic, and map it to a section below.
2. **Load minimal context:** read `docs/sections/<section>/AGENTS.md`, its `architecture.md`, and the active sections (`## Current state`, active `## Steps`, `## Open questions`) of `<section>_todo.md`. Do **not** load `history.md` unless investigating past decisions or regressions.
3. **Bootstrap if missing:** create `<section>_todo.md` from [`docs/workflow-templates.md`](./docs/workflow-templates.md) without writing production code.
4. **Pick step & branch:** pick the named or first unblocked step; work on `<type>/SCRUM-N-short-name` (`feat`, `bugfix`, `chore`, `spike`) from up-to-date `main`. Never work on `main` directly.
5. **Implement & verify:** touch only the step's files, add tests alongside code, and run the DoD + section checks. If scope grows, stop and propose splitting in the todo file.
6. **Hand off:** tick the step, add a concise handoff entry, update `## Current state` (archiving merged tickets to `history.md` when `<section>_todo.md` grows beyond ~15 KB), and propose the commit (or PR when all steps of the ticket are done; templates in [`docs/workflow-templates.md`](./docs/workflow-templates.md)).

## Non-negotiable rules

1. **One API client layer.** Screens, components, and `src/state/` never call `fetch` or mocks directly. Each domain has `src/services/<domain>-types.ts`, one entry point `<domain>.ts`, `<domain>-mock.ts`, and `<domain>-http.ts` via `http-client.ts`.
2. **The contract is shared.** `contract/openapi.yaml` (Plan API) and `backend/README.md` (auth/starosta) change together with endpoints, frontend `*-types.ts`, and a team note.
3. **Offline-first.** Plan screens and reminders read from device storage without a network. Network/server errors show stored data with a stale notice, never an empty screen.
4. **The server decides permissions.** Frontend guards (`src/state/home-route.ts`) are navigation only. Every backend route declares `config.access` with default deny and checks role + ownership server-side.
5. **Secrets stay out of the repo.** Tokens go to `expo-secure-store` (`localStorage` on web); `.env` files/keys/tokens are never read, printed, or committed. Demo passwords have no hardcoded defaults (`db:seed` refuses `NODE_ENV=production` and reads `SEED_DEMO_PASSWORD`; production uses `seed:admin`).
6. **Polish UI, English code.** All user-facing copy (titles, buttons, labels, empty/error/notification texts) is Polish. Files, folders, routes, identifiers, string-literal ids (`'room'`, `'occurrence'`, `'lecture'`), comments, docs, and commits are English (`starosta` stays untranslated). Map ids to Polish labels in one place (like `ClassKindLabels` in `theme.ts`). Parentheses in route folders are only for Expo Router layout groups (e.g. `lecturer/(tabs)/`).
7. **Theme tokens only.** Colors, spacing, radius, and typography come exclusively from `src/constants/theme.ts`; light and dark modes (WCAG 2.1 AA) both work. Mobile-first (`375 px`), web usable (`*.web.tsx` when web differs).
8. **React Compiler & typed routes are on (`app.json`).** Derive state during render, never call `setState` synchronously in `useEffect`, never mutate props or state.
9. **Routes only in `src/app/`.** Components, hooks, services, state, and data live outside it.
10. **Continuous Native Generation.** Never create or edit `ios/` or `android/`; configure native behavior in `app.json` and config plugins. Native modules require a dev build, not Expo Go.
11. **Prefer Expo modules** over third-party libraries; add frontend packages only via `npx expo install`.
12. **Rationale goes to docs, not code comments** (`docs/sections/<section>/architecture.md` or `docs/decisions.md`).

## Expo has changed: verify versioned docs

Before writing Expo, EAS, or React Native API code: check `expo` major version in `package.json` → fetch `https://docs.expo.dev/versions/v<major>.0.0/` (or start from https://docs.expo.dev/llms.txt). Routing: https://docs.expo.dev/router/introduction.md · EAS: `npx eas-cli@latest <command>` (https://docs.expo.dev/eas/index.md).

## Tests

- Frontend: Jest + `jest-expo` in `__tests__/` next to the code (`<module>.test.ts(x)`). **No comments and no docstrings in Jest tests**; test names describe behavior. Keep logic in pure functions (`src/data/`, `src/state/*.ts`).
- Backend: `node:test` + `app.inject()` in `backend/test/`, covering `400`/`401`/`403` (forbidden roles + foreign resources)/`409`.

## Git

Agents never commit, push, merge, or open a PR on their own — propose exact `git add <specific files>` + `git commit -m "..."` commands (never `git add -A` or `git add .`) and one sentence on the commit type. Only an explicit request in the current conversation overrides this, for that action only.

- **Commit format:** `SCRUM-N <type>: <description>` (`feat`, `fix`, `refactor`, `test`, `chore`, `docs`; English, lowercase, imperative; drop ticket key if none).
- **Branches:** `<type>/SCRUM-N-short-name` from `main` (one branch per ticket). Never `git push --force` to `main` or rewrite pushed history. PR template: [`docs/workflow-templates.md`](./docs/workflow-templates.md).

## Sections

| Section | Jira epics & key tickets | Requirements / scope | Folder |
|---|---|---|---|
| App shell & UI | `SCRUM-34`, `SCRUM-58` (done: `SCRUM-37`, `38`, `59`) | `NF-06`, shared UI primitives, 4 states | `docs/sections/app-shell/` |
| Accounts & roles | `SCRUM-36` (done: `SCRUM-41`–`44`, `49`, `52`–`55`, `75`) | `KON-01`–`04`, `R2`, `R3` | `docs/sections/accounts/` |
| Plan import | `SCRUM-35`, `SCRUM-89` (done: `SCRUM-39`, `40`, `80`, `81`, `90`, `93`, `99`, `100`) | `IMP-01`–`03` (XLSX/PDF import) | `docs/sections/plan-import/` |
| Schedule | `SCRUM-58`, `SCRUM-82`, `SCRUM-89` (done: `SCRUM-60`–`63`, `72`, `84`, `87`, `91`, `95`, `97`) | `GRP-01`, `PLN-01`–`02`, `OFF-01`, `EKS-01` | `docs/sections/schedule/` |
| Changes & notifications | `SCRUM-58` (mock UI done: `SCRUM-64`–`76`; backend planned: `SCRUM-86`, `94`) | `ZMN-01`–`02`, `POW-01`–`02`, `R1`, `R4` | `docs/sections/changes-notifications/` |
| Contract & integration | `SCRUM-45`, `SCRUM-82` (done: `SCRUM-46`–`51`, `56`, `83`) | OpenAPI 3.1, HTTP client, CI, integration | `docs/sections/contract-integration/` |
