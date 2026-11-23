# TheGoodPlanner

Mobile-first class schedule application for Politechnika Krakowska (PK), built with [Expo](https://expo.dev) (SDK 58), React Native, and Expo Router.

For detailed MVP scope and team assignments, see [ROADMAP.md](./ROADMAP.md). For Polish setup instructions, see [SETUP.md](./SETUP.md), and for technical/AI agent conventions, see [AGENTS.md](./AGENTS.md).

## Quick Start

```bash
npm install
npx expo start
```

From the Metro terminal:
- **Phone (Expo Go):** scan the QR code (computer and phone on the same Wi-Fi, or run `npx expo start --tunnel` if campus Wi-Fi blocks local traffic).
- **Web browser:** press `w` in the Metro terminal or run `npx expo start --web`.
- **Android emulator:** press `a` or run `npx expo start --android`.

### Useful Commands

```bash
npx expo install <package>  # Always use instead of npm install for SDK-compatible packages
npx tsc --noEmit            # TypeScript check
npx expo lint               # ESLint check
npm test                    # Run Jest unit tests
npx expo-doctor             # Diagnose Expo config and dependency versions
```

## Shared Architecture & UI System

- **`src/constants/theme.ts`** — Single source of truth for light & dark `Colors` (PK navy `#003571`, semantic statuses, and `WYK`/`ĆW`/`LAB`/`PROJ`/`LEK` badges), `Inter` font helpers (`font()`, `Type`), `Spacing`, `Radius`, and `MaxContentWidth`.
- **`src/components/ui/`** — Shared UI primitives aligned with Figma `Elementy UI`:
  - `Button`, `TextField`, `SelectField`, `SegmentedControl`
  - `ClassCard`, `TypeBadge`, `StatusBadge` (`changeKindToTone`)
  - `ScreenHeader`, `BackHeader`, `AppearanceSection`, `SignOutRow`
- **`src/components/`** — Shared shell & feature components (`PrototypeTabBar`, `AppTabs`, `Icon`, `WeekGrid`, `ExportSheet`, `PocPlaceholderScreen`).
- **`src/app/`** — Expo Router file-based navigation grouped by role (`student/`, `lecturer/`, `starosta/`, `admin/`).
- **`src/state/` & `src/data/`** — Appearance preference (`ThemePreferenceProvider`), temporary PoC state (`DemoRoleProvider`, `ScheduleProvider`), and mock schedule/change logic prior to SCRUM-44 and backend integration.
