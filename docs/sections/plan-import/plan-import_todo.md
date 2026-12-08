# plan-import todo

Epic: SCRUM-35 Plan import · Created 2026-11-24 by the bootstrap conversation.
Sources: SCRUM-35, SCRUM-39, SCRUM-40, SCRUM-33; Confluence "Plany zajęć na PK", "28.10".

## Current state
Ticket in progress: SCRUM-40 · Branch: spike/SCRUM-40-ocr-spike (created 2026-11-24 from main) · Next step: ~~SCRUM-40.10~~ (done 2026-11-24) none in SCRUM-40; next action is the user's: paste findings.md into Jira, open the PR, decide open questions; then SCRUM-39 bootstrap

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
