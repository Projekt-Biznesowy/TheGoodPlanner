# App shell and UI system: architecture

## Purpose

One visual system and one navigation shell for every role, so screens built by different people look and behave the same (SCRUM-34). Source of design: the Figma prototype ("Elementy UI", "Prototyp v2").

## Current state

- Tokens: `src/constants/theme.ts` holds `Colors` for light and dark (PK navy `#003571`, semantic statuses, class-type badges `WYK`, `ĆW`, `LAB`, `PROJ`, `LEK`), Inter font helpers, `Spacing`, `Radius`, `MaxContentWidth`.
- Primitives in `src/components/ui/`: `Button`, `TextField`, `SelectField`, `SegmentedControl`, `ClassCard`, `TypeBadge`, `StatusBadge`, `ScreenHeader`, `BackHeader`, `StepHeader`, `FormError`, `AppearanceSection`, `SignOutRow`.
- Shell: `PrototypeTabBar` and `AppTabs` (bottom tabs), `Icon`, `WeekGrid`, `ExportSheet`, `PocPlaceholderScreen`.
- Appearance: `ThemePreferenceProvider` with Light / Dark / System. The choice is not persisted yet.

## Structure

```
theme.ts (tokens)  →  ui/ primitives  →  shell components  →  screens in src/app/
                         ↑
              use-theme / use-color-scheme(.web)
```

- Dependencies point one way: a primitive imports only tokens and hooks, never services, state providers or routes.
- Platform differences go into `*.web.tsx` / `*.web.ts` siblings, as with `use-color-scheme.web.ts`.

## Open work (from ROADMAP F2–F4 and the 18.11 table)

- State components: loading skeleton, empty state, error state with retry, "Jesteś offline" banner.
- Smaller controls: switches and toggles needed by settings screens.
- Desktop layout for web: navy side panel and a multi-column view instead of a centered phone column.
- Persisting the appearance choice once device storage for preferences exists (needs the schedule section's storage decision or `expo-secure-store` for a small value).
- J1: team sign-off of the prototype for every role.

## Invariants

- Every token exists in both color schemes (guarded by the theme test).
- Text sizes and weights come from the `Type` scale, never ad hoc.
- Touch targets and contrast follow the prototype; do not shrink them for desktop.

## Decisions

- Theme tokens copied from Figma rather than a UI library, so the app matches the prototype exactly and has no extra dependency (SCRUM-37).
