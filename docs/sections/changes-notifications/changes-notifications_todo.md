# changes-notifications todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-27.
Sources: SCRUM-64, SCRUM-70 (lecturer variant, uses the inbox built here), SCRUM-65, SCRUM-71 and SCRUM-77 (lecturer and admin settings, use the screen built here); Figma "Student · Skrzynka powiadomień" (frame 6:912) and "Ustawienia" (frame 6:1072); `StudentPowiadomienia.dc.html` and `StudentKonto.dc.html` in the prototype.

## Current state
Ticket in progress: SCRUM-65 (all steps done, pull request pending; SCRUM-64 merged to main) · Branch: feat/SCRUM-65-account-settings · Next step: none in SCRUM-65; SCRUM-70 adds the lecturer notifications variant, SCRUM-71 and SCRUM-77 add the lecturer and admin settings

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

## Open questions
- [ ] Field names of the notification contract follow the MVP data model (SCRUM-47); align them once its draft exists (team, SCRUM-47)
- [ ] Empty, loading and error views come from the state components of SCRUM-59; until they are on `main`, the inbox shows plain text (team, SCRUM-59)
- [ ] Whether the eHMS / USOS row comes back in Settings depends on the team's eHMS decision (team)

## Handoff log
### 2026-11-27 · SCRUM-64.1–SCRUM-64.6
- Done: notifications contract and mock with the prototype entries (student and starosta 6 with 3 unread, lecturer 5 with 2 unread, admin none), pure inbox logic with tests, `NotificationsProvider` in the root layout, the shared `NotificationInbox` component, `FilterChip`, the `unreadSurface` token, the student screen and the live badge on the student Powiadomienia tab.
- Next conversation needs to know: SCRUM-70 builds the lecturer screen from `NotificationInbox` with `LECTURER_FILTERS`, a `banner` for waiting room proposals and its own `footerNote`; the lecturer entries already come from the mock. The lecturer bell badge (SCRUM-66) reads `unreadCount` from `useNotifications()`. Tapping an entry only marks it as read (decision 27.11).
- Fragile / not covered: read state lives in memory and resets when the app reloads; loading, error and empty views are plain text until the SCRUM-59 components are on `main`; mock entries placed at "today 10:00" can be later than the current time on morning demos.

### 2026-11-29 · SCRUM-65.1–SCRUM-65.6
- Done: settings variants for student, lecturer and admin in `src/data/settings.ts`; preference parsing in `src/data/preferences.ts`; device storage in `src/services/preferences-storage*` (secure-store on the phone, localStorage on the web); the theme choice now persists in `ThemePreferenceProvider`; `PreferencesProvider` keeps the notification switches and the reminder lead time; the `account` contract with a mock that lets only students and starostowie delete their account; `ToggleSwitch`; the shared `SettingsScreen`; the student settings screen.
- Next conversation needs to know: SCRUM-71 renders `<SettingsScreen variant={LECTURER_SETTINGS} />` and SCRUM-77 `<SettingsScreen variant={ADMIN_SETTINGS} />`; both variants are already defined and tested. The reminder lead time and the switches are read with `usePreferences()` (reminders, SCRUM C5). Export opens `ExportSheet`, so the real `.ics` file from SCRUM-61 works here without changes. The auth contract was not touched (SCRUM-54).
- Fragile / not covered: deleting an account on the mock clears this device's settings and signs out, but the demo account can sign in again; the eHMS / USOS row is hidden until the team decides on eHMS; `AppearanceSection` still exists for the placeholder screens and should go once SCRUM-71 and SCRUM-77 use `SettingsScreen`; `SegmentedControl` radios have no `aria-checked` on the web (app-shell).
