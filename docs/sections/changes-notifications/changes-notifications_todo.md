# changes-notifications todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-29.
Sources: SCRUM-65, SCRUM-71 and SCRUM-77 (lecturer and admin settings, use the screen built here); Figma "Ustawienia" (frame 6:1072); `StudentKonto.dc.html` in the prototype.

## Current state
Ticket in progress: SCRUM-65 (all steps done, pull request pending) · Branch: feat/SCRUM-65-account-settings · Next step: none in SCRUM-65; SCRUM-71 and SCRUM-77 add the lecturer and admin settings

## Steps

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
- [ ] Whether the eHMS / USOS row comes back in Settings depends on the team's eHMS decision (team)

## Handoff log
### 2026-11-29 · SCRUM-65.1–SCRUM-65.6
- Done: settings variants for student, lecturer and admin in `src/data/settings.ts`; preference parsing in `src/data/preferences.ts`; device storage in `src/services/preferences-storage*` (secure-store on the phone, localStorage on the web); the theme choice now persists in `ThemePreferenceProvider`; `PreferencesProvider` keeps the notification switches and the reminder lead time; the `account` contract with a mock that lets only students and starostowie delete their account; `ToggleSwitch`; the shared `SettingsScreen`; the student settings screen.
- Next conversation needs to know: SCRUM-71 renders `<SettingsScreen variant={LECTURER_SETTINGS} />` and SCRUM-77 `<SettingsScreen variant={ADMIN_SETTINGS} />`; both variants are already defined and tested. The reminder lead time and the switches are read with `usePreferences()` (reminders, SCRUM C5). Export opens `ExportSheet`, so the real `.ics` file from SCRUM-61 works here without changes. The auth contract was not touched (SCRUM-54).
- Fragile / not covered: deleting an account on the mock clears this device's settings and signs out, but the demo account can sign in again; the eHMS / USOS row is hidden until the team decides on eHMS; `AppearanceSection` still exists for the placeholder screens and should go once SCRUM-71 and SCRUM-77 use `SettingsScreen`; `SegmentedControl` radios have no `aria-checked` on the web (app-shell).
