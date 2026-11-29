# SCRUM-40 results

Measured 2026-11-24 on 4 public PK plans (`samples.md`), winter 2026/27. Reproduce with the command in `README.md` ("Reproduce the results table"). Each cell is classes read correctly out of the reference total, then per-field hits and extra rows (rows with no reference match).

## Accuracy

Classes correct (per-field hits in the second table):

| Sample | pdfplumber (text layer) | Tesseract 5.4 (pixels) | Docling 2.152 (TableFormer) | PaddleOCR 3.7 (table pipeline) |
|---|---|---|---|---|
| imf-ft-1 (PDF, ruled grid) | 15/15 | 12/15 | 0/15 (no table found) | 1/15 |
| wilit-1gc01 (PDF, date columns) | 5/8 | 1/8 | 2/8 | 2/8 |
| arch-st1-sem1 (PDF, colored blocks) | 7/12 | 0/12 | 0/12 (no table found) | 0/12 (no day header) |
| arch-ak-sem5 (PNG, 603x2560) | n/a (no text layer) | 0/13 | 0/13 (no table found) | 0/13 (no day header) |

Per-field output of `score.py --markdown` (`sample | classes | fields | extra rows`):

```
## pdf-text
| arch-ak-sem5 | n/a (image) |  |  |
| arch-st1-sem1 | 7/12 | day 12/12, start 12/12, end 12/12, subject 7/12, kind 12/12, group 12/12, room 12/12, lecturer 12/12 | 0 |
| imf-ft-1 | 15/15 | day 15/15, start 15/15, end 15/15, subject 15/15, kind 15/15, group 15/15, room 15/15, lecturer 15/15 | 0 |
| wilit-1gc01 | 5/8 | day 8/8, start 8/8, end 8/8, subject 8/8, kind 8/8, group 8/8, room 8/8, lecturer 5/8 | 0 |
## tesseract
| arch-ak-sem5 | 0/13 | day 0/13, start 0/13, end 0/13, subject 0/13, kind 0/13, group 0/13, room 0/13, lecturer 0/13 | 0 |
| arch-st1-sem1 | 0/12 | day 12/12, start 4/12, end 5/12, subject 0/12, kind 1/12, group 4/12, room 8/12, lecturer 0/12 | 0 |
| imf-ft-1 | 12/15 | day 15/15, start 15/15, end 15/15, subject 12/15, kind 14/15, group 15/15, room 15/15, lecturer 13/15 | 1 |
| wilit-1gc01 | 1/8 | day 4/8, start 1/8, end 1/8, subject 3/8, kind 3/8, group 2/8, room 2/8, lecturer 3/8 | 0 |
## docling
| arch-ak-sem5 | 0/13 | day 0/13, start 0/13, end 0/13, subject 0/13, kind 0/13, group 0/13, room 0/13, lecturer 0/13 | 0 |
| arch-st1-sem1 | 0/12 | day 0/12, start 0/12, end 0/12, subject 0/12, kind 0/12, group 0/12, room 0/12, lecturer 0/12 | 0 |
| imf-ft-1 | 0/15 | day 0/15, start 0/15, end 0/15, subject 0/15, kind 0/15, group 0/15, room 0/15, lecturer 0/15 | 0 |
| wilit-1gc01 | 2/8 | day 8/8, start 5/8, end 5/8, subject 7/8, kind 8/8, group 8/8, room 8/8, lecturer 5/8 | 4 |
## paddle
| arch-ak-sem5 | 0/13 | day 0/13, start 0/13, end 0/13, subject 0/13, kind 0/13, group 0/13, room 0/13, lecturer 0/13 | 0 |
| arch-st1-sem1 | 0/12 | day 0/12, start 0/12, end 0/12, subject 0/12, kind 0/12, group 0/12, room 0/12, lecturer 0/12 | 0 |
| imf-ft-1 | 1/15 | day 6/15, start 10/15, end 10/15, subject 9/15, kind 9/15, group 13/15, room 2/15, lecturer 3/15 | 6 |
| wilit-1gc01 | 2/8 | day 6/8, start 5/8, end 5/8, subject 6/8, kind 6/8, group 5/8, room 6/8, lecturer 3/8 | 0 |
```

## Cost and keys

| Tool | Cost | Keys / setup | Run time (page 1) |
|---|---|---|---|
| pdfplumber | free | none; `pip install pdfplumber`, local | not timed |
| Tesseract | free | local install (winget) plus `pol.traineddata` | 2.0-9.7 s per sample |
| Docling (layout model + TableFormer, RapidOCR) | free, open source, local | none; separate venv (1.3 GB, CPU torch) and a 506 MB model download from Hugging Face on first run | 8.3-26.4 s per sample (CPU, models already cached) |
| PaddleOCR 3.7 (`TableRecognitionPipelineV2`: cell detection, SLANeXt, Latin PP-OCRv5) | free, open source, local | none; separate venv (about 1 GB, CPU paddlepaddle) and about 970 MB of models downloaded on first run | 15.7-86.5 s per sample (CPU, models cached, oneDNN off) |

Docling (SCRUM-40.8): the layout model found a table only on WILiT. The IMF and Architecture PDFs (grids drawn as vector rules and colored rectangles) and the Architecture PNG were each read as one `picture`, so no table stage ran and the CSVs hold only the header; the PNG also gave one text line, the time `16:45`. On WILiT TableFormer rebuilt the main table (14x13, with the date header rows, the P and S band rows and the time column) and the legend as a second table (22x2, no day header, so it yields no rows). The score is 2/8: day, kind, group and room 8/8, subject 7/8, start and end 5/8, lecturer 5/8, 4 extra rows. Failures seen in the output: in cells that hold several lines (the WDS-SPO and WDS-BHP entries) the clock times printed inside the cell end up in the subject; some cells come out split in two rows or with no time at all; a cell spanning several rows takes the whole range (09:15 to 14:15). Letter-spaced text, colored fills and the PNG never reached the table stage, so merged-cell handling there is unmeasured. The conversion to the CSV schema was not tuned further.

PaddleOCR (SCRUM-40.9): the pipeline always returned one table per page (layout detection was off, so the whole page is the table) and rebuilt a structure on every sample, but only WILiT and IMF produced usable rows. WILiT 2/8: date headers, time column and cell text were mostly read (day 6/8, subject 6/8, start and end 5/8), lecturer only 3/8 as in the other tools (the legend is not part of the cell), no extra rows. IMF 1/15: the ruled grid was found but the weekday header row was only partly mapped (day 6/15), several text cells were attached to the wrong column and the clock labels of the time column ended up as rows (6 extra rows such as `8.30 9.00 9.30`, with `other` kind); room 2/15. The two Architecture samples gave 0 rows: the colored fills carry no rules, the table came out as a mostly empty cell grid with no weekday header read, so nothing could be assigned to a day. The PNG, taken as is without upscaling, gave a 38-row empty-looking table. Merged cells were produced by the structure model (`rowspan`, `colspan`) but were not what limited the score; the limits were missed header text and cells assigned to the wrong column. Letter-spaced text was not reached on the Architecture samples. Latin diacritics were read acceptably where text was read at all. The table-to-CSV conversion was not tuned further. It is the slowest tool (up to 86 s per page on CPU).

## Q2: which tool reads the grid best?

On text PDFs, pdfplumber. The PDF has a text layer and vector rules, so words, their positions and the cell borders are exact; there is no recognition error to lose. It beats Tesseract on every PDF (15/15 vs 12/15, 5/8 vs 1/8, 7/12 vs 0/12). Caveats:

- The field regexes (room, lecturer, group) and the per-sample config (time source, cell-box source, tolerance) were tuned to these three layouts. IMF 15/15 overstates how well it generalizes to other faculties.
- Tesseract reuses the same field parsing, and carries a hand-added `KO1` to `K01` correction for an OCR confusion.
- Only Tesseract can read the PNG at all, and it read nothing (0 rows).

Question 1 already showed that all 78 timetable PDFs on the three faculty pages are text PDFs, so OCR is needed only for the PNG-only plans.

## Q3: does the table rebuild, or only raw text?

pdfplumber rebuilds the table where cells have borders, and only partly elsewhere:

- IMF (black rules): full rebuild, every field correct.
- WILiT (date columns): day, time, subject, kind, group and room are right for all 8 classes. Lecturer is 5/8: cells print only a subject code, and the lecturer for MAT exists only in the legend, which is not read (3 misses).
- Architecture PDF (colored fills, no rules): the grid is rebuilt (day, time, kind, group, room, lecturer all 12/12), but subject is 7/12. Small cells print letter-spaced text ("W P R O W A D Z E N I E"), which comes out as separate characters. Group needs a side-label lookup because the studio labels are rotated.
- Fill rectangles on IMF run across neighbouring day columns, so black rules had to be used there; merged and colored cells are the weak spot.

Tesseract: OCR text is mostly correct on clean PDFs, the loss is in the rebuild. A first version grouping OCR lines by proximity merged neighbouring cells (IMF 4/15). Detecting ruling lines from pixels lifted IMF to 12/15 and WILiT from 0/8 to 1/8, with Architecture PDF still 0/12.

- IMF remaining misses: a letter-spaced junk row ("EEN DEN", the one extra row) and K01/K02 group letters landing in subject text.
- WILiT: some date headers are not read (16.10.2026), so the Saturday column gets the wrong date (day 4/8); group code read as "glo1" splits GLG/RTC cells into two rows.
- Architecture PDF: colored fills have no ruling lines, so boxes span the whole day column and merge several classes (day 12/12, room 8/12, subject 0/12).
- Architecture PNG: low resolution, no weekday header recognized, so no boxes and 0 rows. Multi-line and merged cells were never reached. Fill-edge detection was not tried.

Where tools failed, by cause: merged and colored-fill cells (Architecture, both tools); letter-spaced small text (Architecture subject, IMF junk row); multi-line entries (cells stacked in one box, merged by Tesseract's rebuild); lecturers in a legend only (WILiT MAT); rotated side labels (Architecture group); OCR misreads of dates and group codes (WILiT, IMF K01).

Answer: for text PDFs with ruled cells the table rebuilds fully; for colored-fill layouts only partly (position fields right, subject text wrong); from pixels, the table rebuilds only on a clean ruled PDF and not on the low-resolution PNG.

## Limits of this measurement

- 4 samples, 3 PDF layouts and 1 PNG; one PNG decides everything said about images.
- Small slices (8 to 15 classes each), made in one pass by one reader; ambiguous cells are decided in `samples.md`.
- Thresholds, regexes and per-sample config were tuned on the same files that are scored, so there is no held-out set.
- Only page 1 of each PDF was read and scored.
- No cloud OCR service was measured.
