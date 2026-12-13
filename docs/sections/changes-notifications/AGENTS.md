# Changes and notifications: AGENTS.md

Rules for the changes-notifications section: change notices, room change proposals, push, the inbox and local reminders. The root `AGENTS.md` applies in full. Design detail is in `architecture.md` next to this file; the step plan is in `changes-notifications_todo.md`.

## Scope

- Jira: no epic yet. The bootstrap conversation proposes one to the user and waits for it to exist.
- Requirements (`docs/product/srs.md`): `ZMN-01` (change notices applied to the cohort plan), `ZMN-02` (room change proposals: starosta proposes, lecturer decides, accepted becomes a notice), `POW-01` (push delivery and notification inbox), `POW-02` (offline local reminders), `R1`, `R4`.
- Out of scope: messaging between users (meeting 28.10: communication stays in Teams and e-mail), e-mail notifications, read confirmations, make-up class requests.

## Read before starting

- Confluence: "atrybuty jakosciowe" sections 1.2 (push signal then fetch; the iOS Apple Developer Program caveat is untested) and 3.2 (outbox and worker with retries), "Architektura i diagram ogólny" section 3.3 (recipients, invalidated notifications), "Model danych (ERD)" tables `zmiana`, `powiadomienie`, `subskrypcja_push`, `komunikat`.
- Figma: lecturer "Zgłoś zmianę", "Propozycje sal", "Komunikat do grupy", notifications screens, starosta proposal.
- Code: `src/data/change-form.ts`, `src/data/schedule-changes.ts`, `src/app/lecturer/`, `src/app/student/notifications.tsx`, `src/components/ui/status-badge.tsx`.

## Owned paths

Frontend: `src/data/change-form.ts`, `src/app/lecturer/`, `src/app/student/notifications.tsx`, the notification and change services it adds in `src/services/`.
Backend: the changes and notifications modules and the push worker, once the backend directory exists.

## Session workflow

- **Bootstrap:** after the epic exists, order steps by dependency: change notice contract → backend notice that changes the effective plan → outbox entry in the same transaction → push worker → app registers for push and syncs on the signal → inbox → room proposals → local reminders.
- **Push steps:** read the current Expo Notifications docs first (root "Expo has changed"). Push needs a development build, not Expo Go; say so before the step starts. Never paste push credentials into the repo.
- **Reminder steps (`POW-02`):** reminders are scheduled locally from the stored plan and are rescheduled whenever the stored plan is replaced. Check in airplane mode.

## Section checks

- Root definition of done.
- Backend: a test that a change notice and its outbox entries are written in one transaction (both or neither), and a test of retry and dead-token removal.
- Manual: a change on one device reaches a second signed-in device as a push and an updated plan.

## Rules

- A notice is the input, the plan update is the result (`docs/product/prd.md`, `docs/product/srs.md`). The plan is never edited directly by a notice screen.
- Only a lecturer submits notices for their own classes; a starosta only proposes room changes. The server checks it (permission matrix from the accounts section).
- Change notifications are online only; reminders of upcoming classes work offline.
- A push carries a signal and the plan hash, never the plan or personal data.
- When a notice is overridden or withdrawn, earlier notifications are marked invalidated and recipients get a new one (Confluence architecture 3.3).

## Handoffs

- Schedule: notices change the effective plan; the push triggers its sync; reminders read its store.
- Accounts: the permission matrix and the lecturer-to-classes link.
- App-shell: status badges, form primitives, the inbox list states.
