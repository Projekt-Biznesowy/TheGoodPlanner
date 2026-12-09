# AGENTS.md

Every rule that can break the project is stated here. The section files in `docs/sections/<section>/AGENTS.md` add detail for one area of work and never relax a rule from this file.

## Project

TheGoodPlanner is a mobile-first class schedule app for Politechnika Krakowska (PK), built with Expo (React Native, Expo Router) for Android, iOS and web.

- MVP roles: student, lecturer, starosta (a student with group-moderation rights, assigned by the admin), admin. Role ids in code are `student`, `lecturer`, `starosta`, `admin` (`src/services/auth-types.ts`); `starosta` stays untranslated because it is the team's domain term in Jira, Confluence and the ROADMAP. Do not rename role ids without changing the contract.
- MVP flow: the admin imports a PK XLSX plan once per semester → students pick their groups once → each user gets a plan built from their groups → a lecturer submits a change notice → the system applies it to the plan and notifies affected users.
- Offline-first: the user's plan and upcoming-class reminders work from device storage. Change notifications are online only.
- Out of MVP: campus maps, locations, commute routes, make-up class requests, Google Calendar sync, plan formats other than PK XLSX (unless the OCR spike, SCRUM-40, recommends otherwise and the team accepts it).

## Sources of truth and their priority

The team plans in Jira and records decisions in Confluence. Read them before the repository docs.

| Priority | Source | What it decides |
|---|---|---|
| 1 | Jira ticket in project `SCRUM` (https://projektbiznesowy.atlassian.net/jira/software/projects/SCRUM/boards/1) | scope, acceptance criteria, timebox, dependencies of the current work |
| 2 | Its parent epic in Jira | what is in and out of scope for the whole area |
| 3 | Confluence space `PB`, folder Docs (https://projektbiznesowy.atlassian.net/wiki/spaces/PB/folder/12353537) and meeting notes | team decisions: quality attributes, data model (ERD), PK timetable sources, prototype |
| 4 | `ROADMAP.md` | MVP scope and ownership |
| 5 | `docs/architecture.md` and `docs/sections/<section>/architecture.md` | how the code is structured to satisfy the above |
| 6 | `docs/sections/<section>/<section>_todo.md` | the step plan and handoff notes for one section |

- When two sources conflict, the newer decision wins: the ROADMAP (MVP scope) supersedes the October Confluence pages on architecture, technologies and requirements, which still contain maps, make-up classes and a Next.js stack. Report every conflict you find to the user; never resolve it silently.
- Read Jira and Confluence through the Atlassian MCP tools when they are connected. Without them, ask the user to paste the ticket. Never guess acceptance criteria.
- Do not change Jira (status, fields, comments) or Confluence pages unless the user asks in this conversation. When work produces text that belongs there (spike findings, a decision), draft it and hand it to the user.

## Exists vs planned

Exists (auth and plan switch between the mock and the Fastify backend via `EXPO_PUBLIC_API_URL`, and admin XLSX import calls the backend; all other domains still run on mock data):

- Expo app with role-based routing: `src/app/` has a folder per role, `student/`, `lecturer/`, `starosta/` and `admin/`, plus `sign-up.tsx`, `verify-email.tsx` and `group-choice.tsx`, guarded by `<Stack.Protected>` with the access matrix in `src/state/home-route.ts` (SCRUM-44, SCRUM-54).
- Login, domain-derived sign-up, 6-digit e-mail verification, 6-digit password reset confirmation and one-time group choice screens (SCRUM-43, SCRUM-54, SCRUM-56), with in-memory pending-verification password handling (`src/state/pending-verification.ts`) and typed error states.
- Persistent session in secure storage (`expo-secure-store`, `localStorage` on web) that restores offline, revalidates via `"who am I"` (`getCurrentUser`) when back online (preserving the restored session on `network-error`/`server-error`), and signs out safely on 401 (`unauthorized`) while keeping the stored plan (SCRUM-44, SCRUM-54, SCRUM-56).
- Shared HTTP client `src/services/http-client.ts` (reads `EXPO_PUBLIC_API_URL`, attaches bearer tokens, enforces HTTPS for credentials in production with `redirect: 'error'`, sends `Content-Type: application/json` only with a JSON body, handles `204`/`304`, `Retry-After`, `ETag`/`X-Plan-Version`/`X-Plan-Hash`, timeouts, and `onUnauthorized`, returning typed `HttpResult<T>` without throwing) and HTTP auth client `src/services/auth-http.ts` (SCRUM-56, SCRUM-87).
- Auth client contract `src/services/auth-types.ts` (including `AuthTransportError` and `SignOutResult`), the only entry point `src/services/auth.ts` (switching in one line between `src/services/auth-mock.ts` when `EXPO_PUBLIC_API_URL` is unset/blank and `src/services/auth-http.ts` when configured, with mock-only demo gate `isDemoSignInAvailable`). Note: `saveGroupChoice` continues to persist locally until C6 groups integration.
- Shared theme `src/constants/theme.ts` and UI primitives `src/components/ui/` taken from the Figma prototype (SCRUM-37).
- PoC screens on mock data: group change requests, starosta panel, plan browser, lecturer change notice form, and admin panel (SCRUM-38, SCRUM-60–SCRUM-63, SCRUM-72).
- Plan repository, API client and offline device cache (`SCRUM-87`): `PlanRepositoryProvider` (`src/state/plan-repository.tsx`, pure lifecycle `src/state/plan-repository-lifecycle.ts`), OpenAPI-aligned contract `src/services/plan-types.ts`, mapper and personalization overlay `src/data/plan-mapper.ts`, single entrypoint `src/services/plan.ts` switching in one line between `src/services/plan-mock.ts` and `src/services/plan-http.ts` via `EXPO_PUBLIC_API_URL` (using shared `src/services/http-client.ts` with `304 Not Modified` and `X-Plan-Version` support), and versioned per-user offline cache (`src/services/plan-cache.ts` on `expo-file-system` `File`/`Directory`/`Paths.document` for native and `src/services/plan-cache.web.ts` on `localStorage` for web, separate from `SCRUM-39`'s `src/services/plan-storage.ts`). Student and lecturer plan screens, pull-to-refresh, `OfflineBanner` (`lastSyncedAt` + `version-mismatch` stale state), `.ics` export, and permanent account deletion cache cleanup all read from `usePlanRepository()`; without `EXPO_PUBLIC_API_URL`, the app still runs on the mock.
- Jest unit tests (`jest-expo`) next to the code in `__tests__/` folders.
- Backend skeleton in `backend/` (Node 24, TypeScript, Fastify v5, PostgreSQL 17 in Docker Compose, `node-pg-migrate` `.sql` migrations, `GET /health`, `node:test` unit and integration tests) and GitHub Actions CI in `.github/workflows/ci.yml` (SCRUM-48).
- Backend accounts (SCRUM-42, SCRUM-49): `POST /auth/sign-up`, `POST /auth/sign-in`, `GET /auth/me`, sign-out of one or all sessions (by the user or by an admin), server-side sessions in PostgreSQL (`session` with 32-byte SHA-256 `token_hash`), argon2id password hashing, sign-in attempt limit, route guard with default deny, 5-table accounts schema (`app_user` with `email_verified_at` and lowercase e-mail check, `role_assignment`, `session`, `email_domain_role` seeded with `student.pk.edu.pl`, `doktorant.pk.edu.pl`, `pk.edu.pl` and connected to sign-up/sign-in/`seed:admin`, and `email_verification` table schema), first-admin seed script (`seed:admin`), dev/test demo seed (`db:seed` using `SEED_DEMO_PASSWORD`, blocked when `NODE_ENV=production`), and PostgreSQL integration tests (plus `db:reset` + `db:seed` smoke test in CI). What does not work yet is listed in `backend/README.md`.
- Backend authorization (SCRUM-53): the pure `can` module `backend/src/auth/permissions.ts` with the 15-action by 4-role matrix, a guard that checks role, action and ownership with default deny (routes declare `'public'`, a role list or `{ action, resource }`), security headers on every response, CORS limited to `CORS_ORIGINS`, log redaction of secrets. Proved with test-only routes, since no class endpoints exist yet. The matrix is in `docs/sections/accounts/permissions.md`, the threat table in `docs/sections/accounts/security.md`.
- Backend starosta assignment (SCRUM-55): `GET /admin/starostas`, `POST /admin/starostas` and `DELETE /admin/starostas/:deanGroup` (admin only, action `assign-starosta`), a starosta assignment scoped to one dean group (`role_assignment.student_group_id`, migration `0010`) with `assigned_by`, `revoked_by` and `revoked_at`, one active starosta per group and one group per starosta enforced by unique indexes, and a caller-facts loader that gives a starosta the group scope for `allow-if-owner` checks. Revocation applies on the next request without signing the user out. The app still runs on its mock; the differences from `src/services/role-assignments-types.ts` are in the contract note in `docs/sections/accounts/architecture.md`.
- Backend e-mail verification and password reset (SCRUM-52): `POST /auth/verify-email`, `/auth/resend-code`, `/auth/password-reset/request` and `/auth/password-reset/confirm`, and sign-up that mails a 6-digit code (HMAC-SHA-256 hashed with `CODE_HMAC_KEY`, 15 minutes, 5 attempts, single use). Mail goes only through SMTP (`SMTP_URL`, `MAIL_FROM`); development uses the Mailpit container from Docker Compose (inbox on `127.0.0.1:54332`). Resend, daily, per-IP and sign-in attempt limits (in memory), a reset revokes every session and verifies the account. Differences from `src/services/auth-types.ts` are in the contract note in `docs/sections/accounts/architecture.md`.
- Backend XLSX plan import (SCRUM-90): `POST /imports/xlsx` (admin-only via `import-plan`, 10 MB multipart limit, extension + ZIP/OLE2 magic-byte validation) parses PK INF (`.xlsx`) and MAT (`.xls`) timetables per cohort offer band (`backend/src/imports/plan-parser.ts`), generates semester `class_occurrence` rows with recurrence/holiday handling, and persists `plan_import`, `student_group`, `subject`, `room`, `lecturer`, `class_series`, and `class_occurrence` (`backend/src/imports/import-repo.ts`). A second import replaces `class_series` for that cohort while keeping `student_group` and `group_membership`; files with 0 valid entries record `status: 'ERROR'` without deleting the existing plan.
- Backend PDF plan import (SCRUM-99): `POST /imports/pdf` (admin-only via `import-plan`, `layout` `grid` for the IMF weekly grid or `cards` for 1–7 FK Planer day files read as one plan, 10 MB and `%PDF` checks per file) runs the pdfplumber reader in `backend/pdf-reader/` (Python 3.13 venv, `PDF_READER_PYTHON`, `PDF_READER_TIMEOUT_MS`) through `backend/src/imports/pdf-reader-runner.ts`, maps its output to the XLSX parse result and saves it through the same import transaction; scans, wrong layouts and reader timeouts are `422` with the plan unchanged, and CI installs the venv and runs the reader tests.
- Backend groups (SCRUM-91): `GET /groups` (all signed-in roles; optional `cohortId`, `kind`, and `parentGroupId` filters with fallback to the caller's `group_membership` cohort, returning `GroupInfo[]` with Polish `name`, `parentGroupId`/`parentCode`, live `size`, and `capacity: null, full: false`) and `PUT /users/me/groups` (`student` and `starosta` only; transactional one-time save locking `app_user FOR UPDATE` and verifying `choose-own-groups` via `can`, inserting `group_membership` rows, returning `{ choice, planVersion, planHash }` with `cohort.plan_hash ?? 'sha256:empty'`, `409 already-chosen` on repeat save, and `400 invalid-input` on cohort/kind/non-null-parent mismatches) in `backend/src/groups/` (wired via optional `AppDeps.groups` in `backend/src/app.ts`).
- Admin import screen on the backend (SCRUM-93): `src/app/admin/import.tsx` (`src/hooks/use-plan-import.ts`, `src/services/plan-import.ts`, `src/services/plan-import-http.ts`, `src/data/import-file.ts`, `src/data/import-report.ts`) validates `.xlsx`/`.xls` and 10 MB locally, uploads `multipart/form-data` to `POST ${EXPO_PUBLIC_API_URL}/imports/xlsx` for `EXPO_PUBLIC_DEFAULT_COHORT_ID` with Bearer auth, live upload/processing progress, cancellation, `401` session handling, retryable Polish `ErrorState` errors, and backend per-row report rendering (`poprawnych` / `błędów` / `ostrzeżeń`, `v{planVersion}`, `BŁĘDY W PLIKU`, `OSTRZEŻENIA`). SCRUM-100 adds a PDF option to the same screen: a format choice (Excel, PDF grid IMF, PDF cards FK Planer), local `.pdf` validation (10 MB per file, 1 file for the grid, up to 7 for cards, duplicates skipped by name and size), one `multipart/form-data` upload to `POST ${EXPO_PUBLIC_API_URL}/imports/pdf` (`src/data/import-source.ts`, `importPlanPdf` in `src/services/plan-import-http.ts`, 180 s timeout) and, when `EXPO_PUBLIC_API_URL` is blank, `src/services/plan-import-mock.ts` selected by `isMockPlanImport()` in `src/services/plan-import.ts` (PDF succeeds on mock data, XLSX returns `api-not-configured`). Legacy `src/data/plan-parser.ts`, `src/services/plan-storage.ts`, and root `xlsx@^0.18.5` remain untouched until follow-up cleanup after C3.

Planned, does not exist yet: the remaining domain endpoints (schedule, group change requests/capacity enforcement, change notices, notifications), offline storage sync, push notifications, plan export from the backend (the app's own `.ics` export exists, SCRUM-61). Do not search for them, import them or describe them as existing. Their status is in Jira and in the section todo files.


## Repository map

```
src/
  app/          Expo Router routes only; every file is a screen, _layout.tsx defines navigators
  components/   shared components; ui/ holds the primitives from the Figma "Elementy UI" board
  constants/    theme.ts: Colors, Spacing, Radius, Fonts/Type tokens
  data/         pure domain logic and mock data (validation rules, groups, schedule changes)
  hooks/        React hooks (theme, color scheme, request state)
  services/     the API client layer: contracts (*-types.ts), entry points, mocks, device storage
  state/        React context providers and pure state logic (session, schedule, theme preference)
backend/
  src/          Fastify v5 app, env/config validation, pg pool, server entrypoint;
                accounts/ (sign-up, sign-in, sign-out, e-mail codes, password reset), auth/ (route guard, permission matrix),
                groups/ (GET /groups and PUT /users/me/groups routes, pure group rules, PostgreSQL groups repository),
                imports/ (admin-only INF/MAT XLSX plan parser, transactional plan import repository, POST /imports/xlsx),
                mail/ (Mailer, SMTP transport, code e-mail text), session/ (session store)
  migrations/   numbered .sql migrations applied by node-pg-migrate
  scripts/      db:migrate, db:reset, db:seed, seed:admin runners
  pdf-reader/   Python 3.13 pdfplumber CLI (read_pdf.py, grid and card readers) run by POST /imports/pdf;
                pinned requirements.txt, unittest tests with PDF fixtures, local .venv (gitignored)
  test/         unit and PostgreSQL integration tests (node:test)
  docker-compose.yml  local PostgreSQL 17 (127.0.0.1:54330) and Mailpit dev inbox (SMTP 127.0.0.1:54331, web 127.0.0.1:54332)
  README.md     setup, env vars, and backend workflow
scripts/
  dev-all.mjs   npm run dev:all: database, migrations, reader venv, backend and Expo web together
contract/
  openapi.yaml  OpenAPI 3.1 API contract with example payloads (SCRUM-83)
.github/
  workflows/ci.yml    GitHub Actions CI for app and backend
assets/         images, icons, fonts
docs/
  architecture.md        system overview across sections
  sections/<section>/    AGENTS.md (section workflow), architecture.md, <section>_todo.md
ROADMAP.md      MVP scope and ownership
SETUP.md        setup guide in Polish
```

Frontend (`src/`) and backend (`backend/`) are separate npm packages and never import from each other. Root lint, typecheck and Jest ignore `backend/` and `spikes/`.

## Commands

This project uses npm (`package-lock.json`).

Frontend (from repository root):

| Goal | Command |
|---|---|
| install | `npm install` (after a `package-lock.json` change) |
| add a package | `npx expo install <package>`, never `npm install <package>`: it resolves SDK-compatible versions |
| dev server | `npx expo start` (`--tunnel` when campus Wi-Fi blocks local traffic) |
| lint | `npx expo lint` |
| typecheck | `npx tsc --noEmit` |
| unit tests | `npm test` |
| diagnose dependencies | `npx expo-doctor`, `npx expo install --fix` |
Backend (inside `backend/`, or with `npm --prefix backend ...` from root; see `backend/README.md`):

| Goal | Command |
|---|---|
| install | `npm --prefix backend install` |
| add a package | `npm install <package>` inside `backend/`, not `npx expo install` |
| start local PostgreSQL and Mailpit | `docker compose -f backend/docker-compose.yml up -d --wait` |
| dev server | `npm --prefix backend run dev` (or `npm --prefix backend run start`) |
| apply migrations | `npm --prefix backend run db:migrate` |
| reset local database | `npm --prefix backend run db:reset` (refuses `NODE_ENV=production`) |
| seed database | `npm --prefix backend run db:seed` (needs `SEED_DEMO_PASSWORD`; refuses `NODE_ENV=production`) |
| seed the first admin | `npm --prefix backend run seed:admin` (needs `ADMIN_EMAIL` and `ADMIN_PASSWORD`) |
| lint | `npm --prefix backend run lint` |
| typecheck | `npm --prefix backend run typecheck` |
| unit & DB tests | `npm --prefix backend test` (requires `TEST_DATABASE_URL` pointing to a separate database) |

## Definition of done

A frontend change is done when all three pass:

```
npx expo lint
npx tsc --noEmit
npm test
```

A backend change is done when all three pass (with PostgreSQL running for `test`):

```
npm --prefix backend run lint
npm --prefix backend run typecheck
npm --prefix backend test
```

A section can add checks (backend tests, a spike's results table); its `AGENTS.md` lists them. Report the output; if a check was skipped, say which and why.

## Session workflow

One conversation implements one step of one section todo file, and one step belongs to one Jira ticket. A new feature starts a new conversation.

1. **Locate the work.** Get the Jira key (SCRUM-N) from the user or from the todo file. Read the ticket and its epic. Map it to a section with the table under "Sections". If no section fits, say so and propose a new one before doing anything else.
2. **Load context.** Read `docs/sections/<section>/AGENTS.md`, its `architecture.md` and `<section>_todo.md`.
3. **Bootstrap when the todo file is missing.** The first conversation of a section creates `<section>_todo.md` in the format below, from the Jira epic, its tickets, the relevant Confluence pages and the section architecture. It writes no production code. It ends with a commit proposal for the todo file.
4. **Pick the step.** Take the step the user names, or the first unchecked step whose dependencies are done. If it depends on an unchecked step or an open question, stop and say which.
5. **Branch.** Work on `<type>/SCRUM-N-short-name` (`feat`, `bugfix`, `chore`, `spike`), created from an up-to-date `main`. Never work on `main` directly.
6. **Implement only the step.** Touch only the files the step lists. Write tests together with the code. If the step turns out larger than planned, stop and propose splitting it in the todo file.
7. **Verify.** Run the definition of done and the section's own checks.
8. **Hand off.** Tick the step in the todo file, add a handoff entry (what was done, what the next conversation must know, what is fragile) and update "Current state". Then propose the commit.
9. **Close the ticket.** When every step of a ticket is ticked, propose the pull request (see "Git"). Draft the Jira comment or spike findings if the ticket asks for them.

## Todo file format (`docs/sections/<section>/<section>_todo.md`)

```markdown
# <section> todo

Epic: SCRUM-N <title> · Created YYYY-MM-DD by the bootstrap conversation.
Sources: <Jira keys>, <Confluence page titles>.

## Current state
Ticket in progress: SCRUM-N · Branch: feat/SCRUM-N-... · Next step: SCRUM-N.2

## Steps
### SCRUM-N <ticket title>
- [ ] SCRUM-N.1 <one deliverable>
  - Files: <paths it creates or changes>
  - Done when: <a check that can be verified in a minute: a test, a screen state, a command output>
  - Depends on: <step ids or "none">

## Open questions
- [ ] <question> (who decides, where it is tracked: Jira key or Confluence page)

## Handoff log
### YYYY-MM-DD · SCRUM-N.1
- Done: ...
- Next conversation needs to know: ...
- Fragile / not covered: ...
```

- A step fits one conversation: one deliverable, usually one commit, at most a few files.
- Steps reference Jira acceptance criteria; they never invent scope the ticket does not contain. Work found along the way goes to "Open questions" as a proposed new ticket.
- Never delete a ticked step or a handoff entry. Strike outdated content through (`~~...~~`) with the date and the reason.

## Non-negotiable rules

1. **One API client layer.** Screens and state never call `fetch` or a mock directly. Each domain has a contract (`src/services/<domain>-types.ts`), one entry point (`src/services/<domain>.ts`) and a mock behind it, so the backend replaces the mock in one line, as `auth.ts` does.
2. **The contract is shared.** Once the Phase 0 contract exists, an endpoint or payload changes only together with the contract and a note to the team. The frontend contract types follow it.
3. **Offline-first.** Anything the plan screen or reminders need must be readable from device storage without a network. A network failure shows the stored data with a stale notice, never an empty screen.
4. **The server decides permissions.** Frontend guards (`src/state/home-route.ts`) are navigation only. Every protected backend action checks role and ownership with default deny.
5. **Secrets stay out of the repo.** Tokens go to `expo-secure-store`; `.env` is never read, printed or committed. Demo account passwords never have hardcoded defaults in backend code (`db:seed` is dev/test-only, refuses `NODE_ENV=production`, and reads `SEED_DEMO_PASSWORD` from the environment; `seed:admin` is used in production).
6. **Polish UI, English code.** All user-facing copy (titles, buttons, labels, empty, error and notification texts) is Polish. Everything else is English: file and folder names, route segments, identifiers, string-literal ids (`'room'`, `'occurrence'`, `'lecture'`), comments, docs and commits. When an id is shown to the user, map it to its Polish label in one place (as `ClassKindLabels` in `theme.ts` does), never use the Polish word as the id. Route folders are plain names (`student/`); parentheses are only for structural layout groups such as `lecturer/(tabs)/`.
7. **Theme tokens only.** Colors, spacing, radius and typography come from `src/constants/theme.ts`; light and dark mode both work. Mobile first, web usable; use `*.web.tsx` when web behavior differs.
8. **React Compiler and typed routes are on** (`app.json`). Write compiler-compatible code: derive state during render, never call `setState` synchronously in `useEffect`, never mutate props or state.
9. **Routes only in `src/app/`.** Components, hooks, services, state and data live outside it.
10. **Continuous Native Generation.** Never create or edit `ios/` or `android/`; configure native behavior in `app.json` and config plugins. A library with native code needs a development build, not Expo Go.
11. **Prefer Expo modules** over third-party libraries; add any dependency with `npx expo install`.
12. **Knowledge that code cannot show** (why a choice was made, measurements, rejected alternatives) goes to the section architecture doc or a Confluence decision page, not into code comments.

## Expo has changed: do not trust your training data

Before writing code that touches an Expo, EAS or React Native API:

1. Read the major version of `expo` in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`.
3. For anything else start from https://docs.expo.dev/llms.txt and follow its links. Never answer from memory.

Routing uses Expo Router (`Link`, `router`, `useLocalSearchParams` from `expo-router`; docs: https://docs.expo.dev/router/introduction.md). Builds and updates use EAS, run as `npx eas-cli@latest <command>` (docs: https://docs.expo.dev/eas/index.md).

## Tests

- Jest with `jest-expo`; tests live in `__tests__/` next to the code they test, named `<module>.test.ts(x)`.
- No comments and no docstrings in tests. The test name is a sentence describing behavior.
- Put logic in pure functions (`src/data/`, `src/state/*.ts`) so it can be tested without rendering.

## Git

Agents never commit, push, merge or open a pull request on their own. They propose the exact commands and the user runs them. An explicit request in the current conversation is the only exception, and it covers only what was asked.

- **Commit format:** `SCRUM-N <type>: <description>`, as in the history (`SCRUM-44 feat: wire persistent session, role guards, and starosta routes`). Types: `feat`, `fix`, `refactor`, `test`, `chore`, `docs`. The description is English, lowercase, imperative and factual. A change with no ticket drops the key (`docs: ...`).
- **Proposal shape:** `git add <specific files>` and `git commit -m "..."`, plus one sentence on why that type was chosen. Never `git add -A` or `git add .`.
- **Branches:** `<type>/SCRUM-N-short-name` from `main`; one branch per ticket.
- **Pull request:** proposed when every step of a ticket is done and the definition of done is green. Title: `SCRUM-N <type>: <ticket summary>`. Base: `main`. Body:

  ```markdown
  ## Summary
  <what changes for the user, 1–3 sentences>

  Jira: https://projektbiznesowy.atlassian.net/browse/SCRUM-N

  ## Changes
  - <one line per commit or area>

  ## How to test
  1. <steps on a phone or in the browser, with the demo account to use>

  ## Checklist
  - [ ] `npx expo lint`, `npx tsc --noEmit`, `npm test` pass
  - [ ] acceptance criteria from the ticket checked
  - [ ] light and dark mode checked
  - [ ] section todo file updated
  ```

- Never `git push --force` to `main`. Never rewrite pushed history.

## Sections

| Section | Jira | ROADMAP items | Folder |
|---|---|---|---|
| App shell and UI system | SCRUM-34 (done: SCRUM-37, SCRUM-38) | F1–F4, J1 | `docs/sections/app-shell/` |
| Accounts and roles | SCRUM-36 (SCRUM-41, SCRUM-42, SCRUM-52, SCRUM-53, SCRUM-55; done: SCRUM-43, SCRUM-44, SCRUM-54) | K1, K2, C2, J2, J5 (starosta assignment) | `docs/sections/accounts/` |
| Plan import | SCRUM-35 (SCRUM-39, SCRUM-40 OCR spike) | P1–P3, J5 (import) | `docs/sections/plan-import/` |
| Schedule: groups, main plan, offline | SCRUM-89 (done: SCRUM-91) | P4–P7, F5, C3, C4, J4 (groups) | `docs/sections/schedule/` |
| Changes and notifications | no epic yet | K3–K6, C5, J3, J4 (room proposals), J6 | `docs/sections/changes-notifications/` |
| Contract and integration | SCRUM-45 (done: SCRUM-48; decided: SCRUM-46) | Phase 0, C1, C6, integration and release | `docs/sections/contract-integration/` |

A section without an epic starts by proposing one to the user; the bootstrap conversation runs after the epic exists.
