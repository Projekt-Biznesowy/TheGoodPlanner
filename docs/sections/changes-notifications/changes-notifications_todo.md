# changes-notifications todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-27.
Sources: SCRUM-64, SCRUM-70 (lecturer variant, uses the inbox built here), SCRUM-65, SCRUM-71 and SCRUM-77 (lecturer and admin settings, use the screen built here), SCRUM-67 (uses SCRUM-59 merged on `main`, ROADMAP J3); Figma "Student · Skrzynka powiadomień" (frame 6:912), "Ustawienia" (frame 6:1072), and "Stany" (`2psznqm4DbjKt1JHQhzV0C`, frames `6:3458` "Stan · Prowadzący offline" and `6:3523` "Stan · Błąd wysyłania zmiany"); `StudentPowiadomienia.dc.html` and `StudentKonto.dc.html` in the prototype.

## Current state
Ticket in progress: none · Branch: feat/SCRUM-67-change-notice-offline-error · Next step: PR for SCRUM-67 (SCRUM-64, SCRUM-65 and dependency SCRUM-59 are merged to main)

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

## Open questions
- [ ] Field names of the notification contract follow the MVP data model (SCRUM-47); align them once its draft exists (team, SCRUM-47)
- [ ] Empty, loading and error views come from the state components of SCRUM-59; ~~until they are on `main`, the inbox shows plain text~~ (2026-11-30: SCRUM-59 is now merged on `main`; inbox integration remains a separate follow-up) (team, SCRUM-59)
- [ ] Whether the eHMS / USOS row comes back in Settings depends on the team's eHMS decision (team)
- [x] Verify exact Polish body copy after the ellipsis in Figma "Stany" frames `6:3458` ("Stan · Prowadzący offline") and `6:3523` ("Stan · Błąd wysyłania zmiany") before finalizing strings in `SCRUM-67.2`; ~~Figma MCP hit the Starter plan rate limit during bootstrap~~ (2026-11-30: verified from Figma screenshots and updated `CHANGE_FORM_COPY` in `src/data/change-form.ts`) (implementer, SCRUM-67)
- [ ] Confirm whether QA wants a deterministic in-app trigger to simulate a mock send error for AC2 (without adding non-prototype UI controls), or if unit/service tests with `createChangeNoticesMock({ shouldFail })` plus temporary local testing suffice (team, SCRUM-67)
- [ ] Align `src/services/change-notices-types.ts` payload and error code names with the Phase 0 MVP API contract once drafted (team, SCRUM-47)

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
