# Schedule: AGENTS.md

Rules for the schedule section: groups, the main plan, offline storage, sync and export. The root `AGENTS.md` applies in full. Design detail is in `architecture.md` next to this file; the step plan is in `schedule_todo.md`.

## Scope

- Jira: no epic yet. The bootstrap conversation proposes one to the user (for example "Main plan, groups and offline") and waits for it to exist.
- ROADMAP: P4 group management (one-time choice, change request approved by the starosta, starosta edits groups), P5 main plan endpoint, P6 Teams link per class, P7 export (format from Phase 0, e.g. `.ics`), F5 main plan screen with tabs and filters, C3 offline storage, C4 sync on a "plan changed" signal, J4 starosta group screens.
- Out of scope: maps, rooms on a map, make-up classes, Google Calendar sync.

## Read before starting

- Confluence: "atrybuty jakosciowe" sections 1.1, 1.3 and 3.1 (local first, plan hash, full recompute, version number with full download), "Architektura i diagram ogólny" section 3.1 (effective plan and change priority), "Model danych (ERD)" tables `grupa`, `czlonkostwo_grupy`, `zajecia`, `termin`, `wpis_planu`.
- Figma: student plan, week view, group screens, starosta panel.
- Code: `src/state/schedule-store.tsx`, `src/data/mock-schedule.ts`, `src/data/schedule-changes.ts`, `src/data/groups.ts`, `src/components/week-grid.tsx`, `src/components/export-sheet.tsx`, `src/app/student/`, `src/app/starosta/`.

## Owned paths

Frontend: `src/state/schedule-store.tsx`, `src/data/mock-schedule.ts`, `src/data/schedule-changes.ts`, `src/data/groups.ts`, the plan services and device storage it adds in `src/services/`, `src/app/student/`, `src/app/starosta/`.
Backend: the schedule module (groups, main plan, export), once the backend directory exists.

## Session workflow

- **Bootstrap:** after the epic exists, create steps in this order: plan contract and service with a mock → device storage of the plan → plan screen reading from storage first → sync on signal → groups (choice, request, starosta approval) → export → Teams link. Backend steps for P4–P7 go under their own ticket headings.
- **Offline steps:** each one ends with a manual check in airplane mode: the app starts, shows the stored plan, and shows a stale notice when the hash does not match.
- **Group steps:** the student's own choice is allowed once; every later change is a request. Test both paths and the starosta's approval.

## Section checks

- Root definition of done.
- Pure plan logic (filters, applying changes, week A/B, stale detection) is unit tested in `src/data/` or `src/state/*.ts`.
- Manual: airplane-mode start for any storage or sync step.

## Rules

- The plan screen reads from device storage and never waits for the network to show something.
- The device copy is replaced as a whole when the server version differs; no partial patches (full download, quality attributes 3.1).
- The server computes the effective plan; the app does not reapply change notices to server data.
- The user's personalization (tabs, filters, hidden classes) never changes the official plan.
- Storage format changes need a migration or a clean re-download; never read an old format as the new one.

## Handoffs

- Plan-import: parser output feeds groups and the plan.
- Changes-notifications: change notices change the plan; their push triggers sync; reminders read the stored plan.
- App-shell: class card, week grid, state screens and offline banner.
