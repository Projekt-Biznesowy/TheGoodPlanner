# SCRUM-40 findings (draft for the Jira comment)

Measured 2026-11-24 on 4 public PK plans, winter 2026/27. Numbers and per-field output: `spikes/SCRUM-40-ocr/results.md`. Every number comes from 4 samples (3 PDF layouts, 1 PNG), page 1 only, with the reader code tuned on the same files. Treat them as indications, not as a benchmark. The Docling and PaddleOCR results (SCRUM-40.8, 40.9) were added on the user's request after the first draft.

## Answers to the ticket questions
1. **Text PDF or scan?** All 78 timetable PDFs on the IMF, WILiT and Architecture pages are text PDFs; text can be extracted without OCR. OCR is needed only for plans published as images (here: one PNG on the Architecture page).
2. **Best tool.** On text PDFs, pdfplumber (text layer plus ruling lines): classes read correctly 15/15 (IMF), 5/8 (WILiT), 7/12 (Architecture). Tesseract 5.4 (free, local, 2-10 s per page): 12/15, 1/8, 0/12 on the same PDFs and 0/13 on the PNG. Two free local structure-aware tools were added later: Docling 2.152 with TableFormer scored 0/15, 2/8, 0/12 and 0/13 (its layout model labelled 3 of 4 pages as a single picture, so no table reached TableFormer); the PaddleOCR 3.7 table pipeline scored 1/15, 2/8, 0/12 and 0/13 (it found a grid on the ruled pages, but day headers were mis-mapped and the colored-fill pages came out empty; about 45-90 s per page on CPU, about 1 GB of models). pdfplumber stays best on text PDFs. Both were run with default-ish settings and their CSV conversion was not tuned after the first run, so they may be improvable.
3. **Can the table be rebuilt?** From text PDFs with ruled cells, fully (IMF). From colored-fill layouts only partly: day, time, kind, group, room and lecturer were right, but subject was 7/12 because small cells print letter-spaced text. WILiT misses 3 lecturers that exist only in the legend. From pixels, the table rebuilt only on the clean ruled PDF; the low-resolution PNG gave 0 rows. The structure-aware models did not fix these failure modes (colored fills, the PNG, legend-only lecturers); rowspan and colspan output was not what limited the score.
4. **Extra work and admin correction.** See below.

## Q4: extra work against XLSX
Estimate (rough, from 4 samples; the docs contain no XLSX-parser effort number, so the comparison is qualitative): a text-PDF reader for the three layouts seen would add on the order of 8-15 person-days over what an XLSX reader needs, plus 3-5 person-days for the admin review screen. OCR for PNG-only plans is not estimated as a firm number: the best measured pixel result on the PNG was 0 rows, so any figure would be a guess (at least several more days, with no evidence it reaches usable accuracy).

What drives the effort:
- XLSX has cells with addressable coordinates; a PDF must be turned back into a grid first (rules or colored fills, merged cells, multi-line cells).
- Per-faculty layouts: weekday columns (IMF) vs date columns (WILiT) vs stacked bands with 15-minute rows (Architecture); ruled cells vs colored fills; 15 vs 30 minute rows. Each new layout needed its own config of time source and cell-box source.
- Field rules (room, lecturer, group) were tuned to these layouts and will need more work for other faculties.
- Legend lookup for lecturers (WILiT MAT) and a side-label lookup for rotated studio labels (Architecture).
- Letter-spaced text in small cells ("W P R O W A D Z E N I E").
- A review and correction screen, because errors are not detectable by the reader alone.
- OCR only for the few PNG-only plans; this is the least reliable part.

## Does the admin have to correct the result by hand?
Yes. Even the best tool missed fields on 2 of 3 PDFs (WILiT 5/8, Architecture 7/12), and Tesseract was far worse (1/8 and 0/12 on the same files). Only the ruled IMF layout was read fully. Without a review step, wrong subjects and missing lecturers would reach users' plans.

## Recommendation: no-go for the MVP
Keep XLSX only in the MVP, as the ticket default states. Reasons:
- Accuracy on non-ruled layouts is below what an import without correction needs, and the measured generalization is unknown (tuned on the scored files, no held-out set).
- Each faculty layout adds its own work, and a correction screen is required on top.
- OCR gave no usable result on the only image sample.
- The two free local structure-aware tools (Docling, PaddleOCR) did not improve on pdfplumber and cost much more CPU and disk.
- The MVP flow depends on one clean XLSX import per semester (ROADMAP P1-P3); a PDF path does not unblock it.

Text-PDF import is a post-MVP candidate, because text extraction needs no OCR and works on ruled grids. OCR for images is not worth planning until a real need exists.

## Proposed follow-up tickets (to create in Jira)
1. **Text-PDF plan import for the PK faculties (post-MVP)**: read text PDFs through a layout config per faculty, output the same rows as the XLSX parser. Acceptance: at least 3 faculty layouts read, results shown to the admin before saving.
2. **Admin review and correction screen for imported plans (post-MVP)**: list parsed classes with the fields the reader was unsure about and let the admin edit them before the plan is applied. Acceptance: a wrong subject or missing lecturer can be fixed in the screen and saved.
3. **Reuse spike samples as SCRUM-39 fixtures**: copy `samples/` and `reference/` into the SCRUM-39 fixtures folder. Acceptance: fixtures committed with source URL and date, reference CSVs kept next to them.

## Open items
- Whether the Architecture PNG counts as the image sample; Confluence "Plany zajęć na PK" describes those plans as PDFs with screenshots, while the PDFs are text PDFs and the PNGs are separate files.
- The Jira due date of SCRUM-40 is still 2026-11-24; the hard stop was moved by the team but the date is not updated.
