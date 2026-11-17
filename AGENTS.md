# TheGoodPlanner — Agent Guidelines

This is an Expo/React Native mobile application for Politechnika Krakowska (PK) class schedules. Prioritize mobile-first patterns, offline reliability, performance, and cross-platform compatibility (Android, iOS, and Web/desktop).

## Project Scope & Architecture

- **Product scope:** Read `ROADMAP.md` before planning features. The MVP supports 4 roles (`student`, `lecturer`, `starosta`, `admin`), PK-format XLSX imports, group-based schedules, change notices, and notifications.
- **Offline-first:** The user's schedule and upcoming class reminders must work offline from local device storage. Change notifications are online-only.
- **Out of MVP:** Do not add campus maps, locations, commute routes, or non-PK plan formats unless explicitly asked.
- **Monorepo boundary:** The Expo frontend lives in `src/` and `assets/`. The backend will also live in this repository in its own top-level directory — keep backend and frontend code strictly separated.
- **API contract:** Once the Phase 0 data model and API contract are defined, do not modify endpoints or payload shapes without updating the shared contract. Frontend screens must talk to the backend through a single API client layer so the mock API can be swapped for the real backend cleanly.

## Language & Code Conventions

- **User-facing UI copy:** Polish (screen titles, buttons, labels, empty/error states, notifications).
- **Code, comments, docs, and commit messages:** English.
- **TypeScript & paths:** `strict: true` is enabled in `tsconfig.json`. Use `@/*` for `./src/*` and `@/assets/*` for `./assets/*`.
- **Theming & responsive UI:** Use tokens from `src/constants/theme.ts` (`Colors`, `Spacing`, `Fonts`) and support both light and dark modes (`userInterfaceStyle: "automatic"`). Design for mobile first while keeping desktop/web usable; use platform-specific extensions (e.g., `*.web.tsx`) when web behavior differs.
- **React Compiler & Typed Routes:** `typedRoutes: true` and `reactCompiler: true` are enabled in `app.json`. Write React Compiler–compatible code (e.g., avoid calling `setState` synchronously inside `useEffect`).

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

This project uses **npm** (`package-lock.json`).

```bash
npx expo install <package>  # ALWAYS use instead of npm install <package> — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run `npx expo lint` and `npx tsc --noEmit` before declaring any frontend task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils, API client, storage) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `npx eas-cli@latest <command>`; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
