# plan-import todo

Epic: SCRUM-35 Plan import · Created 2026-11-24 by the bootstrap conversation · Extended for Epic SCRUM-89 (SCRUM-90, SCRUM-93).
Sources: SCRUM-35, SCRUM-39, SCRUM-40, SCRUM-33, SCRUM-89, SCRUM-90, SCRUM-93; ROADMAP J5; `contract/openapi.yaml`; Figma "AdminImport"; Confluence "Plany zajęć na PK", "28.10".

## Current state
Ticket in progress: SCRUM-93 (all steps `SCRUM-93.1`–`SCRUM-93.4` complete; ready for PR to `main`) · Branch: feat/SCRUM-93-admin-import-screen-backend · Next step: none (open PR for SCRUM-93)

~~Ticket in progress: SCRUM-40 · Branch: spike/SCRUM-40-ocr-spike (created 2026-11-24 from main) · Next step: ~~SCRUM-40.10~~ (done 2026-11-24) none in SCRUM-40; next action is the user's: paste findings.md into Jira, open the PR, decide open questions; then SCRUM-39 bootstrap~~ (2026-12-08: superseded; SCRUM-90 merged to main and SCRUM-93 started)

~~Ticket in progress: SCRUM-40 (40.1 to 40.8 done; 40.9 and 40.10 added 2026-11-24 on the user's request; the "Next step" below is ~~SCRUM-39 bootstrap~~ now SCRUM-40.9) · Branch: spike/SCRUM-40-ocr-spike ~~(not created yet)~~ (created 2026-11-24 from main) · Next step: SCRUM-39 bootstrap of steps. Next action is the user's: paste `spikes/SCRUM-40-ocr/findings.md` into Jira, open the PR, decide the open questions.~~ (2026-11-24: rewritten for clarity)

~~The SCRUM-40 hard stop (2026-11-24) is the day this file was created and the ticket is still To Do. Before SCRUM-40.1 starts, the team either moves the hard stop in Jira or the default decision is recorded (see Open questions).~~ (2026-11-24: hard stop moved by the team, see Open questions)

## Steps

### SCRUM-39 Plan file pickup: upload and a test download from a faculty page
Steps are added by the SCRUM-39 conversation (one acceptance criterion per step). Its fixtures step is the source of the spike's sample plans.

### SCRUM-40 OCR: reading a timetable from a PDF or an image
All files live in `spikes/SCRUM-40-ocr/`. Nothing goes into `src/` or the backend. Every tool writes the same CSV schema: `day,start,end,subject,kind,group,room,lecturer`.

- [x] SCRUM-40.1 Sample set and PDF classification (ticket question 1)
  - Files: `spikes/SCRUM-40-ocr/README.md` (setup and run commands, including Python version and venv), `spikes/SCRUM-40-ocr/requirements.txt`, `spikes/SCRUM-40-ocr/samples.md` (each sample: faculty, source URL, format, date fetched), `spikes/SCRUM-40-ocr/classify.py`, `spikes/SCRUM-40-ocr/samples/`, `spikes/SCRUM-40-ocr/.gitignore` (last two added 2026-11-24)
  - Done when: at least 3 real PK plans are available (at least one PDF and one screenshot), and `classify.py` prints for each PDF whether it has extractable text or is a scan; the answer to question 1 is written in the README.
  - Depends on: open questions on the timebox and the sample location ~~and the script language~~ (decided 2026-11-24: Python)
- [x] SCRUM-40.2 Hand-made reference for each sample
  - Files: `spikes/SCRUM-40-ocr/reference/<sample>.csv`
  - Done when: every sample has a reference CSV in the shared schema, covering an agreed slice of the plan (for example one group for one week), with its class count noted in `samples.md`.
  - Depends on: SCRUM-40.1
- [x] SCRUM-40.3 PDF text extraction and the scoring script
  - Files: `spikes/SCRUM-40-ocr/extract_pdf_text.py`, `spikes/SCRUM-40-ocr/score.py`, `spikes/SCRUM-40-ocr/output/pdf-text/`
  - Done when: `score.py` prints, per text PDF, classes read correctly out of the reference total and per-field hits; text PDFs only, scans are marked as not applicable.
  - Depends on: SCRUM-40.2
- [x] SCRUM-40.4 Tesseract on rendered PDF pages and screenshots
  - Files: `spikes/SCRUM-40-ocr/ocr_tesseract.py`, `spikes/SCRUM-40-ocr/output/tesseract/`
  - Done when: `score.py` prints the same metrics for Tesseract on every sample, and the README states the Tesseract and language-pack install on Windows.
  - Depends on: SCRUM-40.3
- [x] ~~SCRUM-40.5 One cloud OCR on the same samples (not run: no key)~~ (2026-11-24: withdrawn by the user; the script was never run against the service, so `ocr_cloud.py` and every cloud mention were removed from the code, README, `results.md` and `findings.md`)
  - Files: `spikes/SCRUM-40-ocr/ocr_cloud.py`, `spikes/SCRUM-40-ocr/output/cloud/`
  - Done when: `score.py` prints the same metrics for the chosen service, the key is read from an environment variable and never committed, and the README notes price, free tier and key setup; without a key the step records "not run" with those notes.
  - Depends on: SCRUM-40.3, open question on the cloud service
- [x] SCRUM-40.6 Results table and table-rebuild answer (ticket questions 2 and 3)
  - Files: `spikes/SCRUM-40-ocr/results.md`, `spikes/SCRUM-40-ocr/README.md` (reproduce command added 2026-11-24)
  - Done when: one command from the README reproduces the accuracy table per tool and sample from a clean checkout; `results.md` answers which tool reads the grid best (accuracy, cost, keys) and whether the table rebuilds or only raw text comes out, naming merged cells and multi-line entries where they failed.
  - Depends on: SCRUM-40.4, ~~SCRUM-40.5~~ (withdrawn 2026-11-24)
- [x] SCRUM-40.7 Effort estimate and findings draft (ticket question 4 and recommendation)
  - Files: `spikes/SCRUM-40-ocr/findings.md`
  - Done when: `findings.md` holds the extra work against XLSX, whether the admin must correct results by hand, the go/no-go for the MVP with reasons, and the proposed follow-up tickets, drafted for the user to paste into Jira.
  - Depends on: SCRUM-40.6
- [x] SCRUM-40.8 Docling with TableFormer on the same samples (added 2026-11-24 on the user's request)
  - Files: `spikes/SCRUM-40-ocr/ocr_docling.py`, `spikes/SCRUM-40-ocr/requirements-docling.txt`, `spikes/SCRUM-40-ocr/output/docling/`, `spikes/SCRUM-40-ocr/README.md`, `spikes/SCRUM-40-ocr/results.md`
  - Done when: `score.py output/docling` prints metrics for every sample, the README has the setup, `results.md` has a Docling column and row.
  - Depends on: SCRUM-40.6
- [x] SCRUM-40.9 PaddleOCR PP-Structure on the same samples (added 2026-11-24 on the user's request)
  - Files: `spikes/SCRUM-40-ocr/ocr_paddle.py`, `spikes/SCRUM-40-ocr/requirements-paddle.txt`, `spikes/SCRUM-40-ocr/output/paddle/`, `spikes/SCRUM-40-ocr/README.md`, `spikes/SCRUM-40-ocr/results.md`
  - Done when: `score.py output/paddle` prints metrics for every sample, the README has the setup, `results.md` has a PaddleOCR column and row.
  - Depends on: SCRUM-40.6
- [x] SCRUM-40.10 Update findings with the structure-aware tools (added 2026-11-24 on the user's request)
  - Files: `spikes/SCRUM-40-ocr/findings.md`
  - Done when: the answers, the recommendation and the follow-up tickets reflect 40.8 and 40.9.
  - Depends on: SCRUM-40.8, SCRUM-40.9

### P1 XLSX parser
Covered in backend by SCRUM-90 (`backend/src/imports/plan-parser.ts`); frontend copy in `src/data/plan-parser.ts` remains until SCRUM-93 switches the admin screen.

### P2 Semester import
Covered for single-cohort replacement by SCRUM-90 (`POST /imports/xlsx`); Sprint 4 diff-based conflict resolution (`changed_count`, `conflict_count`, preserving `plan_entry` / `change_notice`) remains open.

### P3 Automatic group assignment
Group creation and subgroup hierarchy (`student_group`) are handled during SCRUM-90 import; student one-time choice stays in Schedule.

### SCRUM-90 XLSX plan import on the backend (admin only)
- [x] SCRUM-90.1 Backend INF/MAT XLSX parser with cohort-band filtering and per-row error reporting
  - Files: `backend/src/imports/plan-parser.ts`, `backend/test/plan-parser.test.ts`
  - Done when: `node --test backend/test/plan-parser.test.ts` passes against `inf-zima-2026-2027.xlsx`, `mat-zima-2026-2027.xls`, and `mat-stosowana-2026-2027.xls`.
  - Depends on: SCRUM-83, SCRUM-53
- [x] SCRUM-90.2 Transactional plan import repository and occurrence generation
  - Files: `backend/src/imports/import-repo.ts`, `backend/test/plan-import.test.ts`
  - Done when: re-import replaces `class_series` for a cohort while preserving `student_group` and `group_membership`, handles `SELECTED_DATES` / exclusions, and avoids wiping the plan when 0 valid entries are parsed.
  - Depends on: SCRUM-90.1
- [x] SCRUM-90.3 Admin-only `POST /imports/xlsx` multipart route and docs
  - Files: `backend/src/imports/routes.ts`, `backend/src/app.ts`, `backend/src/server.ts`, `backend/package.json`, `AGENTS.md`, `docs/sections/plan-import/architecture.md`, `docs/sections/plan-import/plan-import_todo.md`
  - Done when: `npm --prefix backend run lint`, `typecheck`, and `test` pass with 401/403/400/404/413/422/201 coverage.
  - Depends on: SCRUM-90.2

### SCRUM-93 Admin import screen on the backend
Epic `SCRUM-89` · Depends on `SCRUM-90` · ROADMAP `J5` · Figma "AdminImport".
Replaces client-side parsing on the admin import screen with upload to `POST /imports/xlsx`, progress feedback, per-row backend report rendering, and retryable error handling (AC1–AC3).

- [x] SCRUM-93.1 Align 10 MB upload limit and add plan-import API client (`POST /imports/xlsx`) (AC1, AC3)
  - Files: `src/data/import-file.ts`, `src/data/__tests__/import-file.test.ts`, `src/services/plan-import-types.ts`, `src/services/plan-import-http.ts`, `src/services/plan-import.ts`, `src/services/__tests__/plan-import-http.test.ts`
  - Done when: `MAX_PLAN_FILE_SIZE_BYTES` in `src/data/import-file.ts` is aligned to `10 * 1024 * 1024` (10 MB, matching backend `MAX_XLSX_UPLOAD_BYTES` and `contract/openapi.yaml`); `plan-import-types.ts` models `XlsxImportResponse`, upload/processing progress callbacks, and typed `PlanImportResult` unions; `plan-import-http.ts` reads the target cohort UUID from `EXPO_PUBLIC_DEFAULT_COHORT_ID` (returning typed `'cohort-not-configured'` or `'api-not-configured'` errors when missing/invalid UUID), sends `multipart/form-data` (`cohortId` + `file`, cross-platform for web `File` and native `{ uri, name, type }`, without hardcoding `Content-Type` so the boundary is generated automatically) with `Authorization: Bearer <token>` to `POST ${EXPO_PUBLIC_API_URL}/imports/xlsx`, reports upload progress and switches to server-processing phase once bytes are sent, and maps `201` plus `400`/`401`/`403`/`404`/`413`/`422`/`5xx`/network/abort failures to typed error codes; `plan-import.ts` is the single service entry point; unit tests cover every response/error path and `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: none
- [x] SCRUM-93.2 Backend import report adapter and Polish error copy (AC1, AC2, AC3)
  - Files: `src/data/import-report.ts`, `src/data/__tests__/import-report.test.ts`
  - Done when: pure functions parse backend `report.errors` and `report.warnings` strings (`"w. <row> · <problem> · <column>"`, with graceful raw-string fallback so no backend error is dropped) into row-error items naming row and problem (AC2), adapt `XlsxImportResponse` for all 3 server outcomes (clean `COMPLETED`, partial-error `COMPLETED` with valid rows imported + `"BŁĘDY W PLIKU"` + `"Wgraj poprawiony plik"`, and `ERROR` with 0 valid rows keeping the existing plan untouched + `"Wgraj poprawiony plik"`) into 3 summary tiles (`poprawnych` = `newCount`, `błędów` = `report.errors.length`, `ostrzeżeń` = `report.warnings.length`) and status cards showing `planVersion` (`v{planVersion}`), format upload/processing progress labels, and map every `PlanImportError` to clear Polish UI copy plus retryability; unit tests verify all report shapes and error codes, and `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: SCRUM-93.1
- [x] SCRUM-93.3 Wire admin import screen to backend upload, progress, report layout, and retry (AC1, AC2, AC3)
  - Files: `src/app/admin/import.tsx`, `src/hooks/use-plan-import.ts`, `src/hooks/__tests__/use-plan-import.test.ts`
  - Done when: `src/app/admin/import.tsx` no longer imports `plan-parser.ts`, `plan-storage.ts`, `convertXlsToXlsxBuffer`, `extractSheetRows`, `readPickedFileBytes`, or uses fake `CHECK_DELAY_MS` timers; copy reflects the 10 MB limit; two-step UX shows the picked file card with `"Zastąp plan semestru"` (plus `"Zmień"`) after extension + 10 MB validation, and pressing `"Zastąp plan semestru"` sends the file through `planImportService` with `useSession().token`, displays live upload/server-processing progress (guarding against duplicate submits and cancelling stale runs on unmount or `"Zmień"`), renders the backend's summary tiles (`poprawnych` / `błędów` / `ostrzeżeń`), `planVersion` metadata, warnings when present, and per-row `"BŁĘDY W PLIKU"` list (including partial-error `COMPLETED` with `"Wgraj poprawiony plik"`), shows a clear Polish `ErrorState` with `"Spróbuj ponownie"` reusing the retained picked asset (plus `"Wybierz inny plik"`) on backend/network errors (AC3), and calls `session.handleUnauthorized(token)` on `401`; light and dark mode use theme tokens only; `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass.
  - Depends on: SCRUM-93.1, SCRUM-93.2
- [x] SCRUM-93.4 End-to-end verification (light/dark mode) and docs update (AC1, AC2, AC3, DoD)
  - Files: `docs/sections/plan-import/architecture.md`, `docs/sections/plan-import/plan-import_todo.md`, `AGENTS.md`
  - Done when: legacy `src/data/plan-parser.ts`, `src/services/plan-storage.ts`, and root `xlsx@^0.18.5` remain untouched for follow-up cleanup; verified via automated unit/mocked-HTTP tests plus a manual authenticated backend smoke test against local Fastify + PostgreSQL 17 (`db:reset`, `db:seed`, `db:seed:plan`) with a valid PK fixture (`src/fixtures/plans/inf-zima-2026-2027.xlsx`), a file containing row errors, an invalid/oversized file, and a simulated backend/network failure + retry in both light and dark mode; `architecture.md`, `AGENTS.md` ("Exists vs planned"), and `plan-import_todo.md` reflect the new backend-powered import screen; root `npx expo lint`, `npx tsc --noEmit`, and `npm test` pass and PR body is ready.
  - Depends on: SCRUM-93.3

## Open questions
- [x] The SCRUM-40 hard stop is 2026-11-24 and the spike has not started: move the hard stop, or record the ticket's default (XLSX only in the MVP, PDF/OCR after the MVP) and close the spike (team, Jira SCRUM-40)
  - Decided 2026-11-24: hard stop moved. The new date is not yet in Jira (due date still 2026-11-24); the user updates it.
- [x] Where the spike's sample plans live while the SCRUM-39 fixtures folder does not exist yet: wait for SCRUM-39, or let the spike create the fixtures folder (team, SCRUM-39)
  - Decided 2026-11-24: in `spikes/SCRUM-40-ocr/samples/`. SCRUM-39 creates its own fixtures folder later and may copy them.
- [x] Spike script language: Python (pdfplumber, pytesseract, no change to root lint and `tsconfig.json`) or Node (pdf.js, tesseract.js, needs the folder excluded from lint and typecheck) (user, SCRUM-40)
  - Decided 2026-11-24: Python. pdfplumber exposes word positions and ruling lines needed to rebuild the grid, and the spike code is not reused; only the findings and the CSV schema carry over to the backend.
- [x] ~~Which cloud OCR to test and whose key pays for it: Google Vision or Azure Document Intelligence (team, SCRUM-40)~~
  - Closed 2026-11-24: the user dropped cloud OCR from the spike; no cloud service is measured or recommended.
  - 2026-11-24: user chose Azure Document Intelligence prebuilt-layout for the script; not run, no key. Whose key pays stays open.
- [ ] Whether screenshots from the Architecture faculty PDFs count as the image sample (team, SCRUM-40)
  - 2026-11-24: the Architecture PDFs are text PDFs; the screenshots are separate PNG files on the same page. `arch-ak-sem5.png` is used as the image sample until the team says otherwise. Confluence "Plany zajęć na PK" describes them as PDFs with screenshots, which conflicts with this.
- [x] **Cohort target (`cohortId`) discovery for `POST /imports/xlsx`:** `POST /imports/xlsx` (`backend/src/imports/routes.ts`, `contract/openapi.yaml`) requires a valid PostgreSQL `cohortId` UUID, and `backend/scripts/seed-plan.ts` generates cohort UUIDs dynamically (`gen_random_uuid()`). No `GET /cohorts` or `GET /imports/cohorts` endpoint exists in `backend/src/` or `contract/openapi.yaml`. Decide between (a) adding an admin-only `GET /imports/cohorts` (or `GET /cohorts`) endpoint + updating `contract/openapi.yaml` so the admin selects a cohort on the import screen (proposed backend addition/follow-up ticket), or (b) using an env/config fallback (`EXPO_PUBLIC_DEFAULT_COHORT_ID`) for `SCRUM-93` until a cohorts endpoint lands (user/team, Jira `SCRUM-93` / `SCRUM-89`). Blocks `SCRUM-93.1` and `SCRUM-93.3`.
  - Decided 2026-12-08: use configuration (`EXPO_PUBLIC_DEFAULT_COHORT_ID`) for `SCRUM-93`; a `GET /cohorts` endpoint stays out of scope for this ticket.
- [x] **Real backend auth token while `src/services/auth.ts` still points to `auth-mock.ts`:** `useSession().token` currently holds a mock token that PostgreSQL's `session` table rejects with `401 unauthorized`. Confirm whether `SCRUM-93.4` E2E waits for C6/auth-http login integration or verifies with unit/mocked-HTTP tests plus a manual authenticated backend smoke test (user/team, Jira `SCRUM-93` / `SCRUM-89`). Affects `SCRUM-93.4`.
  - Decided 2026-12-08: keep as proposed — verify `SCRUM-93` with unit/mocked-HTTP tests plus manual authenticated backend smoke test, without pulling C6 login integration into `SCRUM-93`.
- [x] **Upload trigger vs old two-step `"Zastąp plan semestru"` button and partial-error `201 COMPLETED`:** Unlike the old local mock flow (validate first, then click `"Zastąp plan semestru"` only when `errorCount === 0`), backend `POST /imports/xlsx` (`SCRUM-90`) parses and immediately replaces `class_series` in one request whenever `entries.length > 0` (even if `report.errors.length > 0`), and keeps the old plan untouched (`status: 'ERROR'`) only when `entries.length === 0`. Confirm whether picking a file should upload immediately or require an explicit `"Importuj i zastąp plan"` confirmation tap first, and confirm that partial-error `COMPLETED` responses should show the saved count alongside `"BŁĘDY W PLIKU"` + `"Wgraj poprawiony plik"` (user, Jira `SCRUM-93`). Blocks `SCRUM-93.2` and `SCRUM-93.3`.
  - Decided 2026-12-08: keep two-step explicit `"Zastąp plan semestru"` button after picking a valid file (no upload until confirmed), and support partial-error `201 COMPLETED` responses showing imported count alongside `"BŁĘDY W PLIKU"` and `"Wgraj poprawiony plik"`.
- [x] **Third summary tile (`groupCount` not in `XlsxImportResponse`):** The existing report layout shows `poprawnych`, `błędów`, `grup`, whereas `contract/openapi.yaml` `XlsxImportResponse` returns `newCount`, `report.errors`, `report.warnings`, and `planVersion` (no `groupCount`). Confirm replacing the third tile with `ostrzeżeń` (`report.warnings.length`) or `wersja` (`v{planVersion}`) without changing the contract, versus adding `groupCount` to `contract/openapi.yaml` + `backend/src/imports/` (user/team, Jira `SCRUM-93`). Blocks `SCRUM-93.2`.
  - Decided 2026-12-08: replace `"grup"` with `"ostrzeżeń"` (`report.warnings.length`) and display `planVersion` (`v{planVersion}`) in the result card, without changing `contract/openapi.yaml` or backend.
- [x] **Cleanup of legacy client-side parser (`src/data/plan-parser.ts`), `src/services/plan-storage.ts`, and root `xlsx@^0.18.5`:** `plan-storage.test.ts` and `session-lifecycle.test.ts` (`SCRUM-44`/`SCRUM-54`) still import `createStoredPlanRecord` (`src/data/import-file.ts`), `StructuredPlan` (`src/data/plan-parser.ts`), and `planStorageService` (`src/services/plan-storage.ts`). Keep them untouched in `SCRUM-93` (decoupling only `src/app/admin/import.tsx`) and track full removal of client `xlsx` + `plan-parser.ts` as a follow-up ticket once C3 offline plan storage replaces `plan-storage.ts` (user/team, proposed follow-up ticket under `SCRUM-89`).
  - Decided 2026-12-08: keep `src/data/plan-parser.ts`, `src/services/plan-storage.ts`, and root `xlsx@^0.18.5` untouched in `SCRUM-93` (only decouple `src/app/admin/import.tsx`) and defer removal to a follow-up ticket.

## Handoff log
### 2026-11-24 · bootstrap
- Done: created this file with SCRUM-40 steps; SCRUM-39 and P1–P3 have headings only.
- Next conversation needs to know: SCRUM-40.1 cannot start until the timebox and the sample location are decided.
- Fragile / not covered: SCRUM-39 steps were not planned in this conversation, against the section rule that the bootstrap plans both tickets.

### 2026-11-24 · SCRUM-40.1
- Done: 4 samples in `spikes/SCRUM-40-ocr/samples/` (3 text PDFs from IMF, WILiT, Architecture; 1 PNG from Architecture), `classify.py` on pdfplumber, venv on Python 3.13. Question 1 answered in the README: all 78 timetable PDFs on the three faculty pages are text PDFs.
- Next conversation needs to know: SCRUM-40.2 picks the reference slice per sample; WILiT uses date columns, not weekdays, so "one group for one week" means one date column there.
- Fragile / not covered: thresholds (50 chars, 50% image cover) are tuned on these files only; no automated tests for the spike scripts (throwaway code, checked against the real samples).

### 2026-11-24 · SCRUM-40.2
- Done: hand-made references in `spikes/SCRUM-40-ocr/reference/` (IMF 15 classes for the whole plan, WILiT 8 classes for two date columns, Architecture PDF 12 classes for Wednesday, Architecture PNG 13 classes for Monday and Tuesday); slices, kind mapping and ambiguities are in `samples.md`. Rows were confirmed against the rendered pages, not copied from extractor output.
- Next conversation needs to know: the scorer must compare only inside each slice (a tool will output the whole plan); `day` is a weekday id or an ISO date, `group` is a studio/subgroup/letter as printed, empty strings are meaningful. WILiT `subject` is the printed code, not the legend name. Architecture "A4, SK" stays whole in `lecturer`.
- Fragile / not covered: the references were made in one pass by one reader; the PNG is low resolution and its lecturer spellings are readings. Ambiguous cells (merged W+Ćw, diagonal split, half-year cells) are decided only in `samples.md`; scoring should be tolerant on those rows or the team should re-check them.

### 2026-11-24 · SCRUM-40.3
- Done: `extract_pdf_text.py` (pdfplumber, one generic pipeline: time labels, day/date headers, cell boxes from filled rects or black rules, regex field parsing) and `score.py <output dir> [--markdown]` (greedy one-to-one match inside the reference slice, per-field hits, extra rows; `n/a (image)` for the PNG). Output in `output/pdf-text/`. Classes correct: IMF 15/15, WILiT 5/8, Architecture PDF 7/12; the PNG is not applicable.
- Next conversation needs to know: `score.py` runs from `spikes/SCRUM-40-ocr/` and is reusable unchanged for `output/tesseract` and `output/cloud` (CSV files named like the reference files). The generic part is the grid rebuild; the per-sample config only picks the time source (`text`, `span`, `grid`), the cell-box source (`rules` or `fill`) and the word tolerance. Field regexes (room, lecturer, group) are tuned to these three layouts, so IMF 15/15 overstates how generic they are.
- Fragile / not covered: WILiT MAT lecturer needs the legend (not read; 3 misses). Architecture small cells print letter-spaced text ("W P R O W A D Z E N I E"), so 5 subjects are wrong. Fill rects on IMF run across adjacent day columns, so black rules had to be used there. Rotated studio labels (P1..S3) give `group` for Architecture only through a side-label lookup. Only page 1 is read; the other days and date columns are extracted but not scored.


### 2026-11-24 · SCRUM-40.4
- Done: `ocr_tesseract.py` (Tesseract 5.4.0 via pytesseract 0.3.13, `pol` from tessdata_best in gitignored `tessdata/`; pixels only: pdfplumber render at 300 dpi, PNG upscaled 3x) and `output/tesseract/`. Cells are rebuilt by grouping OCR lines, no grid-line detection; field parsing is imported from `extract_pdf_text.py`. README has the Windows install and run commands. Classes correct: IMF 4/15, WILiT 0/8, Architecture PDF 0/12, Architecture PNG 0/13. Run time: PNG 5.0 s, Arch PDF 9.3 s, IMF 2.0 s, WILiT 3.9 s.
- Next conversation needs to know: `score.py output/tesseract` works unchanged. OCR text itself is mostly right on the clean PDFs (IMF headers, hours, subjects read well); the loss is in cell rebuild. WILiT and the PNG return 0 rows (WILiT has no usable time labels at one x and cells carry no range; the PNG 3x upscale is read as garbage, `|` borders glued to times, header "poniedziałek" row not found). Run it without `-I` (it imports `extract_pdf_text`).
- Fragile / not covered: grouping by line proximity merges neighbouring cells vertically (no rule detection), so rows depend on the 1.3x line-height gap; a pixel-based line detector would likely lift IMF and Architecture a lot but was not tried (timebox). Diacritics were fine at 300 dpi with `pol`; letter-spaced Architecture text breaks it as in the PDF-text tool. The PNG is untried at other scales or psm modes.

### 2026-11-24 · SCRUM-40.4 (grid-line rebuild)
- Done: `ocr_tesseract.py` now detects ruling lines from pixels (Pillow only: binarize, dark runs found with a bytes regex per row, vertical lines on a rotated copy, adjacent pixel rows merged), builds cell boxes with `rule_box` from `extract_pdf_text.py`, assigns OCR words to boxes and feeds `parse_cell`. Day comes from the nearest header above the box (works for stacked day bands), times from the cell text, from `cell_times` in `span` mode (WILiT) or from the nearest time label otherwise. The old line-proximity grouping stays as a fallback when fewer than 4 rules are found. Classes correct, before to after: IMF 4/15 to 12/15, WILiT 0/8 to 1/8, Architecture PDF 0/12 to 0/12 (day 12/12, room 8/12), Architecture PNG 0/13 to 0/13. Run time: PNG 4.8 s, Arch PDF 9.7 s, IMF 2.0 s, WILiT 4.2 s.
- Next conversation needs to know: the comparison is now fair for ruled tables (IMF: OCR 12/15 vs pdf-text 15/15). Remaining IMF losses: a letter-spaced "EEN DEN" junk row and K01/K02 group letters landing in subject text. WILiT: OCR drops some date headers (16.10.2026 not read), so the Saturday column is assigned to the wrong date, and GLG/RTC cells split into two rows when the group code is read as "glo1". Architecture PDF: cells are colored fills with no ruling lines, so boxes span the whole day column and merge several classes; day is right but subject is not. Architecture PNG: no weekday header is recognized at all, so 0 rows (the fill-edge detection and header reading were not tried).
- Fragile / not covered: thresholds (dark below 140, line length 4 percent of width, box minimum 40 px, 40 px header tolerance) were tuned only against these samples; a fill-edge detector (gray-level jumps) is the untried step that would help the Architecture layouts. The `KO1` to `K01` fix is a one-line OCR confusion patch.

### 2026-11-24 · SCRUM-40.5
- Done: `ocr_cloud.py` (stdlib only, 74 lines) for Azure Document Intelligence `prebuilt-layout`, API `2024-11-30` (GA). Key and endpoint come from `AZURE_DI_ENDPOINT` and `AZURE_DI_KEY`; without them it prints `not run: ...`, exits 0 and writes nothing. Tables are converted to the shared CSV (column header row to day, first column to time, cell text to `parse_cell`). README section has key setup, run commands and free-tier limits. `score.py output/cloud` prints `n/a` for every sample.
- Next conversation needs to know: the cloud step is not run, so SCRUM-40.6 has no cloud row; record it as "not run (no key)" in the results table. The script was never executed against the live service. The pricing page showed "$-" for S0, so the price is not recorded; only F0 (500 pages per month, first 2 pages of a PDF, 4 MB) is.
- Fragile / not covered: the table-to-CSV mapping assumes the header row is row 0 and times sit in column 0 of one table; stacked day bands, date columns (WILiT) and multi-table pages are untested. `Content-Type` of the upload comes from the file extension.

### 2026-11-24 · SCRUM-40.6
- Done: `results.md` with the accuracy table per tool and sample (verbatim `score.py --markdown`), cost and keys per tool, answers to questions 2 and 3, and a list of measurement limits. README has one reproduce command (Git Bash chain and PowerShell loop, no new script). Verified in a fresh `git clone` of the branch: venv, `requirements.txt`, `pol`/`eng` tessdata download as documented, then the command; the table matched the committed outputs and no output file changed. PowerShell variant also run.
- Next conversation needs to know: answer to question 2 is pdfplumber on text PDFs (15/15, 5/8, 7/12) with the caveat that regexes and config are tuned on these 3 layouts; Tesseract 12/15, 1/8, 0/12, 0/13; Azure DI not run. Answer to question 3: the table rebuilds on ruled PDFs, only partly on colored-fill layouts, and not from the low-res PNG. SCRUM-40.7 needs the extra-work estimate against XLSX and the go/no-go; the PDF-only-for-text-PDFs finding (78 of 78 text) matters there.
- Fragile / not covered: the whole run takes about 25 s and depends on `tessdata/` being downloaded by hand (gitignored). The numbers come from 4 samples, page 1 only, tuned on the scored files.

### 2026-11-24 · SCRUM-40.7
- Done: `spikes/SCRUM-40-ocr/findings.md`, a paste-ready Jira comment draft: answers to questions 1-4, extra work against XLSX, admin correction (yes), recommendation no-go for the MVP (XLSX only; text-PDF import and a review screen as post-MVP candidates; OCR not worth planning), 4 follow-up tickets, open items. Jira SCRUM-40 was read (read only) and matches the todo file.
- Next conversation needs to know: the person-day figures are a rough estimate from 4 samples, not a measurement, and no XLSX-parser effort exists in the docs. The follow-up tickets are drafts, nothing was created in Jira. The user still decides whose cloud key pays, whether the PNG counts as the image sample, and updates the Jira due date. The SCRUM-39 steps are still missing; the next conversation bootstraps them (its fixtures step can take over `samples/` and `reference/`).
- Fragile / not covered: the recommendation rests on 4 samples and a tuned reader; the Azure result may change the OCR part of it.

### 2026-11-24 · SCRUM-40.8
- Done: `ocr_docling.py` (69 lines; Docling 2.152.0, layout model plus TableFormer ACCURATE, OCR on with `lang=["pl"]`), `requirements-docling.txt` (docling, CPU torch 2.15.0 and torchvision 0.29.2, pdfplumber 0.11.7), separate gitignored `.venv-docling` on Python 3.13 via `uv` (wheels were available, no older Python needed). Output in `output/docling/`. Classes correct: IMF 0/15, WILiT 2/8, Architecture PDF 0/12, Architecture PNG 0/13. Run time 8.3 to 26.4 s per sample on CPU; model download 506 MB (layout 164 MB, TableFormer 342 MB), venv 1.3 GB. README has the setup and the reproduce command includes Docling; `results.md` has the Docling column, rows and paragraph.
- Next conversation needs to know: the layout model labelled the IMF and Architecture PDFs and the PNG as one picture, so no table was detected there; only WILiT produced tables. SCRUM-40.9 (PaddleOCR) is next; use another venv (`.venv-paddle`) and the same CSV conversion idea (header row to day, row header to time, `parse_cell`). Run Docling with `PYTHONUTF8=1`. The Docling venv needs `pdfplumber` because `extract_pdf_text.py` imports it at module level.
- Fragile / not covered: the table-to-CSV conversion assumes a day header row inside the table and the time in column 0; it was not tuned after the first run. Why the layout model rejects the vector-drawn grids was not investigated (for example rendering at another scale); it may be fixable and was out of this step's scope.

### 2026-11-24 · SCRUM-40.9
- Done: `ocr_paddle.py` (about 100 lines; PaddleOCR 3.7.0, paddlepaddle 3.3.1 CPU, `TableRecognitionPipelineV2` with layout detection off, `latin_PP-OCRv5_mobile_rec` for Polish, `enable_mkldnn=False`), `requirements-paddle.txt`, gitignored `.venv-paddle` (Python 3.13 via `uv`, wheels available; about 1 GB), output in `output/paddle/`. HTML tables with rowspan and colspan are parsed with stdlib `html.parser` and converted like the Docling step. Classes correct: IMF 1/15, WILiT 2/8, Architecture PDF 0/12, Architecture PNG 0/13. Run time 15.7 to 86.5 s per sample; models about 970 MB downloaded on first run. README has the setup and the reproduce command includes PaddleOCR; `results.md` has the PaddleOCR column, per-field block, cost row and a paragraph.
- Next conversation needs to know: SCRUM-40.10 updates `findings.md` with both structure-aware tools: neither beat pdfplumber (15/15, 5/8, 7/12) or lifted the Architecture samples above 0; Docling found no table on three samples, PaddleOCR found a table everywhere but no weekday header on the Architecture ones. Run PaddleOCR with `PYTHONUTF8=1`; oneDNN must stay off on this CPU build or inference crashes.
- Fragile / not covered: layout detection was off (whole page is one table); with it on, the legend on WILiT and titles would be separated, untried. No upscaling of the PNG and no other `text_det_limit_side_len` tried. The CSV conversion expects a day header row inside the table and the time in column 0; it was not tuned after the first run.

### 2026-11-24 · SCRUM-40.10
- Done: `findings.md` updated with Docling and PaddleOCR: intro note, Q2 (scores, causes, cost), Q3 (failure modes not fixed), one new reason in the recommendation (still no-go), cloud OCR ticket marked as the only untested class. No new follow-up ticket.
- Next conversation needs to know: SCRUM-40 has no steps left. The user pastes findings.md into Jira, opens the PR and decides the open questions; then the SCRUM-39 bootstrap of steps.
- Fragile / not covered: Docling and PaddleOCR were run with default-ish settings and untuned CSV conversion, so their scores are lower bounds, not proof they cannot work.

### 2026-11-24 · SCRUM-40.5 withdrawn
- Done: on the user's request removed `ocr_cloud.py`, the Azure README section and its parts of the reproduce command, the Azure column, `cloud` block and cost row in `results.md`, and the Azure statements, the cloud OCR follow-up ticket and the cloud-key open item in `findings.md`. Step 40.5 and the cloud open question are struck through, not deleted.
- Next conversation needs to know: the spike now compares pdfplumber, Tesseract, Docling and PaddleOCR only. `results.md` still lists "no cloud OCR service was measured" as a limit of the measurement.
- Fragile / not covered: the section `AGENTS.md` still lists "one cloud OCR" as part of spike step 2; that rule was not changed.

### 2026-12-07 · SCRUM-90
- Done: fixed cohort-band filtering (`extractOfferBands` + `matchesCohortTarget`), `SELECTED_DATES` / `WEEK_A` / `WEEK_B` / `bez ...` / half-semester / biweekly occurrence generation (aligned with `week_a_start = '2026-11-09'` / `mondayOfWeek(startDate)`), 0-valid-entries safety (`status: 'ERROR'` without wiping `class_series`), whole-cohort classes (`cały rocznik / wskazani uczestnicy`) stored with `student_group_id = NULL`, group kind & hierarchy rules (`LANGUAGE`, `ELECTIVE`, no wrong `parentCode` on `LAB`/`EXERCISE` parents), lecturer name splitting, nullable PE/missing lecturers, normalized rooms, safe `ROLLBACK` + `client.release(broken)`, batch `unnest` inserts, magic-byte + filename checks, expanded unit/integration tests, and section docs.
- Next conversation needs to know: `POST /imports/xlsx` expects the target `cohortId` to match one offer band inside the uploaded file (e.g. `Informatyka` FIRST sem 3, `Informatyka` SECOND sem 2 `CY`, `Matematyka` FIRST sem 3); `src/data/import-file.ts` still has a 15 MB limit while backend/OpenAPI use 10 MB (align in SCRUM-93); SCRUM-84 `plan-repo.ts` must include `cs.student_group_id IS NULL` so students receive whole-cohort classes.
- Fragile / not covered: `DELETE FROM class_series` on re-import cascades into `plan_entry` (and future `change_notice`/`room_proposal` rows) until Sprint 4 diff-based re-import; `xlsx@0.18.5` remains an accepted MVP dependency risk until upgraded or replaced post-MVP.

### 2026-12-08 · SCRUM-93 todo preparation
- Done: audited the repository (`src/app/admin/import.tsx`, `src/data/import-file.ts`, `src/data/import-report.ts`, `src/services/auth.ts`, `src/state/session.tsx`, `backend/src/imports/routes.ts`, `backend/src/imports/import-repo.ts`, `backend/src/imports/plan-parser.ts`, `backend/scripts/seed-plan.ts`, `contract/openapi.yaml`, and `docs/sections/plan-import/`) against Jira `SCRUM-93` (Epic `SCRUM-89`, depends on `SCRUM-90`, ROADMAP `J5`); updated `Current state`, added steps `SCRUM-93.1`–`SCRUM-93.4`, and recorded 5 open questions/gaps. No production code written.
- Next conversation needs to know: confirm the blocking open questions (`cohortId` discovery, immediate upload vs confirm button / partial-error UX, and the third summary tile since `XlsxImportResponse` has no `groupCount`) before starting `SCRUM-93.1` on branch `feat/SCRUM-93-admin-import-screen-backend`. Do not delete `src/data/plan-parser.ts`, `src/services/plan-storage.ts`, or `createStoredPlanRecord` during `SCRUM-93` because `session-lifecycle.test.ts` and `plan-storage.test.ts` still depend on them.
- Fragile / not covered: `src/services/auth.ts` is still wired to `auth-mock.ts` on `main`, so live authenticated uploads to PostgreSQL-backed `POST /imports/xlsx` require either real backend login (C6) or a live backend session token during manual E2E verification. Also remember not to set `Content-Type: multipart/form-data` manually when uploading `FormData` so the runtime generates the multipart boundary, and note `backend/src/app.ts` CORS allows `authorization` and `content-type` and exposes `x-plan-version` and `x-plan-hash`.

### 2026-12-08 · SCRUM-93 decisions confirmed
- Done: recorded user decisions on all 5 `SCRUM-93` open questions (`EXPO_PUBLIC_DEFAULT_COHORT_ID` config for target cohort; two-step `"Zastąp plan semestru"` upload confirmation + partial-error `201 COMPLETED` report handling; third summary tile switched to `ostrzeżeń` with `planVersion` in the status card; unit/mocked-HTTP tests + manual backend smoke test without pulling C6 login into `SCRUM-93`; legacy `plan-parser.ts`/`plan-storage.ts`/`xlsx` left untouched for follow-up cleanup) and unblocked `SCRUM-93.1`–`SCRUM-93.4`. No production code written.
- Next conversation needs to know: all blocking decisions for `SCRUM-93` are resolved; ready to start `SCRUM-93.1` on branch `feat/SCRUM-93-admin-import-screen-backend`.
- Fragile / not covered: none beyond notes in the previous handoff entry (`EXPO_PUBLIC_API_URL` + `EXPO_PUBLIC_DEFAULT_COHORT_ID` must be documented clearly in `docs/sections/plan-import/architecture.md` in `SCRUM-93.4`).

### 2026-12-08 · SCRUM-93.1
- Done: aligned `MAX_PLAN_FILE_SIZE_BYTES` to `10 * 1024 * 1024` (10 MB) in `src/data/import-file.ts` and updated `src/data/__tests__/import-file.test.ts`; added `src/services/plan-import-types.ts`, `src/services/plan-import-http.ts` (`createPlanImportHttpClient` sending `multipart/form-data` with `cohortId` + `file`, Bearer auth, no manual `Content-Type`, XHR upload/processing progress, `AbortSignal` cancellation, and typed `201`/`400`/`401`/`403`/`404`/`413`/`422`/`5xx`/network error mapping), `src/services/plan-import.ts` entry point, and `src/services/__tests__/plan-import-http.test.ts`. Verified with `npx expo lint` (with `EXPO_NO_TELEMETRY=1`), `npx tsc --noEmit`, and `npm test` (50 suites, 622 tests passing).
- Next conversation needs to know: proceed to `SCRUM-93.2` on branch `feat/SCRUM-93-admin-import-screen-backend` to add the backend report adapter (`XlsxImportResponse` → summary tiles `poprawnych` / `błędów` / `ostrzeżeń`, `planVersion`, row-error parsing for `report.errors` and `report.warnings`) and Polish error copy for `PlanImportError` in `src/data/import-report.ts` + `src/data/__tests__/import-report.test.ts`.
- Fragile / not covered: `plan-import-http.ts` is verified with fake XHR/FormData unit tests in Jest; real multipart upload against Fastify (`POST /imports/xlsx`) on web/native will be exercised in `SCRUM-93.4`.

### 2026-12-08 · SCRUM-93.2
- Done: added backend report parsing (`parseBackendReportMessage`, `parseBackendReportItems`, `formatBackendReportItem` for `"w. <row> · <problem> · <column>"` with raw-string and blank fallbacks), response adapter (`adaptBackendImportReport` covering clean `COMPLETED`, partial-error `COMPLETED`, and `ERROR` outcomes with `v{planVersion}`, `formatBackendSummaryTiles` for `poprawnych` / `błędów` / `ostrzeżeń`), progress formatting (`formatPlanUploadProgress`, `getPlanImportProgressPresentation`), and Polish error copy + retryability/sign-in flags (`PLAN_IMPORT_ERROR_COPY`, `getPlanImportErrorCopy`) in `src/data/import-report.ts`, plus 17 unit tests in `src/data/__tests__/import-report.test.ts`. Verified with `npx expo lint` (`EXPO_NO_TELEMETRY=1`), `npx tsc --noEmit`, and `npm test` (50 suites, 639 tests passing).
- Next conversation needs to know: proceed to `SCRUM-93.3` on branch `feat/SCRUM-93-admin-import-screen-backend` to add `src/hooks/use-plan-import.ts` and rewire `src/app/admin/import.tsx` to upload through `planImportService`, render `adaptBackendImportReport` + `getPlanImportProgressPresentation`, and display `ErrorState` via `getPlanImportErrorCopy` with retry and `401` handling.
- Fragile / not covered: legacy local-parser exports (`buildImportReport`, `extractSheetRows`, `formatSummaryTiles`, `canReplaceSemesterPlan`, `resolveImportResultActions`) remain intact in `src/data/import-report.ts` until `src/app/admin/import.tsx` decouples in `SCRUM-93.3`.

### 2026-12-08 · SCRUM-93.3
- Done: added `createPlanImportController` and `usePlanImport` in `src/hooks/use-plan-import.ts` (two-step file validation + `"Zastąp plan semestru"` submit, duplicate-submit lock, `AbortController` cancellation on `"Zmień"` or unmount, live upload/processing progress, asset retention for `"Spróbuj ponownie"` on retryable errors, and `session.handleUnauthorized(token)` on `401`), added 13 controller unit tests in `src/hooks/__tests__/use-plan-import.test.ts`, and rewired `src/app/admin/import.tsx` to `usePlanImport()` (removing client-side `plan-parser.ts`, `plan-storage.ts`, `import-file.ts`, and `CHECK_DELAY_MS` timers; 10 MB copy; `poprawnych`/`błędów`/`ostrzeżeń` tiles; `v{planVersion}` badge; per-row `BŁĘDY W PLIKU` and `OSTRZEŻENIA` lists; `ErrorState` retry banner; theme-token-only styling).
- Next conversation needs to know: proceed to `SCRUM-93.4` on branch `feat/SCRUM-93-admin-import-screen-backend` for manual authenticated backend smoke testing against Fastify + PostgreSQL 17 (`db:reset`, `db:seed`, `db:seed:plan`) in light and dark mode, updating `docs/sections/plan-import/architecture.md`, `AGENTS.md`, and `plan-import_todo.md`, and preparing the PR.
- Fragile / not covered: `src/app/admin/import.tsx` JSX rendering was verified via ESLint/React Compiler, TypeScript, and controller tests (`createPlanImportController`), not yet against a live Fastify + PostgreSQL instance or rendered RN tree (scheduled in `SCRUM-93.4`); legacy `plan-parser.ts`, `plan-storage.ts`, and unused local-report helpers in `import-report.ts` remain untouched for follow-up cleanup.

### 2026-12-08 · SCRUM-93.4
- Done: verified legacy preservation (`git diff main -- src/data/plan-parser.ts src/services/plan-storage.ts package.json` empty; `src/app/admin/import.tsx` has zero references to legacy parser/storage or hardcoded hex/rgba colors) and audited all `Colors.light` / `Colors.dark` token pairings in `src/app/admin/import.tsx`. Started local PostgreSQL 17 + Mailpit (`docker compose -f backend/docker-compose.yml up -d --wait`), ran `db:reset`, `db:seed`, and `db:seed-plan` (note: script name in `backend/package.json` is `db:seed-plan` with a hyphen), and executed an authenticated HTTP smoke test against real Fastify v5 + PostgreSQL 17 (`POST /auth/sign-in` as `admin.demo@pk.edu.pl` → `POST /imports/xlsx`): (1) `src/fixtures/plans/inf-zima-2026-2027.xlsx` → `201 COMPLETED`, `newCount: 66`, `planVersion: 1`, `errors: 0`, `warnings: 0`, `X-Plan-Version`/`X-Plan-Hash` headers present; (2a) partial-error `.xlsx` → `201 COMPLETED`, `newCount: 1`, `planVersion: 2`, `report.errors[0] = "w. 5 · Brak sali · Kolumna „Sala” jest pusta"`; (2b) all-invalid `.xlsx` → `201 ERROR`, `newCount: 0`, `planVersion: 2` preserved, `report.errors[0] = "w. 4 · Brak sali · Kolumna „Sala” jest pusta"`; (3) invalid magic bytes → `422 invalid-xlsx`, >10 MB payload → `413 file-too-large`; (4) missing token → `401 unauthorized`, unknown cohort → `404 not-found`, closed port → network error followed by successful `201 COMPLETED` (`v3`) retry. Updated `docs/sections/plan-import/architecture.md`, `AGENTS.md`, and `docs/sections/plan-import/plan-import_todo.md`.
- Next conversation needs to know: `SCRUM-93` is complete on `feat/SCRUM-93-admin-import-screen-backend`; review/commit `SCRUM-93.4` and open the PR to `main`. Remaining follow-up work sits in separate tickets: `GET /cohorts` selection (replacing `EXPO_PUBLIC_DEFAULT_COHORT_ID`), C6 real backend auth login (`auth-http.ts`), and removal of legacy `src/data/plan-parser.ts`, `src/services/plan-storage.ts`, unused local-report helpers in `src/data/import-report.ts`, and root `xlsx@^0.18.5` after C3 offline plan storage lands.
- Fragile / not covered: interactive UI walkthrough on a phone/browser in light and dark mode with live C6 login (`src/services/auth.ts` is still wired to `auth-mock.ts`) and React Native component-tree rendering tests for `src/app/admin/import.tsx` were not run automatically and should be checked visually in Expo before/during QA.
