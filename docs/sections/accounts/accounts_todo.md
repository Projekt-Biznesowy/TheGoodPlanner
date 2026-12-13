# accounts todo

Epic: SCRUM-36 Accounts, roles and authorization · Archive: [`history.md`](./history.md) (completed `SCRUM-41`, `SCRUM-42`, `SCRUM-43`, `SCRUM-44`, `SCRUM-49`, `SCRUM-52`, `SCRUM-53`, `SCRUM-54`, `SCRUM-55`, `SCRUM-75`).

## Current state
No active ticket in progress (`SCRUM-41`–`SCRUM-44`, `SCRUM-49`, `SCRUM-52`–`SCRUM-55`, `SCRUM-75` are merged on `main`). Next work: connect admin starosta UI (`src/services/role-assignments.ts`) to `GET/POST/DELETE /admin/starostas`, and backend account deletion (`SCRUM-65` follow-up) once ticketed.

## Steps
All steps for `SCRUM-36` tickets (`SCRUM-41`, `SCRUM-42`, `SCRUM-43`, `SCRUM-44`, `SCRUM-49`, `SCRUM-52`, `SCRUM-53`, `SCRUM-54`, `SCRUM-55`, `SCRUM-75`) are completed and archived in [`history.md`](./history.md). Add the next Jira ticket heading here when starting new work.

## Open questions
- [ ] Must a starosta belong to the group (`group_membership` row) to be assigned? (team; `SCRUM-55` — currently not required).
- [ ] Production SMTP mail provider for verification/reset codes and secret ownership; dev uses Mailpit (`SCRUM-52`).
- [ ] Attempt/resend/reset limiters live in server memory (reset on restart, per-instance) and IP caps (`sign-up 200/h`, `resend 30/h`, `reset 10/h`) are unconfirmed defaults; enable `trustProxy` behind reverse proxy and key IPv6 by `/64` (`SCRUM-42`, `SCRUM-52`).
- [ ] Confirm the 9 permission-matrix assumptions in [`permissions.md`](./permissions.md) and address matrix gaps (`group_message`, field plan browser, account deletion `SCRUM-65`, admin sign-out) plus effective-role conflict for lecturer+admin or teaching doctoral students (`doktorant.pk.edu.pl`) (`SCRUM-53`).
- [ ] Account enumeration vs squatting trade-off: `409 email-taken` on sign-up and unverified-account expiry/cleanup vs "never overwrite" (`SCRUM-52`, `SCRUM-54`).
- [ ] Confirm whether confirmed password reset should continue verifying an unverified account (`SCRUM-52.8` default: yes).
- [ ] Confirm whether the placeholder `"Zaloguj przez eHMS / USOS"` button on `src/app/index.tsx` stays or is removed (`SCRUM-54`).
- [ ] Production web origins (`CORS_ORIGINS`) and web app `Content-Security-Policy` header (`SCRUM-53`, hosting).
- [ ] Guard optimization & starosta follow-ups: load `callerFacts` lazily for actions needing only `userId`, add cohort filter to `GET /admin/starostas`, optional expected `userId` on `DELETE /admin/starostas/:deanGroup`, case sensitivity of dean group codes, `withTransaction` helper in `db.ts`, and sending SMTP mail outside DB transaction (`SCRUM-52`, `SCRUM-53`, `SCRUM-55` reviews).

## Handoff log
### 2026-12-13 · SCRUM-106 archive
- Done: archived completed `SCRUM-41`–`SCRUM-55`/`SCRUM-75` steps and historical handoffs (156 KB) into [`history.md`](./history.md); synced `Current state` with merged `main`.
- Next conversation needs to know: read [`history.md`](./history.md) only when tracing past decisions or regressions.
