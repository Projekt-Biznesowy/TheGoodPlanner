# Schedule: architecture

## Purpose

Every user sees a plan built from their groups, with applied change notices, and it keeps working without a connection (ROADMAP P4–P7, F5, C3, C4).

## Current state (PoC on mock data)

- `ScheduleProvider` holds the mock plan in memory; the lecturer's change form updates the student plan live (SCRUM-38).
- `src/data/groups.ts` defines the group model of the PoC: field of study, dean group (`GL1`…), lab and exercise subgroups, and the one-time choice saved through `authService.saveGroupChoice`.
- Plan tabs (`main`, `labs`), week grid with week A/B, the `TERAZ` card, an `.ics` export sheet without a real export.
- On the device: the session, the settings (SCRUM-65) and the plan personalization below; the plan itself is not stored yet.
- Plan browser (SCRUM-63): the `field-plan` contract with a mock (`src/services/field-plan*`) plus the student's live plan make the field plan (`buildFieldPlan`); saved tabs (searches over the whole field) and classes added from the browser are kept per user on the device by `PlanPersonalizationProvider` and never change the official plan; the week grid places overlapping classes side by side (`dayLanes`).

## Target

```
backend: groups + imported classes + active change notices ──► effective plan + version/hash
                                                                     │  GET plan (hash in header)
app:  plan service (contract + mock/HTTP) ──► device store (whole plan + hash + fetched-at)
                                                                     │
      plan screen reads the store first ◄────────────────────────────┘
      push "plan changed" (hash) ──► fetch ──► replace the store
      fetch fails and local hash ≠ pushed hash ──► "plan może być nieaktualny" notice
```

- **Effective plan** (Confluence architecture 3.1): import creates series and occurrences; changes apply to one occurrence or to all future occurrences of a series; lecturer beats starosta; for equal priority the newer change wins and the older one becomes `NADPISANA`.
- **My plan:** occurrences of the user's groups plus added classes minus hidden ones (`wpis_planu`), referencing classes and occurrences rather than copying them, so changes reach the plan automatically.
- **Recompute** the whole plan on every update (quality attributes 1.3) and download the whole plan when the version differs (3.1).
- **Groups:** one-time choice by the student; later changes are requests the starosta approves; the starosta can edit group assignments (ROADMAP).

## Device storage

- The storage module for the plan is a decision of the first C3 step: candidates are an Expo module for files or SQLite, checked against the current SDK docs. Record the choice and its reason here.
- The stored record holds the whole plan, its hash or version, and the fetch time.
- Reminders (changes-notifications section) read this store, so its shape is part of the handoff.

## Open questions

- Export format and channel (P7): `.ics` file, PDF for printing (meeting 28.10), or both.
- Where personalization (tabs, filters, hidden classes) lives: device only, or synced to the account.
- Week A/B calendar source for the semester.
