# App shell and UI system: architecture

## Purpose

One visual system and one navigation shell for every role, so screens built by different people look and behave the same (SCRUM-34). Source of design: the Figma prototype ("Elementy UI", "Prototyp v2").

## Current state

- Tokens: `src/constants/theme.ts` holds `Colors` for light and dark (PK navy `#003571`, semantic statuses, class-type badges `WYK`, `ĆW`, `LAB`, `PROJ`, `LEK`), Inter font helpers, `Spacing`, `Radius`, `MaxContentWidth`.
- Primitives in `src/components/ui/`: `Button`, `TextField`, `SelectField`, `SegmentedControl`, `FilterChip`, `ToggleSwitch`, `ClassCard`, `TypeBadge`, `StatusBadge`, `ScreenHeader`, `BackHeader`, `StepHeader`, `FormError`, `AppearanceSection`, `SignOutRow`, `LoadingState`, `EmptyState`, `ErrorState`, `OfflineBanner`.
- Network status: `src/hooks/use-network-status.ts` exposes `useNetworkStatus` and `deriveNetworkStatus` on top of `expo-network` (`useNetworkState`), normalizing `isOffline`, `isConnected`, and `isInternetReachable`.
- Shell: `PrototypeTabBar` and `AppTabs` (bottom tabs), `Icon`, `WeekGrid`, `ExportSheet`.
- Appearance: `ThemePreferenceProvider` with Light / Dark / System, persisted on device via `src/services/preferences-storage.ts` (SCRUM-65).

## Structure

```
theme.ts (tokens)  →  ui/ primitives  →  shell components  →  screens in src/app/
                         ↑
              use-theme / use-color-scheme(.web)
```

- Dependencies point one way: a primitive imports only tokens and hooks, never services, state providers or routes.
- Screens consume `useNetworkStatus` and pass connectivity state/props into `OfflineBanner`, keeping `ui/` primitives free of services and state providers.
- Platform differences go into `*.web.tsx` / `*.web.ts` siblings, as with `use-color-scheme.web.ts`.

## Open work

- Desktop layout for web: navy side panel and a multi-column view instead of a centered phone column.
- Team sign-off of the prototype across every role (plus canonical Figma URL confirmation in [`app-shell_todo.md`](./app-shell_todo.md)).

## Invariants

- Every token exists in both color schemes (guarded by the theme test).
- Text sizes and weights come from the `Type` scale, never ad hoc.
- Touch targets and contrast follow the prototype; do not shrink them for desktop.

## Decisions

- Theme tokens copied from Figma rather than a UI library, so the app matches the prototype exactly and has no extra dependency (SCRUM-37).
- `useNetworkStatus` uses `expo-network`'s `useNetworkState()` directly without a `.web.ts` sibling (verified SSR-safe for `web.output: "server"` and backed by `window` `online`/`offline` events on web), and keeps unresolved initial readings (`undefined`/`null`) as `isOffline: false` to avoid mounting flash (SCRUM-59). On web, `ExpoNetwork.web.ts` relies exclusively on `navigator.onLine` (detects DevTools Offline and full network loss, but not dead Wi-Fi with an active local link), so API integration (C4) must still rely on request timeouts and `ErrorState`.
- The four state primitives (`LoadingState`, `EmptyState`, `ErrorState`, `OfflineBanner`) stay pure and prop-driven so any section can reuse them without coupling to services or state providers (SCRUM-59).
