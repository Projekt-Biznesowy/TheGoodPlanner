# Product Requirements Document (PRD) — TheGoodPlanner

> **Version:** 1.1 · **Product:** TheGoodPlanner (mobile-first class schedule app for Politechnika Krakowska) · **Owners:** 5-person team

## Version history

| Version | Change | Reason |
| --- | --- | --- |
| 1.1 | Added text-layer `.pdf` plan import (`grid` IMF and `cards` FK Planer) to MVP | Spike confirmed all 78 checked faculty PDFs have a text layer and `pdfplumber` parses the IMF timetable accurately. |
| 1.0 | Initial MVP scope: PK `.xlsx` import; maps, commute, make-up requests, and Google Calendar sync excluded | Five-person team and one semester; initial MVP baseline. |
| 0.3 | Early vision (eHMS, make-up classes, campus map, Google sync, read confirmations) | Superseded by MVP scope decisions. |

## 1. Problem

- Every Politechnika Krakowska (PK) faculty publishes timetables in a different format (INF and MAT in FK Planer and Excel; IMF, WILiT, and Architecture in PDF; Chemistry and WIŚiE in large Excel sheets; Mechanical Engineering in web apps; Landscape Architecture as PNG images only).
- Schedule changes travel informally from lecturers through the *starosta* and group chats ("chain message") with no reliable confirmation that affected students received them.
- As a result, students are unsure when or where classes take place, miss updates, or arrive at cancelled classes.

## 2. Goals and success metrics

| Goal | Success metric |
| --- | --- |
| Students always have an up-to-date schedule, even offline | A student sees the same classes across every schedule screen, and when offline sees the last synced plan with its sync timestamp. |
| Official PK timetable files reach students without manual re-entry | A new account progresses from sign-up to its real weekly schedule without mock data in between. |
| Lecturer schedule changes reach every affected student directly | An accepted change appears in affected students' plans within seconds without manual forwarding by the *starosta*. |

**Non-goals for MVP:** replacing the dean's office system (eHMS), university room booking, or general student-to-student messaging.

## 3. Users and core needs

| Role | Who | Primary need |
| --- | --- | --- |
| **Student** (`student`) | User with a student PK e-mail domain | One accurate, offline-capable plan built from their groups. |
| **Lecturer** (`lecturer`) | User with a PK staff e-mail domain | Quickly notify affected groups about a change to their classes. |
| **Starosta** (`starosta`) | Student granted group-moderation rights by the admin | Handle subgroup change requests and propose room changes. |
| **Admin** (`admin`) | Person managing semester timetable data | Import a semester plan once and see whether it succeeded with row-level diagnostics. |

## 4. MVP scope and exclusions

**In MVP:**
- Accounts restricted to PK e-mail domains with 6-digit e-mail verification and password reset.
- Semester plan import from PK `.xlsx`/`.xls` files and text-layer `.pdf` files (`grid` IMF layout and `cards` FK Planer day-card layout), with per-row error reporting and safe re-import.
- Automatic group extraction from imported plans, one-time group selection by students, and *starosta*-approved group change requests.
- Main schedule built from the user's groups with semester calendar rules (week A/B, holidays) and user-only personalization (hidden, added, and custom classes).
- Lecturer change notices (cancellation, room change, time change, extra class) applied to the official plan and pushed to affected users.
- Room change proposals submitted by the *starosta* and accepted or rejected by the lecturer.
- Optional Teams links per class, editable by the lecturer.
- Offline-first plan viewing and local class reminders.
- Calendar export (`.ics`) for the full semester.

**Out of MVP:**

| Excluded feature | Reason |
| --- | --- |
| Campus maps, locations, and commute routes | Not needed to solve the core timetable update problem within one semester. |
| Two-way Google Calendar sync | Requires Google app verification for multi-user OAuth; `.ics` export covers the core need. |
| Image-only / scanned timetable plans (PNG/scans) | No tool in the OCR spike parsed them reliably; affects a single programme. |
| Room booking and make-up class requests | The app communicates schedules; it does not manage university room reservations. |
| Read confirmations ("Got it") | Excluded from MVP to keep scope focused. |

> **Open scope note:** Group messages (`SCRUM-69`, `SCRUM-74`) exist as mock-data screens from the Figma prototype, while the initial MVP scope and the 28.10 notes exclude messaging from MVP. Final team sign-off is still tracked in `docs/sections/changes-notifications/changes-notifications_todo.md`.

## 5. Core flow

1. Admin uploads a PK semester plan file once per semester and reviews the row-level import report.
2. Student registers with a PK e-mail address, verifies it with a 6-digit code, and picks their groups once.
3. Each user receives a schedule built from their groups (with week A/B and holiday handling).
4. A lecturer submits a schedule change (e.g. cancels a class or changes the room).
5. The system updates the cohort plan and notifies affected users.
6. Students view the updated plan online and continue viewing the last cached snapshot when offline.

## 6. Key user stories

| Story | Priority | User-visible acceptance criterion |
| --- | --- | --- |
| As a student, I want to view my plan offline so I can check my room in buildings without signal. | Must | Without internet, the last synced plan opens with the timestamp of its last update. |
| As a lecturer, I want to cancel or modify my class in the app so students do not show up needlessly. | Must | Cancelled or modified classes appear clearly updated in every affected student's schedule. |
| As an admin, I want to upload a plan and see an error report so I know whether the import succeeded. | Must | Valid row count, error count, and warnings are displayed; a failed import leaves the existing plan unchanged. |
| As a student, I want to export my schedule to my calendar so I see classes alongside other events. | Should | The exported `.ics` file opens in Google Calendar, Apple Calendar, and Outlook for the full semester. |

## 7. Quality expectations

- The schedule works offline from device storage.
- Mobile-first UI (Android and iOS), also usable in a web browser.
- Polish-only UI with light and dark modes (WCAG 2.1 AA contrast).
- Accounts restricted to Politechnika Krakowska e-mail domains.
- Data minimization: no phone numbers collected; personal plan customizations are visible only to the owner; students can delete their account and local cache.

## 8. Assumptions, constraints, and risks

- **Team & timeline:** 5-person team, one semester.
- **Data source:** Published faculty timetable files only (no direct eHMS/dean's office API access).
- **Starosta assignment:** Decided outside the app (via e-mail); the admin assigns the role in the app.
- **Semester calendar:** Semester start/end dates and holidays are maintained separately from timetable files.
- **Risks:**
  - *Lecturers do not enter changes* → keep the change form fast and preserve drafts offline.
  - *Faculty changes file layout* → row-level import reports and atomic rejection of failed imports.
  - *Colored PDF tables parse partially* → MVP officially supports validated layouts (IMF grid, FK Planer cards); admin reviews the import report.
  - *iOS push requires paid Apple Developer Program* → in-app notification inbox serves as fallback.

## 9. Acceptance criteria for MVP release

1. Admin imports a real PK timetable file.
2. Student picks their groups.
3. Lecturer submits a change notice.
4. Affected student's plan updates and a notification is sent.
5. The schedule continues working offline.

## 10. Domain glossary

| Term | Meaning |
| --- | --- |
| **Starosta** | Student granted group-moderation rights by the admin (untranslated domain term used in code and docs). |
| **Dean group** (*grupa dziekańska*) | Primary cohort group a student belongs to; contains lab/exercise subgroups. |
| **Cohort** (*rocznik*) | Students of one field of study and semester; shares one official plan. |
| **Base plan** (*plan bazowy*) | Schedule imported from a faculty file by the admin. |
| **Change notice** (*zmiana*) | Cancellation, room change, time change, or extra class submitted by a lecturer. |
| **Personalization** (*personalizacja*) | Hidden, added, or custom classes owned by one student; never alters the official plan. |
| **Week A/B** (*tydzień A/B*) | Biweekly recurrence: odd weeks (A) vs even weeks (B). |
