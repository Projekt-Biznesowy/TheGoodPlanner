# Plan import: architecture

## Purpose

The admin brings the semester timetable into the system once, and every user's plan is built from it (SCRUM-35). Without it there is no real data for the demo or for testing either side.

## Inputs at PK (Confluence "Plany zajęć na PK", SCRUM-33)

| Faculty | Published as |
|---|---|
| Informatics and Mathematics | FK Planner with an Excel export, plus a plain Excel file |
| Electrical and Computer Engineering | FK Planner variant with Excel, PDF and iCalendar export |
| Chemical Engineering and Technology | one large Excel file |
| Environmental Engineering and Energy | one large Excel file plus Word files |
| Materials Engineering and Physics | PDFs |
| Civil Engineering and Transport | PDFs |
| Architecture | PDFs with screenshots, each different |
| Mechanical | unclear |

The MVP accepts PK XLSX only (ROADMAP, meeting 28.10). SCRUM-40 decides whether PDF or image input is worth adding.

## Pipeline

```
upload (SCRUM-39)            parse (P1)                 import (P2)              assign (P3)
admin picks .xlsx  ──►  stored file + metadata  ──►  rows → classes, groups,  ──►  semester plan  ──►  groups ready
type/size check         (semester, date,             rooms, lecturers;            replaces the old     for the
in the app and API      uploader, id)                per-row error report         one, keeps choices   one-time choice
```

- Sprint 1 stops after storing the file: no parsing (SCRUM-39).
- The app's import screen (`src/app/admin/import.tsx`) validates the `.xlsx`/`.xls` extension and 10 MB size limit (`src/data/import-file.ts`), uploads the file to `POST /imports/xlsx` via `src/services/plan-import.ts` after explicit `"Zastąp plan semestru"` confirmation, shows upload and server-processing progress, renders the backend per-row report (`poprawnych` / `błędów` / `ostrzeżeń`, `v{planVersion}`, `"BŁĘDY W PLIKU"`, `"OSTRZEŻENIA"`) via `src/data/import-report.ts`, and provides retryable Polish `ErrorState` handling. The server repeats every validation check.

## Backend import (SCRUM-90)

- **Endpoint (`backend/src/imports/routes.ts`):** `POST /imports/xlsx`, guarded by `{ action: 'import-plan' }` (admin only, 403 for student/starosta/lecturer). Accepts `multipart/form-data` with `cohortId` (UUID) and `file` (`.xlsx` or `.xls`, max 10 MB; aligned with `src/data/import-file.ts` and `contract/openapi.yaml`). Checks sanitized filename presence, extension, and ZIP/OLE2 magic bytes (`PK\x03\x04` / `D0 CF 11 E0`) before reading with SheetJS.
- **Cohort-scoped parser (`backend/src/imports/plan-parser.ts`):** Detects INF (newline-delimited `.xlsx`) vs MAT (whitespace-padded `.xls`) layout, extracts offer bands (`I st. sem. N`, `CP I st. sem. 1`, `ERASMUS`, `II st. sem. 2 CY/DS/SIRR`, MAT `ROK I..IV`), and parses only the columns matching the target `cohort` (`field_name`, `degree`, `semester`, `specialization`) so groups like `GL1` never leak across semesters. Returns per-row `errors` (skipped rows) and `warnings` (e.g., non-PE entries missing a lecturer, saved with `lecturer_id = NULL`), normalizes room codes without `"s. "` prefix, stores whole-cohort classes (`cały rocznik / wskazani uczestnicy`) with `student_group_id = NULL` instead of a synthetic `DEAN` group, classifies groups (`DEAN`, `LAB`, `EXERCISE`, `LANGUAGE`, `ELECTIVE`, `OTHER`) without mutating dean-group parents, and splits lecturer names (stripping academic titles and handling INF `LastName FirstName` order).
- **Persistence & occurrence generation (`backend/src/imports/import-repo.ts`):** Runs inside one transaction locking `cohort FOR UPDATE`. If `entries.length === 0`, records `plan_import` with `status = 'ERROR'` without touching existing `class_series` or `cohort.plan_version`. Otherwise replaces `class_series` for that `cohort_id` while preserving `student_group` and `group_membership`, batch-upserts groups, subjects, rooms, lecturers, series, and occurrences (`unnest`), expands `WEEKLY` / `WEEK_A` / `WEEK_B` / `SELECTED_DATES` (aligned with `week_a_start = '2026-11-09'` / `mondayOfWeek(startDate)`, including `bez ...`, `I/II połowa`, `co 2 tygodnie od ...`, and Polish public-holiday / winter-break exclusions), and bumps `cohort.plan_version` and `cohort.plan_hash` (returned via `X-Plan-Version` and `X-Plan-Hash`).
- **Dependency risk (`xlsx@0.18.5`):** SheetJS `0.18.5` from npm has known CVEs (Prototype Pollution / ReDoS) and lacks built-in ZIP decompression caps; accepted temporarily for MVP because legacy `.xls` MAT timetables require it. Mitigated in MVP by restricting the endpoint to authenticated admins, 10 MB upload cap, and magic-byte verification; post-MVP follow-up is migrating to a patched SheetJS tarball (`>=0.20.x`) or dropping `.xls` in favor of `exceljs` with decompression limits.

## Frontend import (SCRUM-93)

- **API client (`src/services/plan-import-types.ts`, `src/services/plan-import-http.ts`, `src/services/plan-import.ts`):** Sends `multipart/form-data` (`cohortId` + `file`, supporting web `File`/`Blob` and native `{ uri, name, type }` without manually setting `Content-Type` so the runtime generates the boundary) with `Authorization: Bearer <token>` to `POST ${EXPO_PUBLIC_API_URL}/imports/xlsx`. Requires `https://` for non-loopback `EXPO_PUBLIC_API_URL` targets (allowing `http://` only for loopback hosts such as `localhost`, `127.0.0.1`, or `::1`), uses `XMLHttpRequest` for upload/server-processing progress and `AbortSignal` cancellation, and maps HTTP/transport failures to typed error codes (`api-not-configured`, `cohort-not-configured`, `invalid-input`, `unauthorized`, `forbidden`, `not-found`, `file-too-large`, `invalid-xlsx`, `server-error`, `network-error`, `aborted`). `src/services/plan-import.ts` is the single service entry point and re-exports `resolveConfiguredCohortId`.
- **Environment configuration:** Requires `EXPO_PUBLIC_API_URL` (backend base URL; HTTPS for non-loopback) and `EXPO_PUBLIC_DEFAULT_COHORT_ID` (target cohort UUID; temporary configuration until a `GET /cohorts` endpoint is added in a follow-up ticket). When running Expo web against the local backend, `backend/.env` `CORS_ORIGINS` must include the Expo web origin (e.g. `http://localhost:8081`).
- **Report adapter & Polish error copy (`src/data/import-report.ts`):** `adaptBackendImportReport` adapts `XlsxImportResponse` across all three server outcomes (`completed`, `completed-with-errors`, `error`), parses `"w. <row> · <problem> · <column>"` with raw-string fallback, formats the three summary tiles (`poprawnych`, `błędów`, `ostrzeżeń`) and `v{planVersion}`, and maps every `PlanImportError` via `getPlanImportErrorCopy` with `retryable`, `requiresSignIn`, and `outcomeUncertain` flags (`server-error`, `network-error`, and `aborted` avoid claiming the plan is unchanged and advise checking the current plan before retrying).
- **Controller & screen (`src/hooks/use-plan-import.ts`, `src/app/admin/import.tsx`):** Enforces two-step confirmation (`"Zastąp plan semestru"`) showing the resolved `targetCohortId` before submit, renders `OfflineBanner` via `useNetworkStatus` and blocks upload/retry while retaining the picked file offline, guards against duplicate submits, cancels in-flight uploads on `"Zmień"` or unmount (with phase-accurate cancel hints for `uploading` vs `processing`), retains the selected file for `"Spróbuj ponownie"` on retryable errors, calls `session.handleUnauthorized(token)` on `401`, and uses theme tokens for light and dark mode.
- **PDF option (SCRUM-100):** the screen offers a format choice: Excel (XLSX/XLS), PDF IMF grid (one file) and PDF FK Planer cards (1 to 7 day files). The format and layout mapping, adding and removing PDF files and the derived selection state are pure functions in `src/data/import-source.ts`; the controller keeps `format`, `pdfFiles` and `pdfError` next to the XLSX `file` and sends a PDF selection as one `importPlanPdf` request (`POST /imports/pdf`). Confirmation, progress, cancel, report, retry, 401 and offline handling are shared with the XLSX path (and simulated mock PDF reports are flagged as demo-only so they never confirm a server replacement). Switching between PDF layouts preserves the picked files (both during selection and after a `pdf-unknown-layout` error, re-validating them for the target layout), while switching to or from Excel clears the selection.
- **Legacy cleanup follow-up:** `src/data/plan-parser.ts`, `src/services/plan-storage.ts`, unused local-report helpers in `src/data/import-report.ts`, and root `xlsx@^0.18.5` remain untouched in `SCRUM-93` (still referenced by `plan-storage.test.ts` and `session-lifecycle.test.ts`) and will be removed in a follow-up ticket once C3 offline plan storage replaces `plan-storage.ts`.

## PDF reader (SCRUM-99)

- **Why a separate Python process (`backend/pdf-reader/`):** the grid and card readers proven in SCRUM-40 and SCRUM-79 depend on pdfplumber's word positions, ruling lines and text lines; no Node library gives the same geometry, and a rewrite would lose the measured accuracy (IMF 15/15, FK Planer 8/8). Running it as a child process with a time limit also isolates a hostile or huge PDF from the Fastify process. The cost is a Python 3.13 runtime next to Node.
- **Why this JSON shape:** the reader stays layout-specific and knows nothing of the database; it emits neutral fields (`day` `mon`…, `kind` `lecture`…, `week` `A`/`B`/`null`, `null` for missing group, room, lecturer) plus file and page, and the Node runner maps them to `ParsePlanResult` (`weekday`, `ClassType`, `WEEK_A`/`WEEK_B`/`WEEKLY`) in one place. Error codes are the contract's 422 codes so the mapping is one to one; warnings carry `problem` as an English id so the Polish label lives in one place on the Node side. Zero classes is a success for the reader because the import, not the reader, decides that 0 classes is a failed import. Exit code 3 (`reader-internal-error`) separates a reader bug (500) from a bad file (422).
- **Process limits (`pdf-reader-runner.ts`):** the uploaded buffers are written to a fresh temp directory as `file-<n>.pdf` and the directory is always removed afterwards; the reader is spawned without a shell and with a reduced environment, killed (whole process tree) after `PDF_READER_TIMEOUT_MS` (default 20 s, result `pdf-reader-timeout`), and its stdout is capped at 5 MB. The runner never throws: a missing interpreter, a crash or an oversized or unreadable output is `reader-internal-error`.
- **Endpoint `POST /imports/pdf` (`backend/src/imports/routes.ts`):** checks run in this order and every refusal happens before the import transaction, so the plan is untouched: multipart parse (each `file` part at most 10 MB, `413 file-too-large`; file parts under another field name are drained and ignored), then `cohortId`, `layout`, file count (`grid` exactly 1, `cards` 1 to 7) and duplicate content (two parts with the same SHA-256, e.g. the same day picked twice, would save every class twice) give `400 invalid-input`; then the `.pdf` extension and `%PDF` magic bytes (`422 invalid-pdf`), the cohort (`404`), then the reader. At most 2 readers run at once per server (`MAX_CONCURRENT_PDF_READERS`); a third import gets `503 unavailable` instead of queueing, because each reader is a Python process holding up to 70 MB of uploads and an admin can simply retry. Reader file errors map one to one to `422`; `reader-internal-error` is logged with its detail and answered as `500 internal` without the detail, so that code never reaches the client. Several files are saved as one import: `fileName` joins the names with `, `, `fileSize` is the sum and `fileSha256` hashes the bytes concatenated in upload order. `plan_import.file_bytes` stores that concatenation too: it is not a valid PDF and cannot be split back into files. Kept because the column is only an audit trail today (nothing re-reads or serves it); a per-file child table is the fix if re-reading or download is ever needed.
- **Reader output is checked in Node (`checkReaderOutput`):** the runner does not trust the reader's JSON. A document of the wrong shape is a reader bug (`reader-internal-error`, 500). A class with a day outside `mon`…`sun`, a time that is not `HH:MM` or ends before it starts, an unknown kind, an empty subject or a non-text group, room or lecturer means the PDF did not fit the layout's assumptions (for example a grid whose headings are dates, which the reader returns as `2026-12-01`), so it is `422 pdf-unknown-layout` instead of a database error inside the transaction. An unknown warning `problem` is shown with its English id rather than failing the import.
- **Kinds in the IMF grid:** `K01`/`K02` cells are read as `lab` (computer lab groups: they belong to "Wstęp do programowania" and "Technologia informacyjna", whose lectures are separate cells) and a subject starting with "Język" without a kind marker as `language` (`LANGUAGE`, like XLSX `lektorat`). The `K` meaning is an assumption, listed in the todo's open questions. `other` still maps to `LECTURE` with a warning.
- **All grid pages are read:** every page with a text layer goes through the grid reader. Page 1 must be a grid (else `pdf-unknown-layout`); a later page without a grid becomes an `unread-page` warning ("Strona bez siatki planu, pominięto") instead of failing the import or being dropped silently.
- **Startup check:** `server.ts` logs a warning when the interpreter (`PDF_READER_PYTHON` or the venv) does not exist, since otherwise the first import is the first sign (as a 500).
- **Reader dependencies:** `requirements.txt` pins pdfplumber and every transitive package; CI runs `pip-audit` on it (pdfminer.six before 20251230 has known advisories). `PDF_READER_REQUIRED=1` in CI turns the "interpreter missing" skip of the Node reader tests into a failure.
- **Simplifications against the spikes:** only the IMF grid config is kept (`colored_boxes` and the `span`/`grid` time modes of the WILiT and architecture plans are dropped); the grid layout requires a row of at least two day headings, so an FK Planer print sent as `grid` is `pdf-unknown-layout` instead of 0 classes; the card layout requires a day heading line. Card lines the spike printed to stderr are now warnings.

## Data (Confluence ERD)

- `import_planu`: one import with status (`W_TOKU`, `ZAKONCZONY`, `BLAD`), counts of new, changed and conflicting items, and a report.
- `zajecia`: a class series (subject, group, type, weekday, hours, recurrence `CO_TYDZIEN` / `TYDZIEN_A` / `TYDZIEN_B` / `WYBRANE_DATY`, a source key used to match series between imports).
- `termin`: one occurrence with current values and the values from the last import (`zrodlo_*`), so a re-import can tell an import change from a manual one.
- `konflikt_importu`: a collision between a new import and a manual change, resolved by the change's author.

## OCR spike (SCRUM-40)

- Lives in `spikes/SCRUM-40-ocr/`: a script, a README with how to run it, the hand-made reference for each sample plan and the results table. It is not part of the app and is not reviewed as production code.
- Accuracy is measured as correctly read classes per plan, with each field compared to the reference; merged cells and multi-line entries are the known risk.
- Output: findings and a go/no-go for the ticket, drafted for the user to paste into Jira.

## Open questions

- Fixtures folder path and naming (SCRUM-39 bootstrap).
- File size limit for uploads: aligned at 10 MB across backend (`MAX_IMPORT_FILE_BYTES`, renamed from `MAX_XLSX_UPLOAD_BYTES` once PDF shared it), `contract/openapi.yaml`, and client (`MAX_PLAN_FILE_SIZE_BYTES`, `SCRUM-90`, `SCRUM-93`).
- Whether automatic download from faculty pages is feasible (SCRUM-39 quick test).
- Whether the PK XLSX layout differs between faculties enough to need several readers (P1).
