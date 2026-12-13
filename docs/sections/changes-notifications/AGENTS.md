# Changes and notifications: AGENTS.md

Rules for the changes-notifications section: lecturer change notices, room change proposals, push notifications, inbox, and offline local reminders. Root [`AGENTS.md`](../../../AGENTS.md) applies in full. Design detail is in [`architecture.md`](./architecture.md); the active plan is in [`changes-notifications_todo.md`](./changes-notifications_todo.md).

## Scope

- **Jira:** frontend mock screens completed under epic `SCRUM-58` (`SCRUM-64`, `SCRUM-65`, `SCRUM-67`–`SCRUM-71`, `SCRUM-73`, `SCRUM-74`). Backend work (`SCRUM-86` change notices, `SCRUM-94` lecturer form integration, room proposals, push/outbox, local reminders) is planned next; confirm parent epic in Jira before bootstrapping new backend tickets.
- **Requirements (`docs/product/srs.md`):** `ZMN-01` (change notices applied to the cohort plan), `ZMN-02` (starosta room change proposals decided by lecturer), `POW-01` (push delivery and notification inbox), `POW-02` (offline local reminders), `R1`, `R4`.
- **Out of scope:** general student-to-student messaging, e-mail notifications, read confirmations ("Got it"), make-up class requests. *(Open scope note in `docs/product/prd.md`: group messages `SCRUM-69`/`SCRUM-74` exist as mock screens and `group_message` table pending final team MVP sign-off.)*

## Read before starting

- Active Jira ticket and acceptance criteria.
- Physical DB schema: [`docs/database/schema-details.md`](../../database/schema-details.md) and `backend/migrations/0008_changes_notifications.sql` (`change_notice`, `room_proposal`, `notification`, `push_token`, `outbox_event`, `group_message`).
- API contract: [`contract/openapi.yaml`](../../../contract/openapi.yaml) (`POST /change-notices`, `POST /change-notices/{noticeId}/withdraw`).
- Code: `src/data/change-form.ts`, `src/data/room-proposals.ts`, `src/data/notifications.ts`, `src/state/notifications.tsx`, `src/state/room-proposals.tsx`, `src/app/lecturer/`, `src/app/student/notifications.tsx`, `src/app/starosta/room.tsx`.

## Owned paths

- **Frontend:** `src/data/change-form.ts`, `src/data/room-proposals.ts`, `src/data/starosta-room-form.ts`, `src/data/notifications.ts`, `src/data/group-message-form.ts`, `src/services/change-notices*.ts`, `src/services/room-proposals*.ts`, `src/services/notifications*.ts`, `src/services/group-messages*.ts`, `src/state/notifications.tsx`, `src/state/room-proposals.tsx`, `src/app/lecturer/`, `src/app/student/notifications.tsx`, `src/app/starosta/room.tsx`, `src/app/starosta/message.tsx`.
- **Backend (planned):** `backend/src/changes/`, `backend/src/notifications/`, and Expo Push outbox worker.

## Workflow & section checks

- **Order of backend work:** `POST /change-notices` (depends on `SCRUM-85` lecturer plan) + atomic `plan_version`/`plan_hash` bump + `notification`/`outbox_event` rows in one transaction → push worker (retries + dead-token cleanup) → app push registration & sync-on-signal → inbox → room proposals → local reminders.
- **Push & reminders:** verify current Expo Notifications docs for the installed Expo SDK major version before implementing. Push requires a development build (not Expo Go); never commit push credentials. Local reminders (`POW-02`) are scheduled from device plan cache (`src/services/plan-cache*`) and rescheduled whenever `planVersion`/`planHash` changes; verify in airplane mode.
- **Checks:** root frontend/backend DoD; backend integration tests verifying single-transaction atomicity (`change_notice` + `plan_version` + `outbox_event`), `403` on foreign classes, and push retry/dead-token removal.

## Rules

- A change notice is the input; the effective plan update is the result. Notice screens never edit the base plan directly.
- Only a lecturer submits notices for their own classes (`submit-change-notice`); a starosta only proposes room changes (`propose-room-change`). Enforced server-side via [`permissions.md`](../accounts/permissions.md).
- Change notifications are online only; upcoming-class reminders work offline.
- Push payloads carry only a sync signal and plan version/hash — never full plan content or PII.
- Overriding or withdrawing an active notice retains override history (`OVERRIDDEN`/`WITHDRAWN` via `change_notice_status_transition_trg`) and invalidates superseded notifications (`R1`).

## Handoffs

- **Schedule:** notices update effective plan occurrences and bump `plan_version`/`plan_hash`; push triggers plan sync; reminders read `plan-cache*` / `usePlanRepository()`.
- **Accounts:** permission matrix and `lecturer.user_id` ownership link.
- **App-shell:** `StatusBadge`, form primitives, and 4 screen states (`LoadingState`, `EmptyState`, `ErrorState`, `OfflineBanner`).
