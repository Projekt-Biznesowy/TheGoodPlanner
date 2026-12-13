# Accounts and roles: starosta role endpoints (SCRUM-55)

> Split from [`architecture.md`](./architecture.md) to keep each reference file under 24 KB.

## Starosta role endpoints (SCRUM-55)

An admin lists, assigns and revokes starostas through the API. The app still runs on its mock (SCRUM-75); C6 switches it. Decisions were made by the user on 2026-12-06 and are recorded in `scrum-55-brief.md`; the reasons are summarized here.

### Schema change (`backend/migrations/0010_starosta_assignment_scope.sql`)

- `role_assignment.student_group_id` (uuid, FK `student_group`, `ON DELETE RESTRICT`) replaces the text `scope`, which is dropped. Why: a dean group code such as `GL1` repeats in every cohort, so a text scope cannot say which group it means and the database cannot check it. A foreign key also makes deleting a group that still has a starosta row fail instead of leaving a dangling scope.
- CHECK `role_assignment_group_chk`: a `starosta` row has a group, an `admin` row has none.
- `revoked_by` (FK `app_user`, `ON DELETE RESTRICT`) and `revoked_at`. CHECK `role_assignment_revoked_chk`: both are NULL on an active row and both are set on an inactive one. Why: revoking keeps the row (`active = false`), so the history shows who ended a role and when, just as `assigned_by` and `created_at` show who gave it. `assigned_by` stays nullable, because `seed:admin` and `db:seed` have no assigner.
- The old unique index `role_assignment_active_key (user_id, role, scope)` is replaced by three partial unique indexes on active rows: `role_assignment_active_admin_key (user_id)` for admins, `role_assignment_active_starosta_user_key (user_id)` (one group per starosta) and `role_assignment_active_starosta_group_key (student_group_id)` (one starosta per group). Why in the database: two admins assigning at the same moment both pass any check in code; only a unique index makes one of them fail. Revoked rows are outside the indexes, so they block nothing. The same indexes serve the lookups by user and by group.
- Legacy rows on up: inactive rows are deleted (no truthful revoker exists for them); an active starosta row whose text scope matches exactly one `DEAN` group code gets that group, every other starosta row is deleted; among rows that would break the new uniqueness only the oldest is kept (it may delete more than needed, open question in the todo file; dev data only). Down writes the group code back into `scope` and restores the old index. Running down and up again deletes revoked rows, because up treats every inactive row as legacy.
- Down drops `revoked_by` and `revoked_at`, so down and then up again deletes every revoked row, including those revoked through the API. Down also turns `student_group_id` back into the code, so an active starosta of a code that another cohort got later is deleted by the next up. Accepted: down is a local rollback, and keeping the audit would need the columns down removes.
- ~~Number `0008`, because SCRUM-52 owns `0007`. A database that applied `0008` before `0007` arrives fails `checkOrder` and needs `db:reset`.~~ (2026-12-08: `main` took `0008` and `0009` first.)
- Number `0010`, because `main` has `0007` (SCRUM-52), `0008` (changes and notifications) and `0009` (semester calendar). A local database that applied the old `0008_starosta_assignment_scope` fails `checkOrder` and needs `db:reset`.
- `db:seed` creates the demo dean group `GL1` (WIiM, Informatyka, cohort 2026/2027 semester 3, the same keys as `db:seed-plan`) and makes `starosta.demo@student.pk.edu.pl` its starosta.

### Endpoints (`backend/src/accounts/role-assignment-routes.ts`)

All three declare `access: { action: 'assign-starosta' }`, so only the guard decides who may call them (the matrix cell is `allow` for `admin` only); handlers contain no role check. `buildApp` registers them only when `deps.roleAssignments` is given (`server.ts` gives it). `assignedBy` and `revokedBy` come from the session principal, never from the body. Dates are ISO strings. There is no response schema, so a new repository field would be sent as is.

| Method & path | Request | Success |
|---|---|---|
| `GET /admin/starostas` | none | `200 { groups: [{ groupId, cohortId, deanGroup, starosta: { userId, email, assignedBy, assignedByEmail, assignedAt } \| null }] }`, every `DEAN` group of every cohort, ordered by code then cohort |
| `POST /admin/starostas` | `{ email, deanGroup, groupId? }` (`email` 1–254, `deanGroup` 1–64 characters, `groupId` a uuid) | `201` the group object above with the new starosta |
| `DELETE /admin/starostas/:deanGroup` | URL-encoded code, 1–64 characters; optional `?groupId=` (a uuid) | `200 { groupId, cohortId, deanGroup, userId, revokedBy, revokedAt }` |

Refusals are `{ error: <id> }`, plus `otherGroup` for `already-starosta` when it is known (not after a race caught by the index):

| Status | Id | When |
|---|---|---|
| 400 | `invalid-input` | missing, empty, non-string or too long field. Extra body fields (`assignedBy`, `role`) are stripped by Fastify's Ajv (`removeAdditional`), not rejected, and have no effect |
| 401 | `unauthorized` | no, unknown or expired token (guard) |
| 403 | `forbidden` | a student, starosta or lecturer (guard) |
| 404 | `no-account` | assign: no account with that e-mail (trimmed, any letter case) |
| 404 | `unknown-group` | no group with that code, or a blank code |
| 404 | `no-active-starosta` | revoke: the group has no active starosta |
| 422 | `target-is-admin` | assign: the target holds an active `admin` role, the calling admin included |
| 422 | `not-verified-student` | assign: the target's base role is `lecturer`, or the account is not verified |
| 422 | `not-dean-group` | the code names only non-`DEAN` groups (for example a lab group) |
| 422 | `ambiguous-group` | the code names `DEAN` groups in more than one cohort and no `groupId` was sent |
| 409 | `group-taken` | the group already has an active starosta |
| 409 | `already-starosta` | the student is the active starosta of another group |

- 403 means only "you, the caller, may not"; a wrong target is a 4xx that is not 403, so the client can tell the two apart. 404 is a missing thing, 422 an existing thing that does not qualify, 409 a conflict with the current state.
- Why `target-is-admin`: the effective role puts `admin` before `starosta`, so a starosta row for an admin would give no starosta rights while still occupying the group. The check runs before `not-verified-student`, so an admin with base role `lecturer` also gets `target-is-admin`. It is not serialized against a concurrent grant of `admin`; admins come only from `seed:admin`, so the race is theoretical. A starosta later made admin keeps the starosta row.
- Assign runs in one transaction: the target row is read `FOR SHARE` together with the admin check, the code is resolved, the group and the student are checked, then the row is inserted. A unique violation from a concurrent assignment is mapped by index name to `group-taken` or `already-starosta`, so a race gives the same answer as the sequential check. Five queries plus `BEGIN` and `COMMIT`, only on an admin action.
- Revoke resolves the code and runs one `UPDATE ... SET active = false, revoked_by, revoked_at = now()`. It does not end the user's sessions: the role is read on every request, so the next request of the former starosta already has the base role (AC3).
- No group membership is required: a verified student and an existing dean group are enough, because group choice has no backend yet (open question in the todo file).
- Codes are trimmed but case-sensitive (`gl1` gives `unknown-group`). The group lookup filters `student_group.code`, which has no index of its own (the unique key starts with `cohort_id`); fine for a few thousand groups.

### Caller facts for a starosta

`createStarostaCallerFacts(repo)` is the guard's `callerFacts` when the app is built with `roleAssignments` and no explicit `callerFacts`. It runs only in the guard's `preHandler` for an `allow-if-owner` cell, so other routes pay nothing. For a `starosta` it runs one query (`activeStarostaGroupIds`, served by the partial index on `user_id`) and returns `{ scopeGroupIds: <active group ids>, scopeCohortIds: [] }`; for every other role it returns `{}` with no query.

- `scopeCohortIds` is always empty: a starosta is scoped to one group. Filling it with the group's cohort would let a GL1 starosta act on GL2 of the same cohort and break AC1. A cohort-wide starosta (permission matrix assumption 2) has no assignment form yet.
- The scope is not part of the principal lookup in `accounts-repo.ts`, which would add a `student_group` join to every authenticated request. Role and scope come from two queries, so a revoke between them leaves the role `starosta` with an empty scope, which denies (fail closed).
- No production starosta endpoint exists yet; AC1 and AC3 are proved on a test-only route declaring `propose-room-change`.

### Contract note: differences from `src/services/role-assignments-types.ts` (for C6)

The app contract was written for the mock (SCRUM-75) before these endpoints existed. C6 must apply these differences when `role-assignments.ts` switches to HTTP; the contract is not changed here.

- The `admin: RoleAdmin` argument is not sent: the caller comes from the bearer token. `listStarostas` → `GET /admin/starostas`, `assign` → `POST /admin/starostas`, `revoke(deanGroup)` → `DELETE /admin/starostas/:deanGroup` with the code URL-encoded.
- The list is wrapped in `{ groups }`. A row has `groupId`, `cohortId` and `deanGroup` and no `info` line (`"Informatyka, rok 2 · 62 osoby"`); the server has no field-of-study name or group size in this response.
- `starosta` is `{ userId, email, assignedBy, assignedByEmail, assignedAt }`, not `StarostaHolder { userId, name, email }`: accounts have no name, so the panel shows the e-mail. `assignedBy`, `assignedByEmail` and `assignedAt` are new (AC4).
- `assign` answers `201` with the group object, without `info`. `revoke` answers the revoked assignment `{ groupId, cohortId, deanGroup, userId, revokedBy, revokedAt }`, not a `StarostaRow`; the client sets the row's `starosta` to `null` or reloads the list.
- Error ids: `no-account`, `group-taken` and `already-starosta` (with `otherGroup`) match `AssignError`. New ids that `AssignError` and `assignErrorMessage` lack: `not-verified-student`, `target-is-admin`, `unknown-group`, `not-dean-group`, `ambiguous-group`, `no-active-starosta`, plus the generic `invalid-input`, `unauthorized` and `forbidden`. Mock ids the server never sends: `not-allowed` (now 403 `forbidden`), `invalid-email` (the server checks only length, an invalid address gives `no-account`), `not-student` (now `not-verified-student`, decided from the account, not from the e-mail domain), `other-group` (no membership is required, see above) and `not-found` (now `unknown-group` or `no-active-starosta`).
- Order of checks differs: the mock rejects a non-student domain before looking up the account; the server looks up the account first, so a `pk.edu.pl` address without an account gives `no-account`, not a student error.
- ~~A code shared by dean groups of several cohorts can be neither assigned nor revoked (`422 ambiguous-group`). The chosen follow-up direction is an optional `groupId` on assign and revoke, with the 422 telling the client to send it (open question in the todo file).~~ (2026-12-08: done after the PR #35 CodeRabbit review.)
- Optional `groupId` (body of assign, query of revoke) narrows the code to one group; it never replaces the code, so a `groupId` of a group with another code answers `404 unknown-group`, and a non-`DEAN` group with that code `422 not-dean-group`. Without `groupId` a shared code still answers `422 ambiguous-group`; the client takes `groupId` from `GET /admin/starostas`. `assignStarosta` and `revoke` in the app contract need the optional `groupId` for C6.
