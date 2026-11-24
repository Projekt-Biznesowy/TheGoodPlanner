# plan-import todo

Epic: SCRUM-35 Plan import · Created 2026-11-24 by the bootstrap conversation.
Sources: SCRUM-35, SCRUM-39, SCRUM-40, SCRUM-33; Confluence "Plany zajęć na PK", "28.10".

## Current state
Ticket in progress: SCRUM-40 · Branch: spike/SCRUM-40-ocr-spike ~~(not created yet)~~ (created 2026-11-24 from main) · Next step: SCRUM-40.5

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
- [ ] SCRUM-40.5 One cloud OCR on the same samples
  - Files: `spikes/SCRUM-40-ocr/ocr_cloud.py`, `spikes/SCRUM-40-ocr/output/cloud/`
  - Done when: `score.py` prints the same metrics for the chosen service, the key is read from an environment variable and never committed, and the README notes price, free tier and key setup; without a key the step records "not run" with those notes.
  - Depends on: SCRUM-40.3, open question on the cloud service
- [ ] SCRUM-40.6 Results table and table-rebuild answer (ticket questions 2 and 3)
  - Files: `spikes/SCRUM-40-ocr/results.md`
  - Done when: one command from the README reproduces the accuracy table per tool and sample from a clean checkout; `results.md` answers which tool reads the grid best (accuracy, cost, keys) and whether the table rebuilds or only raw text comes out, naming merged cells and multi-line entries where they failed.
  - Depends on: SCRUM-40.4, SCRUM-40.5
- [ ] SCRUM-40.7 Effort estimate and findings draft (ticket question 4 and recommendation)
  - Files: `spikes/SCRUM-40-ocr/findings.md`
  - Done when: `findings.md` holds the extra work against XLSX, whether the admin must correct results by hand, the go/no-go for the MVP with reasons, and the proposed follow-up tickets, drafted for the user to paste into Jira.
  - Depends on: SCRUM-40.6

### P1 XLSX parser
No Jira ticket yet.

### P2 Semester import
No Jira ticket yet.

### P3 Automatic group assignment
No Jira ticket yet.

## Open questions
- [x] The SCRUM-40 hard stop is 2026-11-24 and the spike has not started: move the hard stop, or record the ticket's default (XLSX only in the MVP, PDF/OCR after the MVP) and close the spike (team, Jira SCRUM-40)
  - Decided 2026-11-24: hard stop moved. The new date is not yet in Jira (due date still 2026-11-24); the user updates it.
- [x] Where the spike's sample plans live while the SCRUM-39 fixtures folder does not exist yet: wait for SCRUM-39, or let the spike create the fixtures folder (team, SCRUM-39)
  - Decided 2026-11-24: in `spikes/SCRUM-40-ocr/samples/`. SCRUM-39 creates its own fixtures folder later and may copy them.
- [x] Spike script language: Python (pdfplumber, pytesseract, no change to root lint and `tsconfig.json`) or Node (pdf.js, tesseract.js, needs the folder excluded from lint and typecheck) (user, SCRUM-40)
  - Decided 2026-11-24: Python. pdfplumber exposes word positions and ruling lines needed to rebuild the grid, and the spike code is not reused; only the findings and the CSV schema carry over to the backend.
- [ ] Which cloud OCR to test and whose key pays for it: Google Vision or Azure Document Intelligence (team, SCRUM-40)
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
