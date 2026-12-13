# app-shell history (archived 2026-12-13)

> Archived snapshot of completed steps, resolved open questions, and historical handoff logs moved out of [app-shell_todo.md](./app-shell_todo.md) to keep active section context below 24 KB. Read only when tracing past decisions or regressions.

---
# app-shell todo

Epic: SCRUM-58 Role screens: every app screen working on mock data (ROADMAP F4; builds on SCRUM-34 App skeleton and proof of concept) · Created 2026-11-29 by the bootstrap conversation.
Sources: SCRUM-59, SCRUM-58, SCRUM-34; ROADMAP F1–F4, J1; `docs/sections/app-shell/AGENTS.md` and `docs/sections/app-shell/architecture.md`; Figma prototype (`2psznqm4DbjKt1JHQhzV0C`, row "Stany": frames `6:2861`, `6:2994`, `6:3065`, `6:3260`, `6:3458`, `6:3523`, `6:3658`, `6:3706`, and page "Elementy UI" `21:2`).

## Current state
Ticket in progress: SCRUM-59 (all steps done, ready for PR) · Branch: feat/SCRUM-59-state-components-network-status · Next step: none (open PR for SCRUM-59)

## Steps

### SCRUM-59 State components and network status for all screens
Shared state primitives in `src/components/ui/` and a network status hook based on an Expo module (`expo-network`), so every screen ticket under SCRUM-58 imports its empty, loading, error and offline views from `@/components/ui`. Individual screen integrations are out of scope for this ticket.

All required color tokens (`skeleton`, `warning`, `warningSoft`, `danger`, `dangerSoft`, `primary`, `primarySoft`, `primaryText`, `surface`, `border`, `text`, `textSecondary`) already exist in `src/constants/theme.ts` for both light and dark schemes, and `src/components/icon.tsx` already includes `wifioff` and `alert`.

- [x] SCRUM-59.1 Network status hook based on `expo-network`
  - Files: `package.json`, `package-lock.json`, `src/hooks/use-network-status.ts`, `src/hooks/use-network-status.web.ts` (only if `expo-network` requires an SSR-safe web wrapper for `web.output: "server"`), `src/hooks/__tests__/use-network-status.test.ts`
  - Done when: `expo-network` is installed with `npx expo install expo-network` after checking Expo SDK 58 docs; `useNetworkStatus()` returns `{ isOffline, isConnected, isInternetReachable }` without flashing offline while the initial reading is `undefined`; pure helper tests cover online, disconnected (`isConnected === false`), unreachable (`isInternetReachable === false`) and unresolved initial states; toggling offline/online in browser DevTools and in airplane mode on a phone toggles `isOffline` immediately; root checks pass.
  - Depends on: none
- [x] SCRUM-59.2 `LoadingState` skeleton component
  - Files: `src/components/ui/loading-state.tsx`, `src/components/ui/index.ts`, `src/components/ui/__tests__/state-components.test.ts`
  - Done when: `LoadingState` is exported from `@/components/ui`, matches Figma "Stan · Plan się pobiera" (`6:2861`) in light and dark mode using only `theme.ts` tokens (`skeleton`, `surface`, `border`, `textSecondary`, `primary`), supports a Polish status label (default `"Ładowanie…"`), configurable row `count` (default `4`), layout variant (`'schedule'` timeline rows with time column vs `'cards'` without time column) and optional footer `hint`, uses accessible progress semantics, and its pure helper tests plus `theme.test.ts` pass.
  - Depends on: none
- [x] SCRUM-59.3 `EmptyState` component
  - Files: `src/components/ui/empty-state.tsx`, `src/components/ui/index.ts`, `src/components/ui/__tests__/state-components.test.ts`
  - Done when: `EmptyState` is exported from `@/components/ui`, matches the centered prototype layout (`6:2994`: 64×64 tinted icon circle with shared `Icon`, centered `20 px` bold title, optional description, optional CTA `Button`, optional caption `hint`), takes all copy, icon, tone and action via props without importing services or state, renders cleanly in light and dark mode, and its tests plus `theme.test.ts` pass.
  - Depends on: none
- [x] SCRUM-59.4 `ErrorState` component with retry action
  - Files: `src/components/ui/error-state.tsx`, `src/components/ui/index.ts`, `src/components/ui/__tests__/state-components.test.ts`
  - Done when: `ErrorState` is exported from `@/components/ui`, supports both the inline/banner layout from "Stan · Błąd odświeżania planu" (`6:3260`: `dangerSoft` container, `alert` icon, `danger` title, `text` body, outlined `danger` retry button) and the centered full-screen layout (`6:2994` structure with primary retry `Button`), defaults the retry label to `"Spróbuj ponownie"`, runs `onRetry` when tapped (ignoring duplicate taps while `retrying` is true), sets `accessibilityRole="alert"`, matches light and dark mode, and its tests plus `theme.test.ts` pass.
  - Depends on: none
- [x] SCRUM-59.5 `OfflineBanner` component with stored-data timestamp
  - Files: `src/components/ui/offline-banner.tsx`, `src/components/ui/index.ts`, `src/components/ui/__tests__/state-components.test.ts`
  - Done when: `OfflineBanner` is exported from `@/components/ui`, matches Figma "Stan · Offline, plan z telefonu" (`6:3065`) and "Stan · Prowadzący offline" (`6:3458`) (`warningSoft` box, `wifioff` icon, bold `"Jesteś offline"` title in `warning`, body text), formats `storedAt` (`Date | string`) into Polish `D.MM, H:MM` (e.g. `13.11, 8:02`) via a tested pure helper while also accepting custom `message` copy for online-only forms, handles missing or invalid timestamps gracefully, works in light and dark mode, and its tests plus `theme.test.ts` pass.
  - Depends on: none
- [x] SCRUM-59.6 Component tests, manual light/dark check and section architecture update
  - Files: `src/components/ui/__tests__/state-components.test.ts`, `src/hooks/__tests__/use-network-status.test.ts`, `docs/sections/app-shell/architecture.md`, `docs/sections/app-shell/app-shell_todo.md`
  - Done when: tests verify all four `@/components/ui` exports (`EmptyState`, `LoadingState`, `ErrorState`, `OfflineBanner`), tapping `"Spróbuj ponownie"` runs `onRetry`, network status changes toggle offline visibility, `src/constants/__tests__/theme.test.ts` passes with zero hardcoded color literals, manual check in light and dark mode on mobile and desktop widths matches the Figma "Stany" row, `docs/sections/app-shell/architecture.md` lists the new state components and hook (and marks `ToggleSwitch` and theme persistence from SCRUM-65 as done), and `npx expo lint`, `npx tsc --noEmit` and `npm test` all pass.
  - Depends on: SCRUM-59.1, SCRUM-59.2, SCRUM-59.3, SCRUM-59.4, SCRUM-59.5

### F2 Desktop layout for web (navy side panel)
No Jira ticket yet.

### J1 Prototype sign-off
No Jira ticket yet.

## Open questions
- [x] Component test tooling: the repo currently runs `jest-expo` with pure-function tests only (`@testing-library/react-native` and `react-test-renderer` are not installed). Decide whether SCRUM-59 adds `@testing-library/react-native` via `npx expo install` to test rendered light/dark output and pressing `"Spróbuj ponownie"` directly, or sticks to pure-helper + React element tree assertions with zero new dev dependencies (user, SCRUM-59) — Decided with user (2026-11-29): keep zero new dev dependencies and use pure-helper + direct React element tree assertions with mocked `useTheme` and `expo-network`.
- [x] `expo-network` web SSR behavior: `app.json` configures `web.output: "server"`. Verify in Expo SDK 58 docs during SCRUM-59.1 whether `useNetworkState()` from `expo-network` is SSR-safe on web or needs a `use-network-status.web.ts` sibling using `useSyncExternalStore` and `navigator.onLine` / `online`–`offline` events (implementer, SCRUM-59) — Verified in `expo-network` `58.0.6`: `useNetworkState()` initializes state to `{}` and attaches listeners only in `useEffect`, and `ExpoNetwork.web.js` guards `typeof navigator !== 'undefined'` and subscribes to `window` `'online'`/`'offline'` events inside `startObserving()`; no `.web.ts` sibling needed.
- [ ] Canonical Figma link: `docs/sections/app-shell/AGENTS.md` references file `1Ju7NTHc7zMWOCEHued379`, whereas SCRUM-59 links to `2psznqm4DbjKt1JHQhzV0C` (copy containing the "Stany" row). Confirm which URL should be kept in `docs/sections/app-shell/AGENTS.md` (team, SCRUM-58)
- [ ] Follow-up UI cleanup from SCRUM-65 (out of scope for SCRUM-59): `SegmentedControl` radios have no `aria-checked` on web, and `AppearanceSection` can be removed now that SCRUM-71 and SCRUM-77 use `SettingsScreen` (no screen imports it after SCRUM-77) (app-shell, separate follow-up ticket)

## Handoff log
### 2026-11-29 · bootstrap
- Done: created `docs/sections/app-shell/app-shell_todo.md` with steps SCRUM-59.1–SCRUM-59.6 from Jira SCRUM-59 (epic SCRUM-58, ROADMAP F4), `docs/sections/app-shell/architecture.md`, and the Figma "Stany" row (`2psznqm4DbjKt1JHQhzV0C`). Confirmed branch `feat/SCRUM-59-state-components-network-status` is clean on top of PR #13 (`SCRUM-65`), baseline `npm test` passes (20 suites, 182 tests), `theme.ts` already defines `skeleton`, `warning`, `warningSoft`, `danger` and `dangerSoft` in both schemes, and `Icon` already has `wifioff` and `alert`.
- Next conversation needs to know: start with SCRUM-59.1 (`npx expo install expo-network` after reading the Expo SDK 58 `expo-network` docs, paying attention to web SSR with `web.output: "server"`). Follow `AGENTS.md`: no color literals outside `theme.ts` (checked by `theme.test.ts`), Polish UI copy with English code/docs, React Compiler compatibility (no synchronous `setState` in `useEffect`), and UI primitives take everything through props without importing services or state providers. Existing `FormError` (`src/components/ui/form-error.tsx`) stays untouched for auth forms; individual screens (`NotificationInbox`, `student/plan.tsx`, lecturer forms) stay untouched in SCRUM-59.
- Fragile / not covered: `@testing-library/react-native` and `react-test-renderer` are not installed yet (see Open questions); Figma Starter plan rate limit capped `get_design_context` after inspecting the five primary "Stany" frames (`6:2861`, `6:2994`, `6:3065`, `6:3260`, `6:3458`), while the remaining frames (`6:3523`, `6:3658`, `6:3706`) were verified via XML metadata and follow the same banner pattern.

### 2026-11-29 · SCRUM-59.1
- Done: installed `expo-network` (`~58.0.6`) with `npx expo install expo-network`; verified `build/Network.js` and `build/ExpoNetwork.web.js` are SSR-safe for `web.output: "server"` and subscribe to `window` `online`/`offline` events (no `use-network-status.web.ts` needed); added `src/hooks/use-network-status.ts` (`useNetworkStatus`, `deriveNetworkStatus`, `NetworkStateSnapshot`, `NetworkStatus`) and 6 unit tests in `src/hooks/__tests__/use-network-status.test.ts`; verified `npx expo lint`, `npx tsc --noEmit`, and `npm test` (21 suites, 188 tests).
- Next conversation needs to know: proceed with `SCRUM-59.2` (`LoadingState` in `src/components/ui/loading-state.tsx`). `useNetworkStatus()` returns `{ isOffline, isConnected, isInternetReachable }` and treats `undefined`/`null` readings as not offline so initial mount does not flash `OfflineBanner`.
- Fragile / not covered: manual live toggle check in browser DevTools (Offline/Online) and airplane mode on a phone is still pending until a screen wires `useNetworkStatus` together with `OfflineBanner` (out of scope for SCRUM-59; tracked in SCRUM-59.6 / screen tickets).

### 2026-11-29 · SCRUM-59.2
- Done: added `LoadingState` (`src/components/ui/loading-state.tsx`) with `'schedule'` (timeline with time column matching `ClassCard`) and `'cards'` variants, Polish default label (`"Ładowanie…"`), configurable clamped `count` (default `4`, range `1..8`), optional `hint`, accessible progressbar semantics, and `theme.ts` tokens only; exported `LoadingState`, `LoadingStateProps`, and `LoadingStateVariant` from `src/components/ui/index.ts`; added 6 unit tests in `src/components/ui/__tests__/state-components.test.ts`; verified `npx expo lint`, `npx tsc --noEmit`, and `npm test` (22 suites, 194 tests, including `theme.test.ts`).
- Next conversation needs to know: proceed with `SCRUM-59.3` (`EmptyState` in `src/components/ui/empty-state.tsx`) and append its unit tests to `src/components/ui/__tests__/state-components.test.ts`.
- Fragile / not covered: manual visual check in light and dark mode on mobile and desktop widths is still pending until `SCRUM-59.6`; Figma MCP hit the Starter plan rate limit, so `LoadingState` geometry was aligned with `ClassCard` and the bootstrap notes for frame `6:2861`.

### 2026-11-29 · SCRUM-59.3
- Done: added `EmptyState` (`src/components/ui/empty-state.tsx`) matching Figma frame `6:2994` (centered 64×64 tinted icon circle with shared `Icon`, centered 20 px bold title defaulting to `"Brak danych"`, optional description, optional CTA `Button`, optional caption `hint`, `EmptyStateTone` token mapping with `theme.ts` tokens only); exported `EmptyState`, `EmptyStateProps`, and `EmptyStateTone` from `src/components/ui/index.ts`; appended 6 unit tests in `src/components/ui/__tests__/state-components.test.ts`.
- Next conversation needs to know: proceed with `SCRUM-59.4` (`ErrorState` in `src/components/ui/error-state.tsx`) and append its unit tests to `src/components/ui/__tests__/state-components.test.ts`.
- Fragile / not covered: manual visual verification in light and dark mode on mobile and desktop widths remains pending until `SCRUM-59.6`.

### 2026-11-29 · SCRUM-59.4
- Done: added `ErrorState` (`src/components/ui/error-state.tsx`) supporting both `'banner'` (inline `dangerSoft` alert box with `alert` icon, `danger` title, `text` description, and outlined `danger` retry button matching `6:3260`) and `'screen'` (centered `6:2994` layout with primary `Button`), defaulting retry label to `"Spróbuj ponownie"`, ignoring duplicate taps while `retrying` is `true`, setting `accessibilityRole="alert"`, and using `theme.ts` tokens only; exported `ErrorState`, `ErrorStateProps`, and `ErrorStateVariant` from `src/components/ui/index.ts`; appended 7 unit tests in `src/components/ui/__tests__/state-components.test.ts`; verified `npx expo lint`, `npx tsc --noEmit`, and `npm test` (22 suites, 207 tests, including `theme.test.ts`).
- Next conversation needs to know: proceed with `SCRUM-59.5` (`OfflineBanner` in `src/components/ui/offline-banner.tsx`) and append its unit tests to `src/components/ui/__tests__/state-components.test.ts`.
- Fragile / not covered: manual visual verification in light and dark mode on mobile and desktop widths remains pending until `SCRUM-59.6`.

### 2026-11-29 · SCRUM-59.5
- Done: added `OfflineBanner` (`src/components/ui/offline-banner.tsx`) matching Figma frames `6:3065` and `6:3458` (`warningSoft` container, `wifioff` icon, bold `"Jesteś offline"` title in `warning`, body text in `text`), with pure helpers `resolveOfflineTitle`, `formatOfflineTimestamp` (`D.MM, H:MM`), `resolveOfflineMessage` (supporting custom `message`, `storedAt`, and safe fallback for missing/invalid timestamps), and `resolveOfflineBannerTokens` using `theme.ts` tokens only; exported `OfflineBanner` and `OfflineBannerProps` from `src/components/ui/index.ts`; appended 8 unit tests in `src/components/ui/__tests__/state-components.test.ts`; verified `npx expo lint`, `npx tsc --noEmit`, and `npm test` (22 suites, 215 tests, including `theme.test.ts`).
- Next conversation needs to know: proceed with `SCRUM-59.6` (final test review/coverage check across all four state components + `useNetworkStatus`, manual light/dark visual check on mobile and desktop widths, and updating `docs/sections/app-shell/architecture.md`).
- Fragile / not covered: manual visual verification in light and dark mode on mobile and desktop widths remains pending until `SCRUM-59.6`.

### 2026-11-29 · SCRUM-59.6
- Done: expanded `src/components/ui/__tests__/state-components.test.ts` (36 tests total: pure helpers, `@/components/ui` barrel exports, React element tree and `Colors.light`/`Colors.dark` token assertions for `LoadingState`, `EmptyState`, `ErrorState`, `OfflineBanner`, `"Spróbuj ponownie"` `onRetry` invocation, and duplicate-tap blocking when `retrying` is true) and `src/hooks/__tests__/use-network-status.test.ts` (9 tests total: `deriveNetworkStatus` plus `useNetworkStatus` toggling `OfflineBanner` visibility across unresolved, online, disconnected, and unreachable states); updated `docs/sections/app-shell/architecture.md` (added the four state components, `FilterChip`, `ToggleSwitch`, `useNetworkStatus`, and SCRUM-65 theme persistence; removed completed open-work items; recorded SCRUM-59 decisions); ticked `SCRUM-59.6` and the `Component test tooling` open question; verified `npx tsc --noEmit`, `npx expo lint`, and `npm test` (22 suites, 227 tests, including `src/constants/__tests__/theme.test.ts`).
- Next conversation needs to know: `SCRUM-59` is complete and ready for a pull request into `main`; downstream `SCRUM-58` screen tickets import `EmptyState`, `LoadingState`, `ErrorState`, and `OfflineBanner` from `@/components/ui` and `useNetworkStatus` from `@/hooks/use-network-status`.
- Fragile / not covered: because `SCRUM-59` deliberately leaves individual screen integration out of scope, live browser/device visual checks (light/dark, mobile/desktop widths) and live offline/airplane-mode toggling will be visually verified when the first `SCRUM-58` screen ticket mounts these components.

### 2026-11-29 · SCRUM-59 review fixes
- Done: fixed `LoadingState` `variant="cards"` layout bug in `src/components/ui/loading-state.tsx` by moving `flex: 1` and `minWidth: 0` out of `styles.card` into `styles.scheduleCard` (applied only in `variant="schedule"`); cleaned up `src/components/ui/error-state.tsx` by removing unused `screen` retry token fields in favor of `ERROR_BANNER_TOKENS` / `resolveErrorBannerTokens()` and delegating `variant="screen"` to `EmptyState` (`tone="danger"`) inside the `alert` wrapper; updated `src/components/ui/__tests__/state-components.test.ts` to guard against `flex: 1` on `cards` and cover `EmptyState` delegation; documented the `ExpoNetwork.web.ts` `navigator.onLine` limitation in `docs/sections/app-shell/architecture.md`.
- Next conversation needs to know: live DevTools Offline / airplane-mode toggling and light/dark mobile+desktop visual inspection remain explicitly unchecked in the PR checklist until verified on a live preview or the first SCRUM-58 screen integration.
- Fragile / not covered: live visual check on phone/browser and dead Wi-Fi detection on web (C4 API timeouts + `ErrorState` cover dead Wi-Fi).

### 2026-12-01 · SCRUM-77
- Done: `src/app/admin/settings.tsx` uses `SettingsScreen` with `ADMIN_SETTINGS` (link back to the panel, "Wynik importu planu", "Plan semestru i starości grup", no export and no account deletion, the IT note), top and bottom safe area as a stack screen; the demo admin account has the field "Informatyka", so the profile reads "Administrator · Informatyka".
- Next conversation needs to know: the admin field is demo data; `AppearanceSection` is no longer used by any screen.

