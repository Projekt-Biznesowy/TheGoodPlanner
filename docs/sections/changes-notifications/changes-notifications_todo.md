# changes-notifications todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-29.
Sources: SCRUM-65, SCRUM-71 and SCRUM-77 (lecturer and admin settings, use the screen built here); Figma "Ustawienia" (frame 6:1072); `StudentKonto.dc.html` in the prototype.

## Current state
Ticket in progress: SCRUM-65 · Branch: feat/SCRUM-65-account-settings · Next step: SCRUM-65.2

## Steps

### SCRUM-65 Account settings: shared screen and student variant
- [ ] SCRUM-65.1 Settings variants and preference parsing
  - Files: `src/data/preferences.ts`, `src/data/settings.ts`, `src/data/__tests__/preferences.test.ts`, `src/data/__tests__/settings.test.ts`
  - Done when: tests cover parsing broken or old saved preferences, the theme value, initials without academic titles, the profile description per role, when the reminder lead time shows, and the student, lecturer and admin variants.
  - Depends on: none
- [ ] SCRUM-65.2 Preferences stored on the device
  - Files: `src/services/preferences-storage.ts`, `src/services/preferences-storage.web.ts`, `src/services/__tests__/preferences-storage.test.ts`, `src/state/theme-preference.tsx`, `src/state/preferences.tsx`, `src/app/_layout.tsx`
  - Done when: the storage test passes on native and web, and the theme, notification switches and reminder lead time survive an app reload.
  - Depends on: SCRUM-65.1
- [ ] SCRUM-65.3 Account service with mock account deletion
  - Files: `src/services/account-types.ts`, `src/services/account-mock.ts`, `src/services/account.ts`, `src/services/__tests__/account-mock.test.ts`
  - Done when: tests show a student and a starosta can delete their account on the mock, and a lecturer and an admin cannot.
  - Depends on: none
- [ ] SCRUM-65.4 Toggle switch
  - Files: `src/components/ui/toggle-switch.tsx`, `src/components/ui/index.ts`
  - Done when: `ToggleSwitch` is exported from `@/components/ui` and uses only theme tokens.
  - Depends on: none
- [ ] SCRUM-65.5 Shared settings screen
  - Files: `src/components/settings-screen.tsx`
  - Done when: the screen renders any role variant with the prototype sections and the delete-account dialog.
  - Depends on: SCRUM-65.1, SCRUM-65.2, SCRUM-65.3, SCRUM-65.4
- [ ] SCRUM-65.6 Student settings screen
  - Files: `src/app/student/settings.tsx`
  - Done when: the student tab shows the settings from the prototype, changes survive a reload, and deleting the account signs out with default settings.
  - Depends on: SCRUM-65.5

## Open questions
- [ ] Whether the eHMS / USOS row comes back in Settings depends on the team's eHMS decision (team)

## Handoff log
