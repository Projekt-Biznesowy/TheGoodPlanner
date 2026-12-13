# Plan import: AGENTS.md

Rules for the plan-import section. The root `AGENTS.md` applies in full. Design detail is in `architecture.md` next to this file; the step plan is in `plan-import_todo.md`.

## Scope

- Jira: epic SCRUM-35 "Plan import".
  - SCRUM-39 story (in progress): plan file pickup, by upload and by a test download from a faculty page; at least 3 real PK plans committed as fixtures.
  - SCRUM-40 spike: OCR, reading a timetable from a PDF or an image. Timebox 3 days, hard stop 2026-11-24. Default if unanswered: XLSX only in the MVP, PDF/OCR after the MVP.
  - Later sprints: P1 XLSX parser with per-row errors, P2 semester import, P3 automatic group assignment.
- Requirements (`docs/product/srs.md`): `IMP-01` (`.xlsx`/`.xls` import), `IMP-02` (text-layer `.pdf` import: IMF grid and FK Planer day cards), `IMP-03` (safe re-import preserving groups/memberships), and admin import screen with per-row error report.
- Out of scope (epic): import by regular users and image-only/scanned plan files without a text layer (PNG/scans).

## Read before starting

- Jira SCRUM-35, SCRUM-39, SCRUM-40.
- Confluence: "Plany zajęć na PK" (how each faculty publishes its plan, with links), the 28.10 note (XLSX only, manual import first, automatic download later), "Model danych (ERD)" tables `import_planu`, `zajecia`, `termin`, `grupa`, `przedmiot`, `sala`, `prowadzacy`, and "Architektura i diagram ogólny" section 3.2 (import conflicts).
- Figma screen "AdminImport".
- Code: `src/app/admin/import.tsx`, `src/data/import-file.ts` (file-type check and size formatting).

## Owned paths

- The import module of the backend, once the backend directory exists.
- The plan fixtures folder (path chosen in the SCRUM-39 bootstrap and added to the root repository map). Backend tests and the OCR spike both read it.
- `spikes/SCRUM-40-ocr/` for the OCR spike only.
- Frontend: `src/app/admin/import.tsx`, `src/data/import-file.ts`.

## Session workflow

- **Bootstrap:** create steps for SCRUM-39 and SCRUM-40 separately, each under its own ticket heading. P1–P3 get placeholder headings without steps until they have Jira tickets.
- **Spike steps (SCRUM-40):** one question per step, in the order of the ticket:
  1. Classify the sample PDFs: text PDF (text extractable) or scan.
  2. Run each candidate tool (PDF text extraction such as pdfplumber or pdf.js, Tesseract, one cloud OCR) on the same samples.
  3. Measure: for each tool and plan, how many classes are read correctly against a hand-made reference (day, hour, subject, class type, group, room, lecturer).
  4. Estimate the extra work against XLSX and whether the admin would have to correct the result.
  5. Write the findings draft: answers, the accuracy table, a go/no-go recommendation with reasons, proposed follow-up tickets.
  The spike is a standalone script and a results table inside `spikes/SCRUM-40-ocr/`. Nothing goes into `src/` or the backend. Cloud OCR keys come from the user's environment and are never committed. If the timebox ends without an answer, record the default decision.
- **Story steps (SCRUM-39):** one acceptance criterion per step: stored upload with semester, date, uploader and an id → rejection of non-XLSX or oversized files with a clear message → faculty-page download test with its result written for the ticket → fixtures committed.
- **Parser steps (P1, later):** start from the fixtures; write a failing test per real layout before the code that reads it.

## Section checks

- Root definition of done for any frontend change.
- Backend: parser and upload tests run on the committed fixtures.
- Spike: the script runs from a clean checkout with the commands written in the spike folder's README, and reproduces the results table.

## Rules

- Never commit a file with personal data of students. Plans with lecturer names are public timetables; anything else is checked with the user first.
- Errors are reported per row (P1): a bad row is rejected with its row number and reason, and the rest of the file is still checked, so the admin fixes everything in one pass.
- A re-import replaces the semester plan without losing users' group choices (P2). A manual change by a starosta or lecturer wins over a new import, and classes missing from the new file are cancelled only after the admin confirms (Confluence architecture 3.2).
- The spike's tooling must not break the root checks: if its script is TypeScript or JavaScript, excluding the folder from `tsconfig.json` and lint is a configuration change the user approves first.

## Handoffs

- Schedule: the parser output (classes, groups, rooms, lecturers) is the input of group choice and the main plan.
- Accounts: lecturers from the import are linked to accounts after registration.
- Contract-integration: the import endpoints and the per-row error format in the Phase 0 contract.
