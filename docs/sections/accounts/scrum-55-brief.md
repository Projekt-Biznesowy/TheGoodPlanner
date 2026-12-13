# SCRUM-55 brief: admin assigns and revokes the starosta role (backend) *(Historical — completed)*

> [!NOTE]
> **Historical brief (completed & merged on `main`):** `SCRUM-55` (`0010_starosta_assignment_scope.sql` and `GET/POST/DELETE /admin/starostas`) is already implemented. For the live technical reference, see [`starosta-endpoints.md`](./starosta-endpoints.md) and [`backend/README.md`](../../../backend/README.md).

Written 2026-12-06 for the agents who implement SCRUM-55. Read it after the section `AGENTS.md`, `architecture.md`, `permissions.md` and `accounts_todo.md`. The Jira ticket wins over this file; report any conflict to the user.

## The ticket

Story under epic SCRUM-36, due 2026-12-09, depends on SCRUM-49 (schema) and SCRUM-53 (permission module), ROADMAP K2 and J5.

> As an admin, I want to give the starosta role to a student of a group and take it back, so that each group has a moderator and a removed starosta loses the rights at once.

Endpoints to list starostas, assign the role to a verified student with a group scope and `assigned_by`, and revoke it (`active = false`). The app's admin panel connects to them in a later ticket (C6), not here.

Acceptance criteria:

1. An admin assigns the starosta role to a verified student for group GL1: the student gets starosta rights for GL1 only.
2. A student or a lecturer calls the assign endpoint: 403.
3. A revoked starosta calls a starosta action with their current token: 403.
4. A read assignment shows who assigned it and when.

## Before and after

Before: the backend knows the starosta role only as data. `role_assignment` rows exist (schema from SCRUM-42/49), `effectiveRole` turns an active row into the `starosta` role on every request, and `can` has the `assign-starosta` action (admin only). Nobody can create or end a row except by SQL or `db:seed`. The admin panel in the app grants and revokes on an in-memory mock (SCRUM-75).

After: an admin calls the API to list, assign and revoke; the write records `assigned_by`; revoking takes effect on the next request of the revoked user, without signing them out; the starosta's group scope reaches `can` through `callerFacts`, so ownership rules for starosta actions work for real. The app still runs on the mock.

## What already exists (use it, do not rebuild it)

- `backend/migrations/0002_accounts.sql`: `role_assignment (id, user_id, role IN ('starosta','admin'), scope text, assigned_by, active, created_at)`, unique active `(user_id, role, scope)`. `app_user.email_verified_at` (renamed in 0004), `base_role` student or lecturer.
- `backend/migrations/0005`/`0006`: `cohort`, `student_group (id, cohort_id, code, kind)`, `group_membership`.
- `backend/src/accounts/effective-role.ts`: admin, then starosta, then the base role.
- `backend/src/accounts/accounts-repo.ts`: principal lookup joins active assignments (roles only, no scope yet).
- `backend/src/auth/permissions.ts`: `assign-starosta` is `adminOnly`; `caller.scopeGroupIds` and `scopeCohortIds` drive starosta ownership.
- `backend/src/auth/guard.ts` and `app.ts`: routes declare `access`; `callerFacts` is an optional loader, today it returns `{}`, so every `allow-if-owner` cell denies.
- `docs/sections/accounts/permissions.md`: the `assign-starosta` row and its extra rule, "the target's verified base role is `student`, otherwise a 4xx that is not 403; the write records `assigned_by = caller.userId`".
- Frontend contract to aim at (not to change here): `src/services/role-assignments-types.ts` with `listStarostas`, `assign({ deanGroup, email })`, `revoke(deanGroup)`, and the refusal rules in `src/data/role-assignments.ts`.

## Decisions (made by the user on 2026-12-06)

1. **Scope is a group id with a foreign key.** A starosta assignment points to `student_group.id` (uuid, FK). Text codes like `GL1` repeat across cohorts. Admin rows keep no group. The old free-text `scope` must not stay as a second source of truth.
2. **One active starosta per group and one group per starosta, enforced by the database**: two partial unique indexes on active starosta rows. The API maps a violation to 409 with a stable error id.
3. **Requests follow the app contract**: assign takes `{ email, deanGroup }`, revoke takes the dean group; the server resolves them to ids. A dean group code that matches several cohorts' groups is a 4xx with its own error id, never a silent pick. Differences from `src/services/role-assignments-types.ts` go to the contract note in `architecture.md`.
4. **Revocation history**: add `revoked_by` and `revoked_at`, set together with `active = false` (a CHECK keeps them consistent).
5. **No group membership required**: a verified student and an existing group are enough. Requiring a `group_membership` row is an open question for when group choice has a backend.
~~6. **Migration number `0008`**, because SCRUM-52 (not merged yet) owns `0007`.~~ (2026-12-08: renumbered `0010`, because `main` took `0008` and `0009`.)

## Rules that are easy to break

- Authorization comes from the route declaration `{ action: 'assign-starosta' }` or the admin role list and the guard, never from an `if` inside the handler. Every endpoint gets a test for an allowed role and a forbidden one (403), as the section checks require.
- A target that is not a verified student (lecturer, unverified, unknown e-mail, unknown group) answers 4xx other than 403, with a stable error id. 403 means "you, the caller, may not".
- `assigned_by` comes from the session principal, never from the request body.
- Revoke sets `active = false`; it never deletes the row. Do not revoke sessions: the role is read on each request, which is exactly AC3.
- AC3 needs a starosta action to call. No domain starosta endpoint exists yet; prove it with a test-only route, as SCRUM-53 did, plus a real `callerFacts` loader that reads active starosta scopes.
- Admin assignments are not touched by these endpoints (assumption 8: no "assign admin" action).
- Every new migration changes the expected lists in `db-scripts.test.ts` and the rollback count in `accounts-schema.test.ts`.

## Branch and merge order

- SCRUM-53 is merged to `main` (PR #30). SCRUM-52 is not: its branch adds `0007_email_verification_live_code.sql` and touches `accounts-repo.ts`, `app.ts` and the docs.
- Branch `feat/SCRUM-55-starosta-endpoints` (from `origin/main` at `fd5fb69`). Expect conflicts with SCRUM-52 only in the migration lists of `db-scripts.test.ts` and `accounts-schema.test.ts` and in the docs.

## Steps

The steps are in `accounts_todo.md` under SCRUM-55. Definition of done for each step: `npm --prefix backend run lint`, `typecheck` and `test` with PostgreSQL running (baseline on 2026-12-06: 478 tests pass). The final review before the pull request checks security first, then performance (query count per request, indexes used by the new lookups), then correctness.
