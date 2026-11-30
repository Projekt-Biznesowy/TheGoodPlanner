# Changes and notifications: architecture

## Purpose

When a lecturer changes a class, every affected user's plan updates and they are told at once; upcoming classes are announced even offline (ROADMAP K3–K6, C5).

## Current state (PoC on mock data)

- Lecturer change notice form `Zgłoś zmianę` (`src/app/lecturer/change.tsx`, SCRUM-38, SCRUM-67) on the mock:
  - Contract: `src/services/change-notices-types.ts`, single entry point `src/services/change-notices.ts`, configurable mock `src/services/change-notices-mock.ts` (`createChangeNoticesMock` supports `delayMs`, `shouldFail`, `failNext`, `error` and succeeds by default for demos). Payload fields and error codes (`'unavailable' | 'not-allowed' | 'invalid-input'`) are provisional until aligned with the Phase 0 API contract (SCRUM-47).
  - Logic: `src/data/change-form.ts` holds the four change kinds (`ChangeKind` = `room`, `time`, `cancellation`, `extra`), two scopes (`occurrence`, `series`), `toNotice` (updates the in-memory student plan only on `{ ok: true }`), `toSubmitInput`, Polish offline/error copy (`CHANGE_FORM_COPY`, `sendErrorMessage`), and `resolveChangeFormState` (offline takes precedence over send error and saving).
  - Offline and send-error states: `useNetworkStatus()` shows `OfflineBanner` (`"Jesteś offline"`) and disables the footer `Button` with `"Wyślesz po połączeniu z internetem"` while preserving form content; a failed submit keeps all form fields filled, skips `applyChange`, scrolls to the top, and shows `ErrorState` (`variant="banner"`, `"Nie udało się zapisać zmiany"`, `"Spróbuj ponownie"`, `retrying={saving}`) whose retry action resends without retyping.
- Notification inbox (SCRUM-64) on the mock:
  - Contract: `src/services/notifications-types.ts`, entry point `notifications.ts`, mock `notifications-mock.ts` with the prototype entries per role; read state is kept per user in memory.
  - Logic: filters, unread count, labels and time labels live in `src/data/notifications.ts`.
  - State: `NotificationsProvider` (`src/state/notifications.tsx`) in the root layout feeds the screens and the tab badge.
  - Screen: `src/components/notification-inbox.tsx` is shared by every role; role variants pass filters, a banner and a footer note. The student screen uses it, and the lecturer screen (SCRUM-70) adds its variant.
- Account settings (SCRUM-65): `src/components/settings-screen.tsx` is shared by every role, with the role variants in `src/data/settings.ts`; the notification switches and the reminder lead time live in `PreferencesProvider` (`src/state/preferences.tsx`) and are kept on the device through `src/services/preferences-storage*`. The reminders (C5) read the lead time from there.
- Placeholder screens for room proposals, group message and the lecturer's notifications.
- No backend, no push, no reminders.

## Target

```
lecturer submits notice ──► API (permission: own class) ──► one transaction:
                                                              zmiana + recomputed plan version + outbox rows
outbox ──► worker ──► Expo Push in batches ──► success: "sent" · failure: retry with backoff, then "failed"
                                              dead device token: delete it
device: push (signal + hash) ──► schedule sync ──► inbox entry; local reminders rescheduled

starosta proposes room ──► lecturer accepts ──► becomes a notice (same path) · rejects ──► proposer notified
```

- **Recipients** (Confluence architecture 3.3): members of the class's groups plus users who have the occurrence in their plan.
- **Channels in the MVP:** in-app inbox always, push to registered devices. E-mail is out of MVP.
- **Invalidation:** an overridden or withdrawn change invalidates its notifications and sends new ones.

## Data (Confluence ERD)

- `zmiana`: type (`ODWOLANIE`, `ZMIANA_SALI`, `ZMIANA_TERMINU`, `ZAJECIA_DODATKOWE`), scope (`TERMIN`, `SERIA`), author and author role, new room or date, comment, status (`AKTYWNA`, `NADPISANA`, `WYCOFANA`).
- `powiadomienie`: one recipient, read time. Confirmations and reminder counts in the ERD are out of MVP.
- `subskrypcja_push`: the ERD stores Web Push keys; with Expo Notifications it becomes the Expo push token per device. Adjust in the Phase 0 contract.
- Room proposals are not in the ERD yet; they are added in the Phase 0 data model.

## Local reminders (C5)

- Scheduled on the device from the stored plan, so they need no network.
- Rescheduled as a whole whenever the stored plan is replaced, to avoid reminders for cancelled classes.
- Lead time is a user setting (J6).

## Open questions

- iOS push requires the Apple Developer Program (untested); decide whether the demo uses Android only.
- Group messages (`komunikat`, POW-06 on Confluence) are not in the ROADMAP; confirm whether they are in the MVP before planning them.
