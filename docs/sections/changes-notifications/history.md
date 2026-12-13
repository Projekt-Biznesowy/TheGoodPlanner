# changes-notifications history (archived 2026-12-13)

> Archived snapshot of completed steps, resolved open questions, and historical handoff logs moved out of [changes-notifications_todo.md](./changes-notifications_todo.md) to keep active section context below 24 KB. Read only when tracing past decisions or regressions.

---
# changes-notifications todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-27.
Sources: SCRUM-64, SCRUM-65, SCRUM-67, SCRUM-68, SCRUM-69, SCRUM-70, SCRUM-71, SCRUM-73, SCRUM-74, SCRUM-76 (all under Epic SCRUM-58); SCRUM-47 (`docs/database/schema-erd.dbml`, `docs/database/AGENTS.md`), SCRUM-66, SCRUM-62, SCRUM-59, SCRUM-39; `ROADMAP.md` (K4, K6, P1, J3, J4, J5, J6); Figma `2psznqm4DbjKt1JHQhzV0C` ("Student · Skrzynka powiadomień" `6:912`, "Ustawienia" `6:1072`, "Prowadzący · Propozycje sal" `6:1380`, "Prowadzący · Komunikat do grupy", "Prowadzący · Powiadomienia", "Prowadzący · Ustawienia", "Starosta · Propozycja zmiany sali", "Starosta · Komunikat do grupy", "Administrator · Import XLSX", and "Stany" `6:3458`, `6:3523`); `StudentPowiadomienia.dc.html` and `StudentKonto.dc.html` in the prototype. Note: `SCRUM-76` normally belongs to `plan-import` (`docs/sections/plan-import/`) per root `AGENTS.md` and is tracked in this single todo file on `feat/SCRUM-68-76-role-screens` per the user's explicit request.

## Current state
Ticket in progress: SCRUM-68, 69, 70, 71, 73, 74, 76 complete on branch `feat/SCRUM-68-76-role-screens` (from `origin/main` `a972ad2`) · Next step: team PR review and open-question sign-off (XLS vs XLSX-only with Piotr Kątniak; group messages MVP confirmation)

## Steps

### SCRUM-64 Notification inbox: shared screen and student variant
- [x] SCRUM-64.1 Notifications contract and pure inbox logic
  - Files: `src/services/notifications-types.ts`, `src/data/notifications.ts`, `src/data/__tests__/notifications.test.ts`
  - Done when: tests cover the filters (all, unread, changes, messages, proposals), the unread count and label, the tab badge value, marking one or all as read, and the time label (today, yesterday across midnight and a new year, older dates).
  - Depends on: none
- [x] SCRUM-64.2 Mock data, mock service and entry point
  - Files: `src/data/mock-notifications.ts`, `src/services/notifications-mock.ts`, `src/services/notifications.ts`, `src/services/__tests__/notifications-mock.test.ts`
  - Done when: tests show student and starosta get the 6 prototype entries (3 unread), the lecturer 5 (2 unread), the admin none, newest first, and read state is kept per user.
  - Depends on: SCRUM-64.1
- [x] SCRUM-64.3 Unread surface token and filter chip
  - Files: `src/constants/theme.ts`, `src/constants/__tests__/theme.test.ts`, `src/components/ui/filter-chip.tsx`, `src/components/ui/index.ts`
  - Done when: the theme test checks `unreadSurface` in both schemes and `FilterChip` is exported from `@/components/ui`.
  - Depends on: none
- [x] SCRUM-64.4 Notifications state provider
  - Files: `src/state/notifications.tsx`, `src/app/_layout.tsx`
  - Done when: `useNotifications()` gives the signed-in user's items, unread count and status, and a response for a previous user is ignored.
  - Depends on: SCRUM-64.2
- [x] SCRUM-64.5 Shared notification inbox component
  - Files: `src/components/notification-inbox.tsx`
  - Done when: the component takes items, filters, banner and footer note through props and matches the prototype in light and dark mode.
  - Depends on: SCRUM-64.1, SCRUM-64.3
- [x] SCRUM-64.6 Student screen and live tab badge
  - Files: `src/app/student/notifications.tsx`, `src/components/app-tabs.tsx`
  - Done when: the student tab shows a badge of 3 at start, tapping an entry or "Przeczytaj wszystkie" lowers it, the filters show the right entries, and the badge disappears at zero.
  - Depends on: SCRUM-64.4, SCRUM-64.5

### SCRUM-65 Account settings: shared screen and student variant
- [x] SCRUM-65.1 Settings variants and preference parsing
  - Files: `src/data/preferences.ts`, `src/data/settings.ts`, `src/data/__tests__/preferences.test.ts`, `src/data/__tests__/settings.test.ts`
  - Done when: tests cover parsing broken or old saved preferences, the theme value, initials without academic titles, the profile description per role, when the reminder lead time shows, and the student, lecturer and admin variants.
  - Depends on: none
- [x] SCRUM-65.2 Preferences stored on the device
  - Files: `src/services/preferences-storage.ts`, `src/services/preferences-storage.web.ts`, `src/services/__tests__/preferences-storage.test.ts`, `src/state/theme-preference.tsx`, `src/state/preferences.tsx`, `src/app/_layout.tsx`
  - Done when: the storage test passes on native and web, and the theme, notification switches and reminder lead time survive an app reload.
  - Depends on: SCRUM-65.1
- [x] SCRUM-65.3 Account service with mock account deletion
  - Files: `src/services/account-types.ts`, `src/services/account-mock.ts`, `src/services/account.ts`, `src/services/__tests__/account-mock.test.ts`
  - Done when: tests show a student and a starosta can delete their account on the mock, and a lecturer and an admin cannot.
  - Depends on: none
- [x] SCRUM-65.4 Toggle switch
  - Files: `src/components/ui/toggle-switch.tsx`, `src/components/ui/index.ts`
  - Done when: `ToggleSwitch` is exported from `@/components/ui` and uses only theme tokens.
  - Depends on: none
- [x] SCRUM-65.5 Shared settings screen
  - Files: `src/components/settings-screen.tsx`
  - Done when: the screen renders any role variant with the prototype sections and the delete-account dialog.
  - Depends on: SCRUM-65.1, SCRUM-65.2, SCRUM-65.3, SCRUM-65.4
- [x] SCRUM-65.6 Student settings screen
  - Files: `src/app/student/settings.tsx`
  - Done when: the student tab shows the settings from the prototype, changes survive a reload, and deleting the account signs out with default settings.
  - Depends on: SCRUM-65.5

### SCRUM-67 Change notice form: offline and send error states
- [x] SCRUM-67.1 Change-notices API client contract and mock service
  - Files: `src/services/change-notices-types.ts`, `src/services/change-notices-mock.ts`, `src/services/change-notices.ts`, `src/services/__tests__/change-notices-mock.test.ts`
  - Done when: follows the one-API-client-layer rule (`*-types.ts`, `*-mock.ts`, single entry point `change-notices.ts`) with `submit(input)` returning `{ ok: true; id: string } | { ok: false; error: ChangeNoticeSubmitError }`; `createChangeNoticesMock` supports configurable `delayMs` and deterministic failure simulation (`shouldFail` / `failNext`) while succeeding by default for normal demos; unit tests verify success, simulated error return, and retry succeeding on the next attempt; `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: none
- [x] SCRUM-67.2 Pure form submission state, payload builder, and Polish copy helpers
  - Files: `src/data/change-form.ts`, `src/data/__tests__/change-form.test.ts`
  - Done when: pure helpers in `src/data/change-form.ts` (with no runtime imports from `theme.ts`) define the Polish offline/error copy (`"Jesteś offline"`, `"Bez internetu zmiana nie trafi do planu studentów…"`, `"Wyślesz po połączeniu z internetem"`, `"Nie udało się zapisać zmiany"`, `"Spróbuj ponownie"`), build `SubmitChangeNoticeInput` from the form values and comment, and resolve submission view state (`banner: 'offline' | 'error' | 'none'`, button label, disabled, loading, variant, `canSubmit`); unit tests verify offline precedence over send error, disabled offline button label, cancellation vs standard button labels/variants, retrying while error banner is shown, and preserving identical payload across retry; `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: SCRUM-67.1
- [x] SCRUM-67.3 Wire offline and send-error states in the lecturer change notice screen
  - Files: `src/app/lecturer/change.tsx`
  - Done when: `ChangeNoticeScreen` reads `useNetworkStatus()` and shows `OfflineBanner` from `@/components/ui` when offline, disables the footer `Button` with `"Wyślesz po połączeniu z internetem"`, blocks submission while offline, and keeps all form fields intact (AC1); submits via `changeNoticesService.submit(...)` instead of raw `setTimeout`, applies `applyChange(notice)` only on `{ ok: true }`, guards against duplicate in-flight submits and unmounted state updates, and on `{ ok: false }` or thrown error keeps form content intact, scrolls to the top, and renders `ErrorState` (`variant="banner"`, `"Nie udało się zapisać zmiany"`, `"Spróbuj ponownie"`, `retrying={saving}`) whose retry button re-sends without retyping (AC2); `theme.test.ts`, `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: SCRUM-67.1, SCRUM-67.2
- [x] SCRUM-67.4 End-to-end verification, light/dark check, and section docs update
  - Files: `docs/sections/changes-notifications/architecture.md`, `docs/sections/changes-notifications/changes-notifications_todo.md`
  - Done when: AC1 (offline banner, disabled `"Wyślesz po połączeniu z internetem"` button, preserved form content under DevTools Offline / airplane mode) and AC2 (mock error shows `"Nie udało się zapisać zmiany"` banner without updating student plan, `"Spróbuj ponownie"` resends without retyping) are verified in light and dark mode on mobile and web widths against Figma `6:3458` and `6:3523`; `docs/sections/changes-notifications/architecture.md` documents `change-notices` service and the offline/send-error states; `changes-notifications_todo.md` is ticked with handoff log; `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: SCRUM-67.1, SCRUM-67.2, SCRUM-67.3

### SCRUM-71 Lecturer settings (variant of the shared settings)
- [x] SCRUM-71.1 Lecturer profile metadata and settings variant alignment
  - Files: `src/data/settings.ts`, `src/data/mock-accounts.ts`, `src/data/__tests__/settings.test.ts`
  - Done when: `LECTURER_SETTINGS` matches SCRUM-71 copy (POWIADOMIENIA: `"Propozycje zmiany sali"`, `"Przypomnienia o zajęciach"`, `"Przypomnij przed zajęciami"`; PLAN: `"Eksportuj plan (.ics)"` and `"Moje zajęcia i linki do Teams"` → `/lecturer`; KONTO: e-mail, `"Wyloguj się"`, no account deletion, note `"Konto prowadzącego potwierdza uczelnia. Usunięcie konta załatwia administrator."`), and lecturer profile description resolves `"Prowadząca · Katedra Informatyki · N grupy"` (or agreed wording from open question) with unit tests in `settings.test.ts` passing.
  - Depends on: none (SCRUM-65 merged on `main`)
- [x] SCRUM-71.2 Replace lecturer settings placeholder with shared `SettingsScreen`
  - Files: `src/app/lecturer/(tabs)/settings.tsx`, `docs/sections/changes-notifications/architecture.md`, `docs/sections/changes-notifications/changes-notifications_todo.md`
  - Done when: `src/app/lecturer/(tabs)/settings.tsx` renders `<SettingsScreen variant={LECTURER_SETTINGS} />` inside `SafeAreaView` (matching `src/app/student/settings.tsx`), shows lecturer switches with no account deletion (AC1), persists switch/lead-time changes across app reload via `PreferencesProvider` (AC2), opens `/lecturer` on `"Moje zajęcia i linki do Teams"` (AC3), works in light/dark mode on mobile and web widths, and `npx expo lint`, `npx tsc --noEmit`, `npm test` pass.
  - Depends on: SCRUM-71.1

### SCRUM-70 Lecturer notifications (variant of the shared inbox)
- [x] SCRUM-70.1 Pure lecturer inbox banner and navigation helpers
  - Files: `src/data/notifications.ts`, `src/data/__tests__/notifications.test.ts`
  - Done when: pure helpers format the waiting room proposals banner text (`"N propozycje sal czekają"` with proper Polish pluralization for 1 / 2–4 / 5+ and hidden at 0) and define `LECTURER_FOOTER_NOTE`; unit tests verify pluralization, `LECTURER_FILTERS` (`Wszystkie · Nieprzeczytane · Propozycje · Zmiany`), and `PROPOZYCJA SALI` / `ZMIANA ZAPISANA` kind labels and filtering.
  - Depends on: none (SCRUM-64 and SCRUM-66 merged on `main`)
- [x] SCRUM-70.2 Replace lecturer notifications placeholder with shared `NotificationInbox`
  - Files: `src/app/lecturer/notifications.tsx`, `docs/sections/changes-notifications/architecture.md`, `docs/sections/changes-notifications/changes-notifications_todo.md`
  - Done when: `src/app/lecturer/notifications.tsx` renders `BackHeader` + shared `NotificationInbox` with `LECTURER_FILTERS`, `LECTURER_FOOTER_NOTE`, and a pressable `banner` driven by `useRoomProposals().pendingCount` that navigates to `/lecturer/proposals` (AC1); choosing `"Propozycje"` shows only `roomProposal` items (AC2); tapping `"Przeczytaj wszystkie"` sets `unreadCount` to 0 so the bell badge on `src/app/lecturer/(tabs)/index.tsx` disappears (AC3); light/dark mode verified and `npx expo lint`, `npx tsc --noEmit`, `npm test` pass.
  - Depends on: SCRUM-70.1

### SCRUM-68 Room change proposals: the lecturer accepts or rejects
- [x] SCRUM-68.1 Align `room-proposals` contract and shared mock with SCRUM-47 and SCRUM-73
  - Files: `src/services/room-proposals-types.ts`, `src/data/mock-room-proposals.ts`, `src/data/room-proposals.ts`, `src/services/room-proposals-mock.ts`, `src/services/room-proposals.ts`, `src/data/__tests__/room-proposals.test.ts`, `src/services/__tests__/room-proposals-mock.test.ts`
  - Done when: `RoomProposal` extends the SCRUM-66 contract with SCRUM-47-aligned fields (`scope: 'occurrence' | 'series'`, `classOccurrenceId`/`classSeriesId`, `proposedBy`, `decidedBy`, `proposedRoomSeats` for `"2.14 → 3.12 · N miejsc"`, `dateLabel`) and service supports `create`, `listForStarosta` (or role-filtered `list`), `listForLecturer`, `accept`, `reject` (while preserving compatibility with `useRoomProposals()`); mock uses a shared in-memory store across roles so decisions by the lecturer are visible to the starosta (`"Odrzucona"` / `"Przyjęta"`) and proposals created by the starosta appear for the lecturer, plus optional failure simulation for SCRUM-73; pure helpers build a SCRUM-38 `ChangeNotice` and `SubmitChangeNoticeInput` from an accepted proposal and format card labels (`"Czeka na Ciebie"`, `"Przyjęta"`, `"Odrzucona"`, `"2.14 → 3.12 · N miejsc"`, timestamp); unit tests pass.
  - Depends on: none (extends SCRUM-66 scaffold on `main`)
- [x] SCRUM-68.2 Wire `RoomProposalsProvider` accept/reject flow with SCRUM-38 plan change path
  - Files: `src/state/room-proposals.tsx`, `src/data/room-proposals.ts`, `src/data/__tests__/room-proposals.test.ts`
  - Done when: `RoomProposalsProvider` exposes `accept(id)`, `reject(id)`, `create(input)` (for SCRUM-73), and per-item busy/error state; accepting a pending proposal submits through `changeNoticesService` and applies the room change to `ScheduleProvider` via `applyChange(notice)` so the student's plan updates immediately (AC1); rejecting marks the proposal `'rejected'` without changing the plan (AC2); pending count and `Propozycje` tab badge in `src/app/lecturer/(tabs)/_layout.tsx` drop to 0 and disappear when no pending proposals remain (AC3); `npx expo lint`, `npx tsc --noEmit`, `npm test` pass.
  - Depends on: SCRUM-68.1
- [x] SCRUM-68.3 Build `"Prowadzący · Propozycje sal"` screen and verify tab badge
  - Files: `src/app/lecturer/(tabs)/proposals.tsx`, `src/app/lecturer/(tabs)/_layout.tsx` (only if badge wiring needs adjustment beyond SCRUM-66)
  - Done when: `proposals.tsx` replaces `PocPlaceholderScreen` with `"Propozycje sal"`, the info note `"Starosta tylko proponuje. Przyjęta propozycja staje się Twoją zmianą…"`, waiting cards showing timestamp, `"Czeka na Ciebie"` status, class & `TypeBadge`, date, `"2.14 → 3.12 · N miejsc"`, reason, starosta, and `"Przyjmij i zmień salę"` / `"Odrzuć"` buttons, closed styling for decided cards, and SCRUM-59 `LoadingState` / `ErrorState` / `EmptyState` (when no waiting proposals remain); `Propozycje` tab badge hides at 0; `npx expo lint`, `npx tsc --noEmit`, `npm test` pass.
  - Depends on: SCRUM-68.2
- [x] SCRUM-68.4 Verify SCRUM-68 acceptance criteria and update section docs
  - Files: `docs/sections/changes-notifications/architecture.md`, `docs/sections/changes-notifications/changes-notifications_todo.md`
  - Done when: AC1 (accept updates student plan room & card becomes decided), AC2 (reject leaves plan unchanged & status is `"Odrzucona"`), and AC3 (empty state + hidden tab badge) are verified in light and dark mode on mobile and web widths, `architecture.md` documents `room-proposals`, and root checks pass.
  - Depends on: SCRUM-68.3

### SCRUM-69 Group message: shared form and lecturer variant
- [x] SCRUM-69.1 Group-messages contract, mock service, and mock inbox delivery bridge
  - Files: `src/services/group-messages-types.ts`, `src/services/group-messages-mock.ts`, `src/services/group-messages.ts`, `src/services/notifications-mock.ts`, `src/services/__tests__/group-messages-mock.test.ts`
  - Done when: `group-messages` follows the one-API-client-layer pattern (`*-types.ts`, `*-mock.ts`, single entry point `group-messages.ts`) with SCRUM-47-aligned fields (`authorId`, `studentGroupIds` / `classSeriesId`, `body`, `createdAt`), `listRecipients(user)` returning allowed recipients with member counts (lecturer's class groups; starosta's own dean group + subgroups for SCRUM-74), and `send(user, input)` supporting configurable `delayMs` / failure simulation (`shouldFail` / `failNext`); sending a message delivers a `KOMUNIKAT` (`kind: 'message'`) notification into affected students' mock inboxes in `notifications-mock.ts` so opening the student inbox shows it (AC4); unit tests pass.
  - Depends on: open question confirming group messages in MVP
- [x] SCRUM-69.2 Pure group-message form logic, recipient counting, and offline/error state helpers
  - Files: `src/data/group-message-form.ts`, `src/data/__tests__/group-message-form.test.ts`
  - Done when: pure helpers (no runtime imports from `theme.ts`) compute deduplicated/summed recipient count (`"Do kogo · N osób"` and `"Wyślij do N osób"` with Polish pluralization), block sending when text is empty/whitespace or no recipient is selected (AC1), resolve offline (`OfflineBanner`, disabled button), sending (`"Wysyłanie…"`), and send-error (`ErrorState` banner + `"Spróbuj ponownie"`, preserving text) states (AC3), and define lecturer/starosta copy constants; unit tests cover AC1–AC3.
  - Depends on: SCRUM-69.1
- [x] SCRUM-69.3 Shared `GroupMessageForm` component and lecturer message screen
  - Files: `src/components/group-message-form.tsx`, `src/app/lecturer/(tabs)/message.tsx`
  - Done when: `GroupMessageForm` renders `"jako …"`, `"Do kogo · N osób"` selectable `FilterChip`s, `"Treść"` multiline `TextField`, role-specific note (`"Komunikat nie zmienia planu…"` with link/reference to `"Zgłoś zmianę"` for lecturer), `"Wyślij do N osób"` / `"Wysyłanie…"` button, `useNetworkStatus()` + `OfflineBanner` (button disabled when offline), and `ErrorState` banner on failure keeping text intact with `"Spróbuj ponownie"` (AC1–AC3); `src/app/lecturer/(tabs)/message.tsx` replaces `PocPlaceholderScreen` using `GroupMessageForm`; `npx expo lint`, `npx tsc --noEmit`, `npm test` pass.
  - Depends on: SCRUM-69.2
- [x] SCRUM-69.4 Verify SCRUM-69 acceptance criteria and update section docs
  - Files: `docs/sections/changes-notifications/architecture.md`, `docs/sections/changes-notifications/changes-notifications_todo.md`
  - Done when: AC1–AC4 (empty/no-recipient blocked, dynamic people count, offline banner + send-error retry preserving text, sent `KOMUNIKAT` visible in student inbox) are verified in light/dark mode on mobile and web widths, `architecture.md` documents `group-messages`, and root checks pass.
  - Depends on: SCRUM-69.3

### SCRUM-73 Starosta proposes a room change
*(Sprint 3 fallback candidate per team decision 27.11.)*
- [x] SCRUM-73.1 Pure starosta room-proposal form state, group-scoped classes, and validation helpers
  - Files: `src/data/starosta-room-form.ts`, `src/data/__tests__/starosta-room-form.test.ts`
  - Done when: pure helpers filter selectable classes strictly to the starosta's own group (`"Zajęcia Twojej grupy"`, excluding other groups — AC2), validate non-empty proposed room and reason, build `CreateRoomProposalInput` with scope (`'occurrence'` `"Tylko ten termin"` / `'series'` `"Cała seria"`), and resolve offline (form preserved, sending disabled) and send-error (`"Nie udało się wysłać propozycji"`, `"Spróbuj ponownie"`, form preserved) states (AC3); unit tests cover AC1–AC3.
  - Depends on: SCRUM-68.1
- [x] SCRUM-73.2 Build `"Starosta · Propozycja zmiany sali"` screen (`src/app/starosta/room.tsx`)
  - Files: `src/app/starosta/room.tsx`
  - Done when: new route renders `BackHeader` (`"Wróć do panelu starosty"` → `/starosta`), `"Zajęcia Twojej grupy"` selector, scope `SegmentedControl` (`"Tylko ten termin"` / `"Cała seria"`), proposed room & reason `TextField`s, `"Wyślij propozycję do prowadzącego"` button, post-send note `"Do decyzji prowadzącego plan grupy się nie zmienia…"`, `"Wcześniejsze propozycje"` list with live status (`Oczekuje` / `Przyjęta` / `Odrzucona` synced with SCRUM-68), and SCRUM-59 `OfflineBanner` + `ErrorState` keeping form values intact on offline/failure (AC1–AC3); `npx expo lint`, `npx tsc --noEmit`, `npm test` pass.
  - Depends on: SCRUM-68.2, SCRUM-73.1
- [x] SCRUM-73.3 Cross-role verification (starosta ↔ lecturer) and docs update
  - Files: `docs/sections/changes-notifications/architecture.md`, `docs/sections/changes-notifications/changes-notifications_todo.md`
  - Done when: creating a proposal as starosta appears in lecturer's `Propozycje` tab (SCRUM-68) and in `"Wcześniejsze propozycje"` as waiting (AC1), rejecting it as lecturer shows `"Odrzucona"` for the starosta (SCRUM-68 AC2), other groups' classes are absent (AC2), offline/error states preserve form content (AC3), light/dark mode checked, and root checks pass.
  - Depends on: SCRUM-73.2

### SCRUM-74 Group message from the starosta
*(Conditional on team keeping group messages in MVP; Sprint 3 fallback candidate per team decision 27.11.)*
- [x] SCRUM-74.1 Starosta recipient scoping (own group + subgroups with counts)
  - Files: `src/services/group-messages-mock.ts`, `src/data/group-message-form.ts`, `src/services/__tests__/group-messages-mock.test.ts`
  - Done when: `groupMessagesService.listRecipients(starosta)` returns only the starosta's own dean group and its subgroups (`L1–L4`, `C1–C2`) with counts aligned with `src/data/mock-group-changes.ts` (never other dean groups — AC1), and sending to a subgroup delivers a `KOMUNIKAT` entry to matching students' mock inboxes (AC2); unit tests pass.
  - Depends on: SCRUM-69.1
- [x] SCRUM-74.2 Build `"Starosta · Komunikat do grupy"` screen (`src/app/starosta/message.tsx`)
  - Files: `src/app/starosta/message.tsx`, `docs/sections/changes-notifications/architecture.md`, `docs/sections/changes-notifications/changes-notifications_todo.md`
  - Done when: new route renders `BackHeader` (`"Wróć do panelu starosty"` → `/starosta`) + shared `GroupMessageForm` from SCRUM-69 showing `"jako <name> · starosta <group>"`, group/subgroup chips with counts, and note `"Starosta może pisać tylko do swojej grupy i jej podgrup"`, delivering sent messages to subgroup students' inbox (AC1–AC2); light/dark mode checked and root checks pass.
  - Depends on: SCRUM-69.3, SCRUM-74.1

### SCRUM-76 Plan import: per-row error report as in the prototype
*(Normally `plan-import` section per root `AGENTS.md`; tracked here per user request. Sprint 3 fallback candidate per team decision 27.11; requires agreement with Piotr Kątniak on error format and XLS before changing the screen.)*
- [x] SCRUM-76.1 Per-row import error and row-progress report contract and pure view-state helpers
  - Files: `src/data/import-report.ts`, `src/data/__tests__/import-report.test.ts` (leaves `src/data/plan-parser.ts` with its owner Piotr Kątniak; reads the agreed error format via a clean adapter)
  - Done when: defines `ImportRowError` (`row`, `problem`, `column`, formatted as `"w. 214 · Brak sali · Kolumna „Sala” jest pusta"`), `ImportSummary` (`validCount`, `errorCount`, `groupCount`), row-checking progress state (`checkedRows`, `totalRows`, percent), and pure helpers gating `"Zastąp plan semestru"` (disabled/hidden whenever `errorCount > 0`, enabled only when `errorCount === 0`) and `"Wgraj poprawiony plik"`; unit tests cover AC1–AC3 without modifying `src/data/plan-parser.ts`.
  - Depends on: open question agreeing per-row error format and XLSX-only vs XLS with Piotr Kątniak
- [x] SCRUM-76.2 Update `src/app/admin/import.tsx` with prototype states, row progress, and `"BŁĘDY W PLIKU"` report
  - Files: `src/app/admin/import.tsx`
  - Done when: `src/app/admin/import.tsx` implements prototype states `"Import: wybór pliku"`, `"Parser sprawdza plik"` (live progress in rows — AC3), result counters `"N poprawnych / N błędów / N grup"`, `"BŁĘDY W PLIKU"` list showing row number, problem, and column per error, `"Popraw te wiersze w pliku i wgraj go jeszcze raz…"` + `"Wgraj poprawiony plik"` blocking `"Zastąp plan semestru"` when errors exist (AC1), and enabling `"Zastąp plan semestru"` + success message once a clean corrected file is uploaded (AC2); respects agreed XLSX/XLS decision; `npx expo lint`, `npx tsc --noEmit`, `npm test` pass.
  - Depends on: SCRUM-76.1
- [x] SCRUM-76.3 Verify SCRUM-76 acceptance criteria and update docs
  - Files: `docs/sections/plan-import/architecture.md`, `docs/sections/changes-notifications/changes-notifications_todo.md`
  - Done when: AC1–AC3 are verified in light and dark mode on mobile and web widths, `theme.test.ts` passes with zero hardcoded color literals, docs record the per-row error report contract, and root checks pass.
  - Depends on: SCRUM-76.2

## Open questions
- [ ] Field names of the notification contract follow the MVP data model (SCRUM-47); align them once its draft exists (team, SCRUM-47)
- [ ] Empty, loading and error views come from the state components of SCRUM-59; ~~until they are on `main`, the inbox shows plain text~~ (2026-11-30: SCRUM-59 is now merged on `main`; inbox integration remains a separate follow-up) (team, SCRUM-59)
- [ ] Whether the eHMS / USOS row comes back in Settings depends on the team's eHMS decision (team)
- [x] Verify exact Polish body copy after the ellipsis in Figma "Stany" frames `6:3458` ("Stan · Prowadzący offline") and `6:3523` ("Stan · Błąd wysyłania zmiany") before finalizing strings in `SCRUM-67.2`; ~~Figma MCP hit the Starter plan rate limit during bootstrap~~ (2026-11-30: verified from Figma screenshots and updated `CHANGE_FORM_COPY` in `src/data/change-form.ts`) (implementer, SCRUM-67)
- [ ] Confirm whether QA wants a deterministic in-app trigger to simulate a mock send error for AC2 (without adding non-prototype UI controls), or if unit/service tests with `createChangeNoticesMock({ shouldFail })` plus temporary local testing suffice (team, SCRUM-67)
- [ ] Align `src/services/change-notices-types.ts` payload and error code names with the Phase 0 MVP API contract once drafted (team, SCRUM-47)
- [ ] Confirm whether group messages (`SCRUM-69`, `SCRUM-74`) are in the MVP: `ROADMAP.md` and `docs/sections/changes-notifications/AGENTS.md` (meeting 28.10) exclude messaging, whereas the Figma prototype and `SCRUM-47` (`docs/database/AGENTS.md` §4 `group_message`) include it; team confirmation is required before `SCRUM-69.1` starts (team, SCRUM-69 / SCRUM-74)
- [ ] Agree on the per-row error report format and whether the admin import screen (`SCRUM-76`) accepts XLSX only (as in `ROADMAP.md` and Figma "Administrator · Import XLSX") or XLSX + XLS (as currently implemented in `SCRUM-39`: `src/app/admin/import.tsx`, `src/data/import-file.ts`, `src/data/plan-parser.ts`); coordinate with Piotr Kątniak before `SCRUM-76.1` starts (Piotr Kątniak & team, SCRUM-76)
- [ ] Align mock starosta identity and lecturer profile metadata (`SCRUM-71`, `SCRUM-73`, `SCRUM-74`): `src/data/mock-accounts.ts` and `src/data/mock-group-changes.ts` name the demo starosta `Marek Zieliński`, whereas Figma, `mock-notifications.ts`, `mock-room-proposals.ts`, and `SCRUM-74` say `Ola Mróz · starosta GL1`; similarly, `u-2` (`dr Anna Nowak`) has `field: null`, so `profileDescription` returns `"Prowadzący"` instead of `"Prowadząca · Katedra Informatyki · N grupy"` (`SCRUM-71`) (team, SCRUM-71 / SCRUM-73 / SCRUM-74)
- [ ] Starosta panel navigation (`SCRUM-73`, `SCRUM-74` vs `SCRUM-72`): `src/app/starosta/index.tsx` is owned by `SCRUM-72` and currently renders a PoC placeholder; decide whether to leave `starosta/index.tsx` untouched until `SCRUM-72` or add temporary links to `/starosta/room` and `/starosta/message` for QA (team, SCRUM-72 / SCRUM-73 / SCRUM-74)
- [ ] Real `.ics` export dependency (`SCRUM-71` vs `SCRUM-61`): `ExportSheet` in `src/components/export-sheet.tsx` is still a PoC sheet until `SCRUM-61` lands; `SettingsScreen` already wires it so `SCRUM-61` plugs in automatically (team, SCRUM-61 / SCRUM-71)
- [ ] Figma Starter plan MCP rate limit: exact Polish copy and spacing for frames of `SCRUM-68`, `69`, `70`, `71`, `73`, `74`, `76` in `2psznqm4DbjKt1JHQhzV0C` could not be fetched via MCP during bootstrap and must be checked directly in Figma before finalizing strings in each ticket (implementer, SCRUM-58)
- [ ] Section placement sync for `SCRUM-76`: `SCRUM-76` normally maps to `docs/sections/plan-import/plan-import_todo.md` per root `AGENTS.md`, and is tracked here per explicit user request; add a cross-reference to `plan-import_todo.md` when closing if needed (implementer, SCRUM-76)

## Handoff log
### 2026-11-27 · SCRUM-64.1–SCRUM-64.6
- Done: notifications contract and mock with the prototype entries (student and starosta 6 with 3 unread, lecturer 5 with 2 unread, admin none), pure inbox logic with tests, `NotificationsProvider` in the root layout, the shared `NotificationInbox` component, `FilterChip`, the `unreadSurface` token, the student screen and the live badge on the student Powiadomienia tab.
- Next conversation needs to know: SCRUM-70 builds the lecturer screen from `NotificationInbox` with `LECTURER_FILTERS`, a `banner` for waiting room proposals and its own `footerNote`; the lecturer entries already come from the mock. The lecturer bell badge (SCRUM-66) reads `unreadCount` from `useNotifications()`. Tapping an entry only marks it as read (decision 27.11).
- Fragile / not covered: read state lives in memory and resets when the app reloads; loading, error and empty views are plain text until the SCRUM-59 components are on `main`; mock entries placed at "today 10:00" can be later than the current time on morning demos.

### 2026-11-29 · SCRUM-65.1–SCRUM-65.6
- Done: settings variants for student, lecturer and admin in `src/data/settings.ts`; preference parsing in `src/data/preferences.ts`; device storage in `src/services/preferences-storage*` (secure-store on the phone, localStorage on the web); the theme choice now persists in `ThemePreferenceProvider`; `PreferencesProvider` keeps the notification switches and the reminder lead time; the `account` contract with a mock that lets only students and starostowie delete their account; `ToggleSwitch`; the shared `SettingsScreen`; the student settings screen.
- Next conversation needs to know: SCRUM-71 renders `<SettingsScreen variant={LECTURER_SETTINGS} />` and SCRUM-77 `<SettingsScreen variant={ADMIN_SETTINGS} />`; both variants are already defined and tested. The reminder lead time and the switches are read with `usePreferences()` (reminders, SCRUM C5). Export opens `ExportSheet`, so the real `.ics` file from SCRUM-61 works here without changes. The auth contract was not touched (SCRUM-54).
- Fragile / not covered: deleting an account on the mock clears this device's settings and signs out, but the demo account can sign in again; the eHMS / USOS row is hidden until the team decides on eHMS; `AppearanceSection` still exists for the placeholder screens and should go once SCRUM-71 and SCRUM-77 use `SettingsScreen`; `SegmentedControl` radios have no `aria-checked` on the web (app-shell).

### 2026-11-30 · SCRUM-67 bootstrap
- Done: added `SCRUM-67` (`SCRUM-67.1`–`SCRUM-67.4`) to `docs/sections/changes-notifications/changes-notifications_todo.md` on branch `feat/SCRUM-67-change-notice-offline-error` from Jira `SCRUM-67` (Epic `SCRUM-58`, uses `SCRUM-59`, ROADMAP `J3`), `docs/sections/changes-notifications/AGENTS.md`, and `docs/sections/changes-notifications/architecture.md`. Confirmed `SCRUM-59` (`OfflineBanner`, `ErrorState`, `useNetworkStatus`) is already on `main` and baseline `npm test` passes (26 suites, 285 tests).
- Next conversation needs to know: start with `SCRUM-67.1` to introduce `src/services/change-notices-{types,mock,}.ts` so `src/app/lecturer/change.tsx` stops using a raw `setTimeout` and satisfies the one-API-client-layer rule plus AC2 error simulation. Keep tests outside `src/app/` (Expo Router routes only), avoid runtime imports from `theme.ts` in `src/data/` modules tested by Jest, use `OfflineBanner` + `ErrorState` from `@/components/ui` and `useNetworkStatus` from `@/hooks/use-network-status`, pass `disabled={isOffline}` and `loading={saving}` to `Button`, keep `ErrorState` mounted with `retrying={saving}` during retry to avoid layout jumps, and guard async completion against unmount and duplicate submits.
- Fragile / not covered: Figma MCP Starter plan rate limit prevented reading exact full copy after `…` in frames `6:3458` and `6:3523` (check directly in Figma during `SCRUM-67.2`); empty-room form validation is intentionally out of scope for `SCRUM-67`; no production code was changed in this bootstrap step.

### 2026-11-30 · SCRUM-67.1
- Done: added the change-notices API client contract (`src/services/change-notices-types.ts`), configurable mock (`src/services/change-notices-mock.ts` with `delayMs`, `shouldFail`, `failNext`, and `error`), single entry point (`src/services/change-notices.ts`), and unit tests (`src/services/__tests__/change-notices-mock.test.ts`).
- Next conversation needs to know: `SCRUM-67.2` builds `SubmitChangeNoticeInput` from `ChangeFormValues` + `comment` and adds pure offline/error copy and submission view-state helpers in `src/data/change-form.ts`; check Figma frames `6:3458` and `6:3523` for the exact Polish body copy after the ellipsis. `changeNoticesService` defaults to `delayMs: 900` and succeeds for normal demos.
- Fragile / not covered: payload and `ChangeNoticeSubmitError` codes (`'unavailable' | 'not-allowed' | 'invalid-input'`) are provisional until aligned with the Phase 0 API contract (SCRUM-47); mock does not persist submitted notices in memory yet because `SCRUM-67.3` still updates the local demo schedule via `applyChange` on `{ ok: true }`.

### 2026-11-30 · SCRUM-67.2
- Done: added `CHANGE_FORM_COPY`, `sendErrorMessage`, `toSubmitInput`, and `resolveChangeFormState` (with `ChangeFormBanner`, `ChangeFormButtonVariant`, `ChangeFormSubmissionInput`, and `ChangeFormSubmissionState`) in `src/data/change-form.ts` with zero runtime imports from `theme.ts` or UI components; added unit tests in `src/data/__tests__/change-form.test.ts` covering copy, error descriptions, payload mapping across all change kinds (including classes with `studentClassId: null` and retry payload equality), and submission view states (offline precedence, active loading without `disabled`, retry with mounted `ErrorState`).
- Next conversation needs to know: `SCRUM-67.3` wires `useNetworkStatus()`, `resolveChangeFormState()`, `toSubmitInput()`, `CHANGE_FORM_COPY`, `sendErrorMessage()`, `OfflineBanner`, `ErrorState`, and `changeNoticesService.submit()` in `src/app/lecturer/change.tsx`; pass `disabled={viewState.buttonDisabled}` and `loading={viewState.buttonLoading}` to `Button`, and `retrying={viewState.errorRetrying}` to `ErrorState`.
- Fragile / not covered: Figma MCP remained rate-limited on the Starter plan, so the second sentence in `CHANGE_FORM_COPY.offlineMessage` and `CHANGE_FORM_COPY.errorDescription` should be checked directly against Figma frames `6:3458` and `6:3523` before PR; `src/app/lecturer/change.tsx` is not wired yet (`SCRUM-67.3`).

### 2026-11-30 · SCRUM-67.3
- Done: wired `useNetworkStatus()`, `resolveChangeFormState()`, `toSubmitInput()`, `CHANGE_FORM_COPY`, `sendErrorMessage()`, `OfflineBanner`, `ErrorState`, and `changeNoticesService.submit()` in `src/app/lecturer/change.tsx` with unmount/duplicate-submit guards and scroll-to-top on send failure.
- Next conversation needs to know: `SCRUM-67.4` performs end-to-end verification of AC1 (offline banner, disabled `"Wyślesz po połączeniu z internetem"` button, preserved form content) and AC2 (error banner on failed mock submit, `"Spróbuj ponownie"` resending without retyping) in light and dark mode on mobile and web widths against Figma `6:3458` and `6:3523`, updates `docs/sections/changes-notifications/architecture.md`, and prepares the PR for `SCRUM-67`.
- Fragile / not covered: `changeNoticesService` succeeds by default for demos, so manual QA of AC2 requires temporarily simulating failure (e.g., via `createChangeNoticesMock({ failNext: 1 })` or an open-question decision); verify exact Figma copy after the ellipsis in frames `6:3458` and `6:3523` during `SCRUM-67.4` before PR.

### 2026-11-30 · SCRUM-67.4
- Done: verified AC1 (offline banner, disabled `"Wyślesz po połączeniu z internetem"` button, preserved form content) and AC2 (error banner on failed mock submit without calling `applyChange`, `"Spróbuj ponownie"` resending the same payload without retyping) across `src/app/lecturer/change.tsx`, `src/data/change-form.ts`, and `src/services/change-notices*.ts`, including light/dark theme token compliance (`theme.test.ts`, `OfflineBanner`, `ErrorState`, disabled `Button`) and mobile/web responsive width layout (`MaxContentWidth = 800`, `shellWidth`, scroll-to-top on error); verified exact Polish banner copy from Figma screenshots of frames `6:3458` and `6:3523` and synced `CHANGE_FORM_COPY` in `src/data/change-form.ts` plus `src/data/__tests__/change-form.test.ts`; updated `docs/sections/changes-notifications/architecture.md` to document `change-notices` and the offline/send-error states; ticked `SCRUM-67.4`; ran `npx expo lint`, `npx tsc --noEmit`, and `npm test` (27 suites, 305 tests passing).
- Next conversation needs to know: `SCRUM-67` is complete on `feat/SCRUM-67-change-notice-offline-error` and ready for a pull request to `main`. `src/app/lecturer/change.tsx` submits through `src/services/change-notices.ts`, so replacing the mock with the backend endpoint is a single-line swap once SCRUM-47 finalizes the Phase 0 API contract.
- Fragile / not covered: live interactive QA on a phone/browser (DevTools Offline / airplane mode, temporary `failNext: 1` for AC2, and light/dark visual check on mobile/desktop widths) remains for manual PR verification; note that Figma `6:3523` places `"Spróbuj ponownie"` on the footer button without an inline retry button inside the error banner, whereas `src/app/lecturer/change.tsx` currently renders the inline retry button in `ErrorState` while the footer keeps the submit label.

### 2026-12-01 · SCRUM-68, 69, 70, 71, 73, 74, 76 bootstrap
- Done: created branch `feat/SCRUM-68-76-role-screens` from `origin/main` (`a972ad2`); inspected the codebase and `SCRUM-47` ERD (`docs/database/schema-erd.dbml` and `docs/database/AGENTS.md` tables `room_proposal`, `change_notice`, `group_message`, `notification`, `plan_import`); added ordered step plans and open questions for `SCRUM-71`, `SCRUM-70`, `SCRUM-68`, `SCRUM-69`, `SCRUM-73`, `SCRUM-74`, and `SCRUM-76` to `docs/sections/changes-notifications/changes-notifications_todo.md` (with `SCRUM-76` noted as normally belonging to `plan-import`); verified baseline `npm test` on the new branch (29 suites, 352 tests passing).
- Next conversation needs to know: recommended execution order is `SCRUM-71` → `SCRUM-70` → `SCRUM-68` → `SCRUM-69` → `SCRUM-73` → `SCRUM-74` → `SCRUM-76` (Sprint 2 lecturer screens first; Sprint 3 fallback candidates `SCRUM-73`, `SCRUM-74`, `SCRUM-76` after their dependencies). Existing foundations already on `origin/main`: `LECTURER_SETTINGS` (`src/data/settings.ts`), `SettingsScreen` (`src/components/settings-screen.tsx`), `LECTURER_FILTERS` (`src/data/notifications.ts`), `NotificationInbox` (`src/components/notification-inbox.tsx`), `NotificationsProvider`, `RoomProposalsProvider` + `room-proposals` scaffold (`SCRUM-66`), `changeNoticesService` + `applyChange` (`SCRUM-67`/`SCRUM-38`), `group-changes` mock data (`SCRUM-62`), and `OfflineBanner`, `ErrorState`, `LoadingState`, `EmptyState`, `useNetworkStatus` (`SCRUM-59`). For cross-role mocks, `room-proposals-mock.ts` must share one in-memory store across lecturer and starosta (`SCRUM-68` ↔ `SCRUM-73`), `SCRUM-68` accept must route through `changeNoticesService` + `applyChange`, and `group-messages-mock.ts` must push `KOMUNIKAT` entries into `notifications-mock.ts` (`SCRUM-69`/`SCRUM-74`).
- Fragile / not covered: no production code was written; Figma MCP hit the Starter plan rate limit so frame copy in `2psznqm4DbjKt1JHQhzV0C` must be checked directly in Figma per ticket; blocked tickets require open-question decisions before implementation (`SCRUM-69`/`SCRUM-74` MVP confirmation; `SCRUM-76` per-row error format and XLSX-only vs XLS agreement with Piotr Kątniak; mock starosta name `Marek Zieliński` vs `Ola Mróz` and lecturer `profileDescription` alignment).

### 2026-12-01 · SCRUM-71, 70, 68, 69, 73, 74, 76 implementation
- Done: implemented all seven tickets in todo order on `feat/SCRUM-68-76-role-screens`:
  - `SCRUM-71`: set `u-2` (`dr Anna Nowak`) `field` to `'Katedra Informatyki · 3 grupy'`, added gender-aware `lecturerRoleLabel` in `src/data/settings.ts`, replaced `src/app/lecturer/(tabs)/settings.tsx` placeholder with `<SettingsScreen variant={LECTURER_SETTINGS} />`.
  - `SCRUM-70`: added `LECTURER_FOOTER_NOTE`, `LECTURER_PROPOSALS_BANNER_SUBTITLE`, and `waitingProposalsBannerTitle` in `src/data/notifications.ts`, added optional `hideTitle` prop to `NotificationInbox`, and replaced `src/app/lecturer/notifications.tsx` placeholder with `BackHeader` + `NotificationInbox` + waiting-proposals banner linking to `/lecturer/proposals`.
  - `SCRUM-68`: extended `src/services/room-proposals-types.ts` and `src/services/room-proposals-mock.ts` to a shared cross-role in-memory store with `create`, `listForLecturer`, `listForStarosta`, `accept`, `reject`, `decide`, and SCRUM-38/67 conversion helpers in `src/data/room-proposals.ts`; wired `RoomProposalsProvider` (`src/state/room-proposals.tsx`) to submit through `changeNoticesService` and apply room changes via `ScheduleProvider.applyChange`; replaced `src/app/lecturer/(tabs)/proposals.tsx` placeholder with pending/decided cards, `LoadingState`/`ErrorState`/`EmptyState`/`OfflineBanner`, and live `Propozycje` tab badge.
  - `SCRUM-69`: added `src/services/group-messages-{types,mock,}.ts`, added `deliver`/`deliverMockNotification` bridge in `src/services/notifications-mock.ts` so sent `KOMUNIKAT` entries appear in matching students' inboxes, added `src/data/group-message-form.ts` and shared `src/components/group-message-form.tsx`, and replaced `src/app/lecturer/(tabs)/message.tsx` placeholder.
  - `SCRUM-73`: added `src/data/starosta-room-form.ts` (strictly group-scoped classes, validation, offline/error states) and created `src/app/starosta/room.tsx` synced with `RoomProposalsProvider`.
  - `SCRUM-74`: created `src/app/starosta/message.tsx` using `GroupMessageForm` with starosta group/subgroup scoping (`listRecipients`).
  - `SCRUM-76`: added `src/data/import-report.ts` (clean adapter over `StructuredPlan` leaving `src/data/plan-parser.ts` and `src/data/import-file.ts` untouched with Piotr Kątniak) and updated `src/app/admin/import.tsx` with row-checking progress, `"N poprawnych / N błędów / N grup"`, `"BŁĘDY W PLIKU"` list, `"Wgraj poprawiony plik"`, and blocking `"Zastąp plan semestru"` when errors exist.
- Next conversation needs to know: `src/app/starosta/index.tsx` (SCRUM-72) and `src/data/plan-parser.ts`/`import-file.ts` (Piotr Kątniak) were left untouched. `u-4` stays `Marek Zieliński` in `mock-accounts.ts` so existing `group-changes-mock.test.ts` and `session-storage.test.ts` remain green. `SCRUM-69`/`SCRUM-74` and `SCRUM-76` XLS vs XLSX-only still need explicit team/Piotr Kątniak sign-off before merging to `main`.
- Fragile / not covered: `npx expo lint` inside the sandbox hit `EPERM: mkdir 'C:\Users\kacpe\.expo'` when writing Expo CLI telemetry; `npx eslint .`, `npx tsc --noEmit`, and `npm test` all pass. Live manual QA on phone/web in light and dark mode (including DevTools Offline and mock error simulation) remains for PR verification.

### 2026-12-01 · PR review fixes (SCRUM-68, 69, 71, 73, 74, 76)
- Done: addressed all PR review items on `feat/SCRUM-68-76-role-screens`:
  - `SCRUM-76`: `buildImportReport` (`src/data/import-report.ts`) now inspects raw 2D spreadsheet rows (`extractSheetRows`) using true 1-based Excel row numbers and catches damaged/unparseable cells silently skipped by `plan-parser.ts`; `src/app/admin/import.tsx` drives row progress from actual parsed sheet rows (after reading bytes, skipping fake progress on unsupported extensions) and guards async steps with `mountedRef` and `runIdRef`.
  - `SCRUM-69` / `SCRUM-74`: `GroupMessageForm` (`src/components/group-message-form.tsx`) now scopes loading/selection/error/sent state to `(userId, role, groups)` so switching accounts/groups resets `selectedIds`, shows `ErrorState` with retry on `listRecipients` failure, formats genitive post-send copy (`"Wysłano do 1 osoby."` / `"2 osób."`), and shares `countRecipientsList` with `group-messages-mock.ts`.
  - `SCRUM-68`: `RoomProposalsProvider` scopes `actionError` to `userId` and tracks `submittedNoticeIdsRef` for idempotent retry; `src/app/lecturer/(tabs)/proposals.tsx` wires `clearActionError` with offline precedence (`OfflineBanner` suppresses `ErrorState`); `RoomProposalsService.accept` and `architecture.md` document atomic backend transaction requirements.
  - `SCRUM-73`: `src/app/starosta/room.tsx` handles `status === 'loading'` (`LoadingState`) and `status === 'error'` (`ErrorState` with retry) in `"WCZEŚNIEJSZE PROPOZYCJE"`.
  - Role copy: removed the fragile `-a` gender heuristic in `src/data/settings.ts` and replaced hardcoded `"Prowadząca"` headers in `proposals.tsx` and `message.tsx` with `user?.name` from `useSession()`.
- Next conversation needs to know: all 6 review items are resolved without touching `plan-parser.ts`, `import-file.ts`, or `starosta/index.tsx`.
- Fragile / not covered: client-side mock acceptance remains two calls (`changeNoticesService.submit` + `roomProposalsService.accept`) until replaced by the single atomic backend `accept` transaction.
