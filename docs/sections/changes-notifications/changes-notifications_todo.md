# changes-notifications todo

Epic: SCRUM-58 Role screens (frontend mock screens done; backend changes/notifications epic pending in Jira) · Archive: [`history.md`](./history.md) (completed `SCRUM-64`, `SCRUM-65`, `SCRUM-67`, `SCRUM-68`, `SCRUM-69`, `SCRUM-70`, `SCRUM-71`, `SCRUM-73`, `SCRUM-74`, `SCRUM-76`).

## Current state
Frontend mock screens (`SCRUM-64`, `SCRUM-65`, `SCRUM-67`–`SCRUM-71`, `SCRUM-73`, `SCRUM-74`, `SCRUM-76`) are merged on `main`. Next work: backend change notices (`SCRUM-86`, depends on lecturer plan endpoint `SCRUM-85`), frontend change-notice backend integration (`SCRUM-94`), room proposals backend, notification inbox/outbox worker, Expo Push, and local offline reminders.

## Steps
All completed frontend PoC steps (`SCRUM-64`–`SCRUM-76`) are archived in [`history.md`](./history.md). Add backend `SCRUM-86` / `SCRUM-94` and notification tickets here when starting them.

## Open questions
- [ ] Confirm whether group messages (`SCRUM-69`, `SCRUM-74`) stay in MVP or remain mock-only (`docs/product/prd.md` notes the open conflict between meeting 28.10 and the Figma prototype / `group_message` table) (team).
- [ ] Align `src/services/change-notices-types.ts` and `src/services/notifications-types.ts` payload/error codes with [`contract/openapi.yaml`](../../../contract/openapi.yaml) (`POST /change-notices`) before backend integration (`SCRUM-86` / `SCRUM-94`).
- [ ] Wire `SCRUM-59` state primitives (`LoadingState`, `EmptyState`, `ErrorState`) into the notification inbox as a follow-up (`SCRUM-64` / `SCRUM-59`).
- [ ] Align mock starosta identity (`Marek Zieliński` vs `Ola Mróz`) and lecturer `field` metadata (`dr Anna Nowak`) if mock demos continue to be used (`SCRUM-71`, `SCRUM-73`, `SCRUM-74`).
- [ ] Verify whether iOS push notifications (requiring paid Apple Developer Program) are in demo scope or Android + in-app inbox fallback suffices (team).
- [ ] Verify exact Polish copy and spacing against canonical Figma frames where Starter-plan MCP rate limits prevented live fetch (`SCRUM-58`).

## Handoff log
### 2026-12-13 · SCRUM-106 archive
- Done: archived completed `SCRUM-64`–`SCRUM-76` steps and handoffs (47 KB) into [`history.md`](./history.md); synced `Current state` with merged `main`.
- Next conversation needs to know: read [`history.md`](./history.md) only when tracing past decisions or regressions.
