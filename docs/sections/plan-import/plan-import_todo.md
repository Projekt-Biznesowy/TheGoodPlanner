# plan-import todo

Epic: SCRUM-35 Plan import · Created 2026-11-24 by the bootstrap conversation.
Sources: SCRUM-35, SCRUM-39, SCRUM-40, SCRUM-33; Confluence "Plany zajęć na PK", "28.10".

## Current state
Ticket in progress: SCRUM-79 (SCRUM-80 and SCRUM-81 done) · Branch: feat/SCRUM-80-pdf-demo-script (worktree `../TheGoodPlanner-SCRUM-80`, created 2026-12-06 from origin/main) · Next step: none in SCRUM-79; review fixes done 2026-12-06; the user opens the PR and pastes `spikes/SCRUM-79-pdf-demo/findings.md` into SCRUM-81

~~Ticket in progress: SCRUM-40 · Branch: spike/SCRUM-40-ocr-spike (created 2026-11-24 from main) · Next step: SCRUM-40.10 (struck 2026-11-24, done 2026-11-24) none in SCRUM-40; next action is the user's: paste findings.md into Jira, open the PR, decide open questions; then SCRUM-39 bootstrap~~ (2026-12-06: superseded by SCRUM-79)

~~Ticket in progress: SCRUM-40 (40.1 to 40.8 done; 40.9 and 40.10 added 2026-11-24 on the user's request; the "Next step" below is SCRUM-39 bootstrap (struck 2026-11-24) now SCRUM-40.9) · Branch: spike/SCRUM-40-ocr-spike "not created yet" (struck 2026-11-24) (created 2026-11-24 from main) · Next step: SCRUM-39 bootstrap of steps. Next action is the user's: paste `spikes/SCRUM-40-ocr/findings.md` into Jira, open the PR, decide the open questions.~~ (2026-11-24: rewritten for clarity)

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

### SCRUM-79 PDF timetable reading demo
Epic SCRUM-79 (not MVP; the MVP stays XLSX-only). All files live in `spikes/SCRUM-79-pdf-demo/`, which reuses `spikes/SCRUM-40-ocr/` (reader, samples, references, `score.py`) without changing it. Branch: `feat/SCRUM-80-pdf-demo-script` (one branch and PR for the whole epic).

#### SCRUM-80 PDF demo script: CSV and JSON output with accuracy on the IMF plan
- [x] SCRUM-80.1 CSV rows to the XLSX parser JSON shape (`StructuredPlan` in `src/data/plan-parser.ts`)
  - Files: `spikes/SCRUM-79-pdf-demo/to_json.py`, `spikes/SCRUM-79-pdf-demo/test_to_json.py`
  - Done when: `python -m unittest` passes and checks field names and nesting against `StructuredPlan`.
  - Depends on: none
- [x] SCRUM-80.2 One-command demo: PDF to CSV and JSON plus per-field accuracy
  - Files: `spikes/SCRUM-79-pdf-demo/demo.py`, `spikes/SCRUM-79-pdf-demo/output/`
  - Done when: `demo.py ../SCRUM-40-ocr/samples/imf-ft-1.pdf` writes CSV and JSON and prints 15/15 classes.
  - Depends on: SCRUM-80.1
- [x] SCRUM-80.3 README and fresh-clone check
  - Files: `spikes/SCRUM-79-pdf-demo/README.md`, `spikes/SCRUM-79-pdf-demo/requirements.txt`
  - Done when: the README commands run from a fresh clone and reproduce the IMF result.
  - Depends on: SCRUM-80.2

#### SCRUM-81 Read the Informatyka plan exported from FK Planer
- [x] SCRUM-81.1 FK Planer PDF sample and classification
  - Files: `spikes/SCRUM-79-pdf-demo/samples/`, `spikes/SCRUM-79-pdf-demo/samples.md`
  - Done when: the PDF, its source and date are in `samples.md`, and `classify.py` reports text or scan.
  - Depends on: none
- [x] SCRUM-81.2 Hand-made reference for an agreed slice
  - Files: `spikes/SCRUM-79-pdf-demo/reference/`
  - Done when: the reference CSV in the shared schema exists and its slice and class count are in `samples.md`.
  - Depends on: SCRUM-81.1
- [x] SCRUM-81.3 Layout config and measured accuracy, or the recorded reason it cannot be read
  - Files: `spikes/SCRUM-79-pdf-demo/demo.py`, `spikes/SCRUM-79-pdf-demo/findings.md`
  - Done when: `demo.py` on the FK Planer PDF prints X/Y against the reference, or `findings.md` states why it cannot be read and that the demo falls back to IMF.
  - Depends on: SCRUM-80.2, SCRUM-81.2

### P1 XLSX parser
No Jira ticket yet.

### P2 Semester import
No Jira ticket yet.

### P3 Automatic group assignment
No Jira ticket yet.

## Open questions
- [ ] FK Planer publishes the whole Informatyka plan as public JSON (`https://ii.pk.edu.pl/~fkruzel/fk-planer-lti/public/plan-st/snapshot.php`); a structured source may beat both PDF and XLSX for that faculty. Proposed new ticket; check the payload for personal data first (team, epic SCRUM-35)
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

### 2026-12-06 · SCRUM-80.1 to SCRUM-80.3
- Done: `spikes/SCRUM-79-pdf-demo/` with `to_json.py` (CSV rows to the `StructuredPlan` shape), `demo.py` (one command: PDF to `output/<stem>.csv` and `.json`, accuracy via SCRUM-40 `score.py`), 21 unittest tests, README checked on a fresh copy. IMF: 15/15 classes, every field 15/15, 0 extra rows. SCRUM-40 files unchanged.
- Next conversation needs to know: layouts resolve from the local `CONFIG` in `demo.py` first, then `extract_pdf_text.CONFIG`; references from `--reference`, the SCRUM-40 folder, then the local `reference/`. FK Planer has no PDF export, only browser print (Ctrl+P, "Save as PDF").
- Fragile / not covered: JSON keeps the Polish field names of `StructuredPlan` on purpose (the ticket requires the same shape), which conflicts with the English-identifiers rule. ~~`rodzaj` uses the MAT-branch values (W, ćw, lab, proj); the XLSX parser itself uses two conventions.~~ (2026-12-06: outdated, values now follow `parseInfCell`: W/C/L/P/S, unknown `?`) `_meta.parsedAt` changes every run, so the committed sample JSON shows a diff after each demo.

### 2026-12-06 · SCRUM-81.1 to SCRUM-81.3
- Done: the user printed FK Planer from ~~Chrome~~ Opera (2026-12-06: corrected from the PDF metadata, Creator `OPR/140`) (no PDF export exists; one print shows one day): `samples/inf-st-fkplaner.pdf`, I stopień stac. sem. 5, Monday, text PDF. Hand-made reference of 8 classes with conventions in `samples.md`. FK Planer prints a list of cards, not a grid, so a new `read_cards.py` (all pages, private-use glyph mapping) is selected through `CONFIG` in `demo.py`. Result 8/8 on every field, IMF still 15/15, 31 tests pass. `findings.md` is the paste-ready Jira comment.
- Next conversation needs to know: the user's first export was the FK Planer XLSX ("Eksport Excel"), not used here because SCRUM-81 measures PDF reading.
- Fragile / not covered: the card reader was written and scored on the same single sample, so 8/8 is an upper bound. ~~The year line right after "PLAN ROCZNIKA / GRUPY" is required, or group lines fall into `lecturer`.~~ (2026-12-06: wrong, see below) Without the year line the group is still recognized: a line with "stopień" or "sem." or the line just before the room is the group (covered by a test). ~~The "Tydzień A" marker is lost (no week field in the CSV schema).~~ (2026-12-06: outdated, lost only in the CSV; the JSON keeps it in `tydzien`) ~~The "unreadable file -> fallback to IMF" branch has no code; it is a manual decision recorded in findings.~~ (2026-12-06: outdated, `demo.py` exits 2 with a reason and the IMF command)

### 2026-12-06 · review fixes
- Done: `demo.py` gained `--layout` (`cards` or any `CONFIG` key) and `--out`, exit codes 0/1/2 with the IMF hint on 2. JSON values mirror `parseInfCell` (`rodzaj` W/C/L/P/S or `?`, online: `sposob` `online` and `sala` null, `tydzien` = printed marker or `co tydz.`). `read_cards.py` joins wrapped subjects, drops browser chrome by margin band and patterns (en-US and Polish dates, URL n/m), accepts any private-use glyph as separator, recognizes the group without the year line, warns on stderr. README, `samples.md` and `findings.md` corrected (Opera print, not Chrome). IMF 15/15, FK Planer 8/8, all unittest tests pass.
- Next conversation needs to know: the card reader adds a `week` key that only the JSON uses; the CSV schema is unchanged. One FK Planer PDF per day: run each with `--layout cards`.
- Fragile / not covered: still a single FK Planer sample; robustness to other browsers, locales and font subsets is argued, not measured.
