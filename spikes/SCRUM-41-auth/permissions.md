# Role permission matrix (draft)

Draft for SCRUM-41. Every rule is enforced server-side; any action not listed is denied by default.

| Action | `student` | `starosta` | `lecturer` | `admin` | Ownership rule |
|---|---|---|---|---|---|
| Sign up | allow | allow | allow | allow | public endpoint called before any role exists; it can only create `student` or `lecturer` (from the verified PK e-mail domain, never from the client), so the role columns mean "anyone" |
| Sign in | allow | allow | allow | allow | public endpoint |
| Import semester plan, read import error report | deny | deny | deny | allow | none |
| Choose own groups once | allow-if-owner | allow-if-owner | deny | deny | target user = caller and caller has no group choice yet |
| Request a group change | allow-if-owner | allow-if-owner | deny | deny | request.user_id = caller |
| Approve / reject a group change | deny | allow-if-owner | deny | deny | request.group within the caller's active starosta scope (`role_assignment.active`) |
| Edit group assignments | deny | allow-if-owner | deny | deny | target group within the caller's active starosta scope |
| Read own plan | allow-if-owner | allow-if-owner | allow-if-owner | allow-if-owner | plan built for the caller's groups; for a lecturer, classes where class.lecturer_id = caller's linked lecturer |
| Export own plan | allow-if-owner | allow-if-owner | allow-if-owner | allow-if-owner | same plan as "Read own plan" |
| Edit Teams link of a class | deny | deny | allow-if-owner | deny | class.lecturer_id = caller's linked lecturer |
| Submit a change notice (time, room, cancellation) | deny | deny | allow-if-owner | deny | class.lecturer_id = caller's linked lecturer |
| Propose a room change | deny | allow-if-owner | deny | deny | class belongs to a group within the caller's active starosta scope |
| Accept / reject a room proposal | deny | deny | allow-if-owner | deny | proposal.class.lecturer_id = caller's linked lecturer |
| Read own notifications, mark as read | allow-if-owner | allow-if-owner | allow-if-owner | allow-if-owner | notification.user_id = caller |
| Assign or revoke starosta | deny | deny | deny | allow | target must be a verified `student`; writes `role_assignment` with `assigned_by` |

A `starosta` is also a `student`: where the student column says allow or allow-if-owner, the starosta column matches.

## Assumptions to confirm with the team

- Admin approving group changes or editing groups: ROADMAP gives this only to the starosta; matrix denies admin. Should admin have a fallback (e.g. a group without a starosta)?
- Starosta scope: group or year is our proposal; the ROADMAP does not say how wide a starosta's scope is.
- Lecturer choosing groups: matrix denies it (a lecturer's plan comes from the linked lecturer record); ROADMAP only speaks of "a user".
- Group change request by a starosta for themselves: matrix allows the request but does not say who approves it (self-approval must be denied).
- Admin editing a Teams link or submitting a change notice on a lecturer's behalf: ROADMAP says only lecturers; matrix denies admin.
- Starosta's room proposal: ROADMAP says "propose"; matrix does not allow a starosta to withdraw or edit a proposal.
- Who may read an import error report and re-import: assumed admin only; re-import replacing the plan is part of the same action.
- Sign up for `admin` or `starosta` is impossible; first admin is seeded, further admins via `role_assignment` (research file), but the ROADMAP lists no "assign admin" action, so it is left out of the table.
- Lecturers whose plan record cannot be linked (name mismatch in import): matrix gives them an empty plan and no ownership; who fixes the link is open.
