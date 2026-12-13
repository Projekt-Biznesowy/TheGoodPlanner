---
name: create-expo-screen
description: Create or update an Expo screen or UI component using theme.ts tokens (light/dark, WCAG 2.1 AA), the 4 required screen states, Polish UI / English code, and React Compiler rules.
---

# Skill: `create-expo-screen`

## 1. Purpose and when to use
Use this skill whenever you create a new screen in `src/app/` or a shared component in `src/components/`, to keep UI aligned with the Figma prototype, accessibility rules, offline behavior, and React Compiler constraints.

## 2. Required context before starting
1. Read the relevant section's `AGENTS.md`, `architecture.md`, and active sections (`## Current state`, active `## Steps`, `## Open questions`) of `<section>_todo.md` (`AGENTS.md` is already loaded in root context; read `history.md` only when tracing past decisions).
2. For app shell and shared UI primitives, read [`docs/sections/app-shell/AGENTS.md`](../../../docs/sections/app-shell/AGENTS.md) and [`docs/sections/app-shell/architecture.md`](../../../docs/sections/app-shell/architecture.md).
3. Inspect existing tokens in [`src/constants/theme.ts`](../../../src/constants/theme.ts) and shared components in `src/components/ui/`.

## 3. Step-by-step procedure
1. **Separate route from logic:**
   - Keep `src/app/<role>/...` files as thin Expo Router screens only.
   - Put pure calculations, formatting, and validation in `src/data/<module>.ts`, and request state management in a hook under `src/hooks/`.
2. **Use theme tokens only:**
   - Use `Colors`, `Spacing`, `Radius`, and `Type` from `src/constants/theme.ts` for both light and dark modes.
   - Do not rely on color alone to convey meaning (pair it with a Polish text label or icon) and keep contrast at WCAG 2.1 AA or better.
3. **Handle all 4 required screen states:**
   - **Loading:** loading indicator or skeleton.
   - **Empty:** clear Polish message and helpful action.
   - **Error:** Polish error message with a **„Spróbuj ponownie”** retry action; if a cached offline snapshot exists, show the cached plan with a stale notice instead of an empty screen.
   - **Offline:** `OfflineBanner` showing the last sync time (`lastSyncedAt`).
4. **Follow language and React Compiler rules:**
   - All user-facing UI text (titles, buttons, labels, empty/error/notification copy) must be in **Polish** using the project's domain terminology (e.g. *starosta*, *grupa dziekańska*, *rocznik*, *tydzień A/B*).
   - All file names, folder names, route segments, identifiers, comments, and commits must be in **English** (`starosta` stays untranslated as a role id).
   - Derive state during render, never call `setState` synchronously inside `useEffect`, and never mutate props or state.
   - Never call `fetch` or mocks directly from screens or components — go through hooks and `src/services/<domain>.ts`.
5. **Add unit tests:**
   - Test pure functions in `src/data/__tests__/<module>.test.ts` (and hooks in `src/hooks/__tests__/`).
   - Do not add comments or docstrings in Jest test files; write each test name as a sentence describing behavior.

## 4. Rules and common pitfalls
- Do not hardcode hex colors (`#...`) in screen styles — always use `src/constants/theme.ts`.
- Use `*.web.tsx` when web behavior differs from native.
- Keep layouts usable from `375 px` width on mobile and readable on web.
- Add frontend dependencies with `npx expo install <package>`, never `npm install <package>`.

## 5. Verification checklist (DoD)
- [ ] Only tokens from `src/constants/theme.ts` are used (verified for light and dark modes).
- [ ] All 4 states handled: loading, empty, error („Spróbuj ponownie”), and offline banner.
- [ ] Polish UI copy, English code/identifiers (`starosta` untranslated), React Compiler compatible.
- [ ] Passing: `npx expo lint`, `npx tsc --noEmit`, `npm test`.
