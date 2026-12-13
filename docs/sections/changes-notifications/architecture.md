# Changes and notifications: architecture

## Purpose

When a lecturer changes a class, every affected user's plan updates and they are notified immediately; upcoming classes are reminded even offline (`ZMN-01`, `ZMN-02`, `POW-01`, `POW-02`).

## Current state (PoC on mock data)

- Lecturer change notice form `Zgłoś zmianę` (`src/app/lecturer/change.tsx`, SCRUM-38, SCRUM-67) on the mock:
  - Contract: `src/services/change-notices-types.ts`, single entry point `src/services/change-notices.ts`, configurable mock `src/services/change-notices-mock.ts` (`createChangeNoticesMock` supports `delayMs`, `shouldFail`, `failNext`, `error` and succeeds by default for demos). Payload fields and error codes (`'unavailable' | 'not-allowed' | 'invalid-input'`) are provisional until wired to `POST /change-notices` in [`contract/openapi.yaml`](../../../contract/openapi.yaml) (`SCRUM-83` / `SCRUM-86` / `SCRUM-94`).
  - Logic: `src/data/change-form.ts` holds the four change kinds (`ChangeKind` = `room`, `time`, `cancellation`, `extra`), two scopes (`occurrence`, `series`), `toNotice` (updates the in-memory student plan only on `{ ok: true }`), `toSubmitInput`, Polish offline/error copy (`CHANGE_FORM_COPY`, `sendErrorMessage`), and `resolveChangeFormState` (offline takes precedence over send error and saving).
  - Offline and send-error states: `useNetworkStatus()` shows `OfflineBanner` (`"Jesteś offline"`) and disables the footer `Button` with `"Wyślesz po połączeniu z internetem"` while preserving form content; a failed submit keeps all form fields filled, skips `applyChange`, scrolls to the top, and shows `ErrorState` (`variant="banner"`, `"Nie udało się zapisać zmiany"`, `"Spróbuj ponownie"`, `retrying={saving}`) whose retry action resends without retyping.
- Notification inbox (SCRUM-64, SCRUM-70) on the mock:
  - Contract: `src/services/notifications-types.ts`, entry point `notifications.ts`, mock `notifications-mock.ts` with the prototype entries per role and an in-memory delivery bridge (`deliver` / `deliverMockNotification`) for sent group messages; read state is kept per user in memory.
  - Logic: filters (`STUDENT_FILTERS`, `LECTURER_FILTERS`), unread count, labels, `waitingProposalsBannerTitle`, `LECTURER_FOOTER_NOTE`, and time labels live in `src/data/notifications.ts`.
  - State: `NotificationsProvider` (`src/state/notifications.tsx`) in the root layout feeds the screens and the tab/bell badges.
  - Screen: `src/components/notification-inbox.tsx` is shared by every role; role variants pass filters, a banner and a footer note (with optional `hideTitle` under a `BackHeader`). Both `src/app/student/notifications.tsx` and `src/app/lecturer/notifications.tsx` (with the waiting room-proposals banner linking to `/lecturer/proposals`) use it.
- Account settings (SCRUM-65, SCRUM-71): `src/components/settings-screen.tsx` is shared by every role, with the role variants (`STUDENT_SETTINGS`, `LECTURER_SETTINGS`, `ADMIN_SETTINGS`) and profile formatting in `src/data/settings.ts`; the notification switches and the reminder lead time live in `PreferencesProvider` (`src/state/preferences.tsx`) and are kept on the device through `src/services/preferences-storage*`. Both `src/app/student/settings.tsx` and `src/app/lecturer/(tabs)/settings.tsx` render `SettingsScreen`.
- Room change proposals (SCRUM-66, SCRUM-68, SCRUM-73):
  - Contract: `src/services/room-proposals-types.ts`, entry point `src/services/room-proposals.ts`, shared in-memory mock `src/services/room-proposals-mock.ts` (`list`, `listForLecturer`, `listForStarosta`, `create`, `accept`, `reject`, `decide`) so lecturer decisions are visible to the starosta and starosta proposals appear for the lecturer.
  - Logic: `src/data/room-proposals.ts` provides status labels/tones (`proposalStatusMeta`), room transition formatting (`formatRoomTransition`), `splitProposalsByStatus`, and converters `proposalToSubmitChangeInput` / `proposalToChangeNotice`; `src/data/starosta-room-form.ts` scopes selectable classes strictly to the starosta's own dean group and resolves offline/error states.
  - State & screens: `RoomProposalsProvider` (`src/state/room-proposals.tsx`) wires `accept(id)` through `changeNoticesService.submit(...)` and `usePlanRepository().applyChange(...)` (with client-side retry idempotency in the mock; the real backend `accept` endpoint must atomically mark the proposal accepted, create the `change_notice`, bump `cohort.plan_version`/`plan_hash`, and insert outbox rows in one PostgreSQL transaction), while `reject(id)` leaves the plan untouched. `src/app/lecturer/(tabs)/proposals.tsx` renders pending and decided proposal cards plus `LoadingState` / `ErrorState` / `EmptyState` / `OfflineBanner` and drives the `Propozycje` tab badge; `src/app/starosta/room.tsx` provides the starosta submission form and `"Wcześniejsze propozycje"` history with loading/error states.
- Group messages (SCRUM-69, SCRUM-74):
  - Contract: `src/services/group-messages-types.ts`, entry point `src/services/group-messages.ts`, mock `src/services/group-messages-mock.ts` (`listRecipients`, `send`, configurable failure simulation) delivering `KOMUNIKAT` (`kind: 'message'`) notifications to matching students' mock inboxes in `notifications-mock.ts`.
  - Logic & shared UI: `src/data/group-message-form.ts` computes deduplicated recipient counts (`countSelectedPeople`), empty/offline/error states (`resolveGroupMessageFormState`), and sender identity labels; `src/components/group-message-form.tsx` is shared by `src/app/lecturer/(tabs)/message.tsx` (lecturer class groups + link to `"Zgłoś zmianę"`) and `src/app/starosta/message.tsx` (starosta's own dean group and subgroups).
- No backend, no push, no reminders.

## Target

```
lecturer submits notice ──► API (permission: own class) ──► one transaction:
                                                              change_notice + cohort plan_version/plan_hash bump + notification + outbox_event rows
outbox ──► worker ──► Expo Push in batches ──► success: "sent" · failure: retry with backoff, then "failed"
                                              dead device token: delete it
device: push (signal + hash) ──► schedule sync ──► inbox entry; local reminders rescheduled

starosta proposes room ──► lecturer accepts ──► becomes a notice (same path) · rejects ──► proposer notified
```

- **Recipients** (Confluence architecture 3.3): members of the class's groups plus users who have the occurrence in their plan.
- **Channels in the MVP:** in-app inbox always, push to registered devices. E-mail is out of MVP.
- **Invalidation:** an overridden or withdrawn change invalidates its notifications and sends new ones.

## Data (`backend/migrations/0008_changes_notifications.sql` & [`docs/database/schema-details.md`](../../database/schema-details.md))

- `change_notice`: `kind` (`CANCELLATION`, `ROOM_CHANGE`, `TIME_CHANGE`, `EXTRA_CLASS`), `scope` (`OCCURRENCE`, `SERIES`), `author_id`, optional `proposal_id`, new room/date/time, `comment`, `status` (`ACTIVE`, `OVERRIDDEN`, `WITHDRAWN`, guarded by `change_notice_status_transition_trg`).
- `room_proposal`: starosta's proposed room for one occurrence or series, `status` (`PENDING`, `ACCEPTED`, `REJECTED`), decided by the lecturer.
- `notification`: single-recipient inbox row (`user_id`, `type`, optional FK to `change_notice`/`room_proposal`/`group_message`, `read_at`). Read confirmations are out of MVP.
- `push_token`: Expo Push device token (`ExponentPushToken[...]`) per user.
- `outbox_event`: transactional push queue (`PENDING`, `SENT`, `FAILED`, retry `attempts` and `next_attempt_at`).
- `group_message`: optional announcement table (pending MVP scope sign-off).

## Local reminders (`POW-02`)

- Scheduled on the device from the cached plan (`src/services/plan-cache*` / `usePlanRepository()`), so they need no network.
- Rescheduled as a whole whenever `planVersion` or `planHash` changes, to avoid reminders for cancelled classes.
- Lead time comes from user preferences (`PreferencesProvider`, `src/state/preferences.tsx`).

## Open questions

- iOS push requires the Apple Developer Program (untested); decide whether the demo uses Android + in-app inbox fallback.
- Group messages (`group_message`, `SCRUM-69`/`SCRUM-74`): confirm final MVP inclusion before building backend endpoints.
