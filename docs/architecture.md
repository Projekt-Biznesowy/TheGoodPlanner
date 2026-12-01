# Architecture

System overview across sections. Each section's `docs/sections/<section>/architecture.md` goes into detail. Scope comes from `ROADMAP.md`; team decisions come from Confluence (space `PB`): "atrybuty jakosciowe" (quality attributes), "Model danych (ERD)", "Plany zajęć na PK", the meeting notes.

## Components

```
┌──────────────────────── Expo app (src/) ────────────────────────┐
│ routes (src/app/)  →  state (src/state/)  →  services (src/services/)
│                                              │  contract types   │
│ components, theme                            │  entry point ──┬── mock (today)
│                                              │                └── HTTP client (later)
│ device storage: session (secure store), plan copy, reminders    │
└───────────────────────────────┬─────────────────────────────────┘
                                │ REST + push signal
┌───────────────────── Backend (planned, own top-level dir) ──────┐
│ API: authentication, permission check (one module, default deny)│
│ modules: accounts · plan import · schedule · changes · notify   │
│ outbox + push worker (Expo Push)                                │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                         PostgreSQL (ERD on Confluence)
```

- The backend stack is not decided. PostgreSQL is the target database (Confluence ERD). The Confluence "Architektura i diagram ogólny" page recommends Next.js + Supabase, but it predates the decision to use Expo for the client (meeting 28.10), so treat its technology table as open.
- Each backend module maps to one section and one owner (ROADMAP), and modules talk only through the shared data model and API.

## Cross-section flows

| Flow | Path | Sections |
|---|---|---|
| Sign in | app login screen → `authService` → API → session token in secure store → role routes | accounts, contract-integration |
| Semester import | admin uploads XLSX → stored file → parser → classes, groups, rooms, lecturers → per-row error report | plan-import |
| Group choice | student picks groups once → later change is a request the starosta approves | schedule, accounts |
| Main plan | user's groups + applied change notices → plan endpoint → device copy | schedule |
| Change notice | lecturer submits → plan recomputed → outbox → push "plan changed" → app fetches the plan | changes-notifications, schedule |
| Room proposal | starosta proposes → lecturer accepts → becomes a change notice | changes-notifications |
| Offline | app starts from the device copy; reminders scheduled locally | schedule, changes-notifications |

## Decisions taken (Confluence, quality attributes)

- **Local first.** The app shows the device copy first and fetches in the background. The server sends a plan hash in a response header and in the change push; `local_hash ≠ server_hash` with a failed fetch shows "plan may be out of date".
- **Change signal by push** (Expo Notifications), then a fetch of the plan. Untested: iOS push needs the Apple Developer Program.
- **Full recompute** of a plan on every update, and full download when the plan version differs. Simpler and always consistent; slower only at a scale the MVP does not reach.
- **Own accounts** (e-mail + password) with a 6-digit code sent to a PK e-mail; the role comes from the domain (`@student.pk.edu.pl` and `@doktorant.pk.edu.pl` → `student`, `@pk.edu.pl` → `lecturer`). Decided in spike SCRUM-41.
- **Server-side session** (a token the server keeps on a list of valid tokens), so a session can be revoked at once.
- **Authorization by role and resource ownership** in one server module, default deny.
- **Notifications through an outbox** written in the same transaction as the change, sent by a worker with retries and backoff; dead device tokens are deleted.

## Data model

The Confluence ERD (PostgreSQL) is the starting point. MVP uses its university structure (faculty, field, year, group with subgroups), users and role assignments, classes (series) and occurrences, changes, notifications and push subscriptions. Its make-up class, Google, building and map tables are out of MVP. Its table names are Polish and will be renamed before the first migration if the backend code is English; that rename is part of the Phase 0 contract.

## Where knowledge goes

- Scope and acceptance criteria: Jira.
- Team decisions and their reasons: Confluence.
- How a section's code is built and why: its `architecture.md`.
- Step plan and handoffs: its `<section>_todo.md`.
