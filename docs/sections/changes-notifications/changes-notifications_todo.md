# changes-notifications todo

Epic: SCRUM-58 Role screens: every app screen working on mock data · Created 2026-11-27.
Sources: SCRUM-64 (this section's first ticket), SCRUM-70 (lecturer variant, uses the inbox built here); Figma "Student · Skrzynka powiadomień" (frame 6:912); `StudentPowiadomienia.dc.html` in the prototype.

## Current state
Ticket in progress: SCRUM-64 (all steps done, pull request pending) · Branch: feat/SCRUM-64-notification-inbox · Next step: none in SCRUM-64; SCRUM-70 adds the lecturer variant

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

## Open questions
- [ ] Field names of the notification contract follow the MVP data model (SCRUM-47); align them once its draft exists (team, SCRUM-47)
- [ ] Empty, loading and error views come from the state components of SCRUM-59; until they are on `main`, the inbox shows plain text (team, SCRUM-59)

## Handoff log
### 2026-11-27 · SCRUM-64.1–SCRUM-64.6
- Done: notifications contract and mock with the prototype entries (student and starosta 6 with 3 unread, lecturer 5 with 2 unread, admin none), pure inbox logic with tests, `NotificationsProvider` in the root layout, the shared `NotificationInbox` component, `FilterChip`, the `unreadSurface` token, the student screen and the live badge on the student Powiadomienia tab.
- Next conversation needs to know: SCRUM-70 builds the lecturer screen from `NotificationInbox` with `LECTURER_FILTERS`, a `banner` for waiting room proposals and its own `footerNote`; the lecturer entries already come from the mock. The lecturer bell badge (SCRUM-66) reads `unreadCount` from `useNotifications()`. Tapping an entry only marks it as read (decision 27.11).
- Fragile / not covered: read state lives in memory and resets when the app reloads; loading, error and empty views are plain text until the SCRUM-59 components are on `main`; mock entries placed at "today 10:00" can be later than the current time on morning demos.
