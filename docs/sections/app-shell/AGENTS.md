# App shell and UI system: AGENTS.md

Rules for the app-shell section. Root [`AGENTS.md`](../../../AGENTS.md) applies in full. Design detail is in [`architecture.md`](./architecture.md); the active plan is in [`app-shell_todo.md`](./app-shell_todo.md).

## Scope

- **Jira:** epics `SCRUM-34` and `SCRUM-58` (done: `SCRUM-37`, `SCRUM-38`, `SCRUM-59`). New UI-system work gets a ticket under these epics or a new one.
- **Requirements (`docs/product/prd.md`, `docs/product/srs.md`):** visual style, app shell, shared UI components, 4 required screen states (`LoadingState`, `EmptyState`, `ErrorState`, `OfflineBanner`), and WCAG 2.1 AA (`NF-06`).
- **Out of scope:** feature screens of other sections (they build on this section's components), main plan logic (`schedule`), and auth logic (`accounts`).

## Read before starting

- Figma prototype ("Prototyp v2" / "Elementy UI"): https://www.figma.com/design/1Ju7NTHc7zMWOCEHued379 *(note: `SCRUM-59` and `changes-notifications` reference copy `2psznqm4DbjKt1JHQhzV0C` containing the "Stany" row — canonical link confirmation is tracked in [`app-shell_todo.md`](./app-shell_todo.md))*.
- Code: `src/constants/theme.ts`, `src/components/ui/index.ts`, `src/components/prototype-tab-bar.tsx`, `src/components/app-tabs.tsx`, `src/hooks/use-network-status.ts`.

## Owned paths

`src/constants/`, `src/components/ui/`, `src/components/` shell parts (tab bar, icons, themed views), `src/hooks/use-theme.ts`, `src/hooks/use-color-scheme*.ts`, `src/hooks/use-network-status.ts`, `src/state/theme-preference.tsx`, `assets/`.

Other sections add a component here only when reused by two or more screens; otherwise it stays next to its feature.

## Workflow & section checks

- Build tokens before components and export new primitives from `src/components/ui/index.ts`.
- Root frontend Definition of Done.
- `src/constants/__tests__/theme.test.ts` stays green (guards token completeness for light and dark schemes).
- Manual check in light and dark mode on mobile (`375 px`) and desktop web width.

## Rules

- No color, spacing, or typography literals outside `src/constants/theme.ts`; missing values become tokens in both schemes.
- UI primitives take data through props and never import services or state providers.
- Copy shown by a component comes from its caller; default texts are Polish.
- Icons come from the shared `Icon` component; add new glyphs there.

## Handoffs

- **Schedule:** uses `ClassCard`, `WeekGrid`, state primitives, and `OfflineBanner`.
- **Every feature section:** uses form fields, buttons, headers, and badges; add missing primitives here instead of building local duplicates.
