# App shell and UI system: AGENTS.md

Rules for the app-shell section. The root `AGENTS.md` applies in full. Design detail is in `architecture.md` next to this file; the step plan is in `app-shell_todo.md`.

## Scope

- Jira: epic SCRUM-34 "App skeleton and proof of concept" (SCRUM-37 and SCRUM-38 done). New UI-system work gets a ticket under this epic or a new one.
- Requirements (`docs/product/prd.md`, `docs/product/srs.md`): visual style, app shell, shared UI components, 4 required screen states (loading, empty, error, offline banner), and WCAG 2.1 AA (`NF-06`).
- Out of scope: feature screens of other sections (they build on this section's components), the main plan screen logic (schedule section), login (accounts section).

## Read before starting

- Figma prototype, page "Prototyp v2" and board "Elementy UI": https://www.figma.com/design/1Ju7NTHc7zMWOCEHued379
- Confluence: "Prototyp UI" and the 18.11 meeting note, whose table lists what each area has and what is still to do (offline and error banners, loading skeletons, the desktop layout with a navy side panel).
- Code: `src/constants/theme.ts`, `src/components/ui/index.ts`, `src/components/prototype-tab-bar.tsx`, `src/components/app-tabs.tsx`.

## Owned paths

`src/constants/`, `src/components/ui/`, `src/components/` shell parts (tab bar, icons, themed views), `src/hooks/use-theme.ts`, `src/hooks/use-color-scheme*.ts`, `src/state/theme-preference.tsx`, `assets/`.

Other sections may add a component here only when it is reused by two or more screens; otherwise it stays next to its feature.

## Session workflow

- **Bootstrap:** list the open items from the 18.11 table and `docs/product/srs.md` UI/state requirements that no other section covers, check each against the code, and turn the missing ones into steps grouped by Jira ticket. If there is no open ticket, propose one per group to the user first.
- **Step order:** tokens before components, components before the screens that use them; state components (`OFF-01` states) before the offline work of the schedule section, which needs the offline banner.
- **Per step:** build the component, export it from `src/components/ui/index.ts`, test its pure helpers, and check it on a phone and in the browser in both color schemes.

## Section checks

- Root definition of done.
- `src/constants/__tests__/theme.test.ts` stays green: it guards token completeness for both schemes.
- Manual: the changed component in light and dark mode, on a narrow phone and on desktop width.

## Rules

- No color, size or font literal outside `theme.ts`. A missing value becomes a new token for both schemes.
- Components take data through props and never import services or state providers, so any section can reuse them and they stay testable.
- Copy shown by a component comes from its caller; default texts are Polish.
- Icons come from the shared `Icon` component; add new glyphs there.

## Handoffs

- Schedule section: uses the class card, week grid, state screens and offline banner.
- Every feature section: uses form fields, buttons, headers and badges; report a missing primitive here instead of building a local copy.
