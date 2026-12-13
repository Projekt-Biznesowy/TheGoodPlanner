# Plan import: AGENTS.md

Rules for the plan-import section: admin XLSX/XLS and text-layer PDF timetable imports, cohort-scoped parsing, per-row reports, and safe re-imports. Root [`AGENTS.md`](../../../AGENTS.md) applies in full. Design detail is in [`architecture.md`](./architecture.md); the active plan is in [`plan-import_todo.md`](./plan-import_todo.md).

## Scope

- **Jira:** epics `SCRUM-35` and `SCRUM-89` (done: `SCRUM-39`, `SCRUM-40`, `SCRUM-80`, `SCRUM-81`, `SCRUM-90`, `SCRUM-93`, `SCRUM-99`, `SCRUM-100`).
- **Requirements (`docs/product/srs.md`):** `IMP-01` (`.xlsx`/`.xls` import ≤ 10 MB), `IMP-02` (text-layer `.pdf` import: `grid` IMF layout and `cards` 1–7 FK Planer day files, ≤ 10 MB per file), `IMP-03` (safe re-import preserving `student_group` and `group_membership`), and admin import screen with per-row diagnostics.
- **Out of scope:** import by non-admin roles (`403`), and image-only/scanned plan files without a text layer (PNG/scans, rejected with `422`).

## Read before starting

- Active Jira ticket and acceptance criteria.
- API contract: [`contract/openapi.yaml`](../../../contract/openapi.yaml) (`POST /imports/xlsx`, `POST /imports/pdf`).
- Physical DB schema: [`docs/database/AGENTS.md`](../../database/AGENTS.md) and `backend/migrations/0005_university_schedule.sql`, `0009_semester_calendar.sql`.
- Code: `backend/src/imports/`, `backend/pdf-reader/` (`README.md`), `src/app/admin/import.tsx`, `src/hooks/use-plan-import.ts`, `src/services/plan-import*.ts`, `src/data/import-*.ts`, `src/fixtures/plans/`.

## Owned paths

- **Backend:** `backend/src/imports/`, `backend/pdf-reader/` (Python 3.13 `pdfplumber` CLI + tests).
- **Frontend:** `src/app/admin/import.tsx`, `src/hooks/use-plan-import.ts`, `src/services/plan-import*.ts`, `src/data/import-*.ts`, `src/fixtures/plans/` (plus legacy `src/data/plan-parser.ts` and `src/services/plan-storage.ts` until mock cleanup).
- **Spikes (archived reference):** `spikes/SCRUM-40-ocr/`, `spikes/SCRUM-79-pdf-demo/`.

## Section checks

- Root frontend and/or backend Definition of Done.
- When changing `backend/pdf-reader/`: run `unittest discover -s backend/pdf-reader/tests` with the Python 3.13 venv and verify `requirements.txt` pins (`pip-audit` runs in CI).
- Verify 10 MB limits, magic-byte validation (`ZIP`/`OLE2` or `%PDF`), `403` for non-admin roles, and atomic rollback on 0-valid-class / `422` failures.

## Rules

- Never commit a file containing personal data of students. Public PK timetables with lecturer names are allowed; verify anything else with the user first.
- Errors are reported per row (`w. <row> · <problem> · <column>` or PDF `<file> · s. <page> · <problem> · <text>`): invalid rows are reported while remaining valid rows are still checked. Zero valid rows fail the import without modifying the existing plan.
- Re-importing replaces `class_series`/`class_occurrence` for the cohort while preserving `student_group` and `group_membership`. Accepted lecturer change notices (`change_notice`) take precedence over re-imported values (`has_conflict` flag for manual review; starosta only proposes room changes, never mutates the plan directly).
- PDF parsing runs only in the isolated `backend/pdf-reader/` subprocess with a hard timeout (`PDF_READER_TIMEOUT_MS`) and concurrency cap (`MAX_CONCURRENT_PDF_READERS`).

## Handoffs

- **Schedule:** imported classes, groups, rooms, lecturers, and `cohort.plan_version`/`plan_hash` feed `GET /groups` and `GET /plans/my`.
- **Accounts:** imported `lecturer` rows link to verified lecturer accounts via `lecturer.user_id`.
- **Contract-integration:** `POST /imports/xlsx` and `POST /imports/pdf` stay aligned with [`contract/openapi.yaml`](../../../contract/openapi.yaml).
