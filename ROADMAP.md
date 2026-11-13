# TheGoodPlanner: Roadmap (MVP)

Mobile-first class schedule app for Politechnika Krakowska.

## Decisions this roadmap is built on

- **Change flow:** a lecturer submits a change notice and the system applies it to the plan. The notice is the input and the plan update is the result.
- **Plan source:** XLSX only, PK format only. The admin imports plans once per semester.
- **Groups:** the parser assigns groups automatically. A user picks their group once. Any later change needs approval from the starosta (moderator).
- **Main plan:** built from the user's groups. Users personalize it freely (tab model).
- **Online:** the app gets a "plan changed" signal from the backend and updates the plan.
- **Offline:** the app works from the plan saved on the device.
- **Notifications:**
  - upcoming class reminders work offline and online,
  - change notifications are online only.
- **Starosta:** the admin assigns this role. Who becomes starosta is decided by e-mail, outside the app.
- **Starosta's options:**
  - propose a room change (the lecturer decides),
  - edit group assignments.
- **Plan browser:** personalized filters and automations.
- **Teams links:** optional, added by lecturers.
- **Out of MVP:** locations, maps, commute.

## Rules for working in parallel

- One shared contract (data model and API spec with example payloads) is agreed in Phase 0. After that, nobody changes it without telling the team.
- Frontend works against a mock API generated from the contract until integration.
- Backend is tested on its own (API tests, sample XLSX files) and doesn't wait for screens.
- Integration happens feature by feature at the end. Kacper Korpacki owns it.

---

## Phase 0: Shared groundwork (whole team)

- [ ] Data model agreed:
  - [ ] users, roles,
  - [ ] plan, classes,
  - [ ] groups, group membership,
  - [ ] change notices, change requests.
- [ ] Permission matrix agreed: who can do what, for student, lecturer, starosta and admin.
- [ ] API contract written: endpoints, payloads, error format.
- [ ] Sample XLSX plans from PK collected and committed as test fixtures.
- [ ] Repo, branching rules and CI skeleton set up.
- [ ] Mock API running from the contract.

**Done when:** frontend can call every MVP endpoint on the mock, and backend has fixtures to test against.

---

## Backend

### Piotr Kątniak: import / export

- [ ] **P1. XLSX parser:** a PK plan file goes in, classes, groups, rooms and lecturers come out. The result is validated and errors are reported per row.
- [ ] **P2. Semester import:** admin uploads the file and the plan is stored. A re-import replaces the semester plan without losing users' group choices.
- [ ] **P3. Automatic group assignment** from parser output.
- [ ] **P4. Group management:**
  - [ ] the user's one-time group choice,
  - [ ] a change request that the starosta approves,
  - [ ] the starosta editing groups.
- [ ] **P5. Main plan endpoint:** the user's plan built from their groups, with applied change notices.
- [ ] **P6. Optional Teams link per class,** editable by its lecturer.
- [ ] **P7. Export** of a user's plan (format agreed in Phase 0, e.g. .ics).

### Kamil Klimas: login, notifications

- [ ] **K1. Accounts and login,** with roles: student, lecturer, starosta, admin.
- [ ] **K2. Admin panel endpoints:** assign and revoke the starosta role.
- [ ] **K3. Change notices:**
  - [ ] a lecturer submits a change (time, room, cancellation),
  - [ ] the system applies it to the plan through P5's data,
  - [ ] the affected users get a "plan changed" signal.
- [ ] **K4. Room change proposals:**
  - [ ] a starosta proposes,
  - [ ] the lecturer accepts or rejects,
  - [ ] if accepted, the proposal becomes a change notice (K3).
- [ ] **K5. Push delivery** of change notifications to affected users.
- [ ] **K6. Notification inbox endpoint:** list of a user's notifications, with read status.

---

## Backend + Frontend

### Kacper Korpacki: connecting frontend and backend

- [ ] **C1. API client layer** in the app, built against the mock API. One place where the mock is swapped for the real backend.
- [ ] **C2. Login flow and session handling** in the app, on the mock.
- [ ] **C3. Offline storage:** the plan is saved on the device and the app starts from it without a connection.
- [ ] **C4. Sync:** on a "plan changed" signal the app fetches the update and refreshes the local copy.
- [ ] **C5. Local reminders** of upcoming classes, working offline.
- [ ] **C6. Integration, one feature at a time:** login → plan → groups → change notices → push → export. Each feature is switched to the real backend only once both sides are done.

---

## Frontend

### Kacper Koczera: look and app template

- [ ] **F1. Visual style:** colors, typography, spacing, icons.
- [ ] **F2. App shell:** navigation, layout for phone and desktop, tab bar for the tab model.
- [ ] **F3. Shared UI components:** class card, week/day view, filters, forms, dialogs.
- [ ] **F4. State screens:** loading, empty, error, offline banner.
- [ ] **F5. Main plan screen** with tabs and personalized filters (group, lecturer, room, type of class).

### Mateusz Janecki: prototype and role screens

- [ ] **J1. Clickable prototype finished,** covering every MVP screen for every role. The team signs it off.
- [ ] **J2. Onboarding:** login and the one-time group choice.
- [ ] **J3. Lecturer screens:**
  - [ ] submit a change notice,
  - [ ] review room change proposals,
  - [ ] add a Teams link.
- [ ] **J4. Starosta screens:**
  - [ ] group change requests,
  - [ ] edit groups,
  - [ ] propose a room change.
- [ ] **J5. Admin screens:** XLSX import with error report, starosta assignment.
- [ ] **J6. Notification inbox and settings.**

---

## Integration and release (whole team, at the end)

- [ ] Every feature switched from the mock to the real backend (C6).
- [ ] End-to-end check of the main flow on a real PK plan:
  - [ ] admin imports the plan,
  - [ ] a student picks a group,
  - [ ] a lecturer submits a change,
  - [ ] the student's plan updates and a push arrives,
  - [ ] the plan still works offline.
- [ ] Bug-fix pass and MVP demo.

## Out of MVP

- Locations, campus map, commute routes.
- Plan formats other than PK XLSX.
- Ideas from the individual analyses not covered by the decisions above: read confirmations, live Google Calendar sync, makeup class requests, free-room search with collision blocking.
