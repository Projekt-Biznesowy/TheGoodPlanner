# Accounts and roles: permission matrix

Source: the SCRUM-41 draft (`spikes/SCRUM-41-auth/permissions.md`, branch `spike/SCRUM-41-auth-approach`), moved here under SCRUM-53.1. The matrix is the contract for the central authorization module (SCRUM-53.2 onwards): each row becomes one action id in code and each cell one test case. Every rule is enforced by the server.

## Rules

- Default deny: an action that is not in the table is denied for every role. So is a missing resource or a missing fact.
- Cell values: `allow` (the role may always do it), `deny` (never), `allow-if-owner` (only when the ownership predicate of the row is true).
- One effective role per account (`backend/src/accounts/effective-role.ts`): `admin` if the account has an active `admin` assignment, else `starosta` if it has an active `starosta` assignment, else the base role (`student` or `lecturer`, from the verified e-mail domain). The role is read on every request, so revoking an assignment applies at once.
- A `starosta` is also a `student`: wherever the student column is `allow` or `allow-if-owner`, the starosta column is the same. The starosta column adds only the starosta actions.
- The permission module is pure: it receives the facts below and never queries the database. The endpoint that uses an action loads the facts.
- A fact is missing when it is `undefined`, `null` or an empty string. A missing fact makes the predicate that needs it false, so the call is denied.
- `caller.hasChosenGroups = false` holds only when the value is exactly `false`.
- An empty id list never satisfies "at least one".
- Two missing ids never count as equal. "Both present" means a predicate that compares two ids is false when either id is missing.

## Facts

Caller facts:

- `caller.userId`: the account id.
- `caller.role`: the effective role.
- `caller.lecturerId`: id of the lecturer record linked to the account; absent unless the account's base role is `lecturer` and a lecturer record is linked.
- `caller.scopeGroupIds`: ids of the groups from the caller's active `starosta` assignments; empty for everyone else.
- `caller.scopeCohortIds`: ids of the cohorts (years) from the caller's active `starosta` assignments; empty for everyone else.
- `caller.hasChosenGroups`: true once the caller has saved a group choice.

Group ref and scope:

- A group ref is `{ groupId, cohortId }`; the endpoint loads `cohortId` from the group.
- A group is *in scope* when its `groupId` is in `caller.scopeGroupIds`, or its `cohortId` is present and in `caller.scopeCohortIds`.

Resource facts:

- `target.userId`, `target.verifiedRole`: the account an action is applied to and its verified base role.
- `class.lecturerId`: lecturer record of the class (may be absent); `class.groups: GroupRef[]`: groups the class belongs to.
- `request.userId`, `request.group: GroupRef`: owner and target group of a group-change request.
- `edit.studentUserId`, `edit.groups: GroupRef[]`: the student of a group-assignment edit and every group the edit adds the student to or removes them from.
- `proposal.class.lecturerId`: lecturer record of the class the room proposal is about.
- `plan.ownerUserId`: the account the plan was built for.
- `notification.userId`: the recipient of a notification.

## Matrix

| Action id | Action | `student` | `starosta` | `lecturer` | `admin` | Ownership rule |
|---|---|---|---|---|---|---|
| `sign-up` | Sign up | allow | allow | allow | allow | public endpoint, called before any role exists; see "Public actions" |
| `sign-in` | Sign in | allow | allow | allow | allow | public endpoint; see "Public actions" |
| `import-plan` | Import the semester plan, read the import error report | deny | deny | deny | allow | none |
| `choose-own-groups` | Choose own groups once | allow-if-owner | allow-if-owner | deny | deny | `target.userId = caller.userId` and `caller.hasChosenGroups = false` |
| `request-group-change` | Request a group change | allow-if-owner | allow-if-owner | deny | deny | `request.userId = caller.userId` |
| `decide-group-change` | Approve or reject a group change | deny | allow-if-owner | deny | deny | `request.group` is in scope and `request.userId != caller.userId`, both present |
| `edit-group-assignments` | Edit group assignments | deny | allow-if-owner | deny | deny | `edit.groups` is non-empty, every one of `edit.groups` is in scope, and `edit.studentUserId != caller.userId`, both present (the self-edit clause follows from assumption 4: default, not confirmed) |
| `read-own-plan` | Read own plan | allow-if-owner | allow-if-owner | allow-if-owner | allow-if-owner | `plan.ownerUserId = caller.userId`, both present; see "Plan content" |
| `export-own-plan` | Export own plan | allow-if-owner | allow-if-owner | allow-if-owner | allow-if-owner | `plan.ownerUserId = caller.userId`, both present; see "Plan content" |
| `edit-teams-link` | Edit the Teams link of a class | deny | deny | allow-if-owner | deny | `class.lecturerId = caller.lecturerId`, both present |
| `submit-change-notice` | Submit a change notice (time, room, cancellation) | deny | deny | allow-if-owner | deny | `class.lecturerId = caller.lecturerId`, both present |
| `propose-room-change` | Propose a room change | deny | allow-if-owner | deny | deny | at least one of `class.groups` is in scope; an empty list is false |
| `decide-room-proposal` | Accept or reject a room proposal | deny | deny | allow-if-owner | deny | `proposal.class.lecturerId = caller.lecturerId`, both present |
| `read-own-notifications` | Read own notifications, mark as read | allow-if-owner | allow-if-owner | allow-if-owner | allow-if-owner | `notification.userId = caller.userId` |
| `assign-starosta` | Assign or revoke starosta | deny | deny | deny | allow | none |

### Plan content

Content, not permission: a lecturer's plan is the classes with `class.lecturerId = caller.lecturerId`, both present. An unlinked lecturer gets an empty plan (assumption 9).

### Preconditions (checked by the endpoint, not by `can`)

- `assign-starosta`: the target's verified base role is `student` and the target holds no active `admin` role, otherwise a 4xx that is not 403 (`422 not-verified-student`, `422 target-is-admin`); the write records `assigned_by = caller.userId` and a revoke records `revoked_by = caller.userId`. Since SCRUM-55 the group is one dean group (`role_assignment.student_group_id`), so `caller.scopeCohortIds` is always empty and a cohort-wide scope (assumption 2) has no assignment form yet. Every refusal id is in `architecture.md`, section "Starosta role endpoints (SCRUM-55)".

### Public actions

`sign-up` and `sign-in` are enforced by the route (`access: 'public'`), not by `can`; endpoints never call `can` for them. They are reached before the caller has a session or a role, so the role columns mean "anyone". In the table test, `can` for any role and `sign-up` or `sign-in` returns true (allow). Sign-up can only create `student` or `lecturer`, from the verified PK e-mail domain and never from the client; `starosta` and `admin` cannot be signed up for.

## Assumptions

The matrix rests on 9 assumptions. No team answer exists yet, so every one is "default, not confirmed". The defaults are the values in the matrix above and the ones in the Open questions of `accounts_todo.md`.

| # | Assumption | Answer | Status |
|---|---|---|---|
| 1 | Admin approving group changes or editing groups | Admin cannot; only the starosta (`docs/product/prd.md` gives it only to the starosta) | default, not confirmed |
| 2 | Width of a starosta's scope | A group or a year (cohort); a cohort scope covers every group whose `cohortId` matches | default, not confirmed |
| 3 | Lecturer choosing groups | A lecturer does not; the plan comes from the linked lecturer record | default, not confirmed |
| 4 | Starosta requesting a group change for themselves | The request is allowed; the starosta cannot approve their own (`request.userId != caller.userId`) | default, not confirmed |
| 5 | Admin editing a Teams link or submitting a change notice for a lecturer | Admin cannot; `docs/product/prd.md` names only lecturers | default, not confirmed |
| 6 | Starosta editing or withdrawing a room proposal | Starosta cannot; only proposing is in the matrix | default, not confirmed |
| 7 | Who reads the import error report and re-imports | Only the admin; re-import is part of `import-plan` | default, not confirmed |
| 8 | An "assign admin" action | None; the first admin is seeded and further admins come from `role_assignment` outside the API | default, not confirmed |
| 9 | A lecturer whose record cannot be linked | Empty plan and no ownership (`caller.lecturerId` absent); who fixes the link is open | default, not confirmed |

## Gaps

Actions that exist in the product but are not among the 15. Until a row is added they are denied as actions (default deny); a route that already exists keeps its own role list.

- Group messages (SCRUM-69).
- The plan browser reading classes outside the caller's own groups (SCRUM-63).
- Account deletion (SCRUM-65).
- Admin sign-out of another user (`POST /admin/users/:id/sign-out`, SCRUM-42): not an action id; its route keeps `access: ['admin']`.
- Own-session routes (`GET /auth/me`, `POST /auth/sign-out`, `POST /auth/sign-out-all`) and `GET /health`: not action ids; they keep their route access lists, so the rule "an action outside the matrix gets 403" does not cover them.
- Effective-role conflict: with one effective role per account, a lecturer who is also admin is `admin` and loses the lecturer actions, for example submitting a change notice for their own class. The default keeps this behavior; the team decides.
