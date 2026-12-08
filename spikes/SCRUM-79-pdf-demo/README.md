# SCRUM-79 PDF timetable demo

Reads a PK timetable PDF and writes it as CSV and as app-shaped JSON. A demo for the course, not part of the MVP (the MVP imports PK XLSX only). Jira: https://projektbiznesowy.atlassian.net/browse/SCRUM-79

It reuses `spikes/SCRUM-40-ocr` read-only: the grid extraction (`extract_pdf_text.py`), the scoring (`score.py`), the sample PDFs and the reference CSVs. Nothing there is changed.

## Setup (Windows, Git Bash)

Python 3.13 (`py -0p` lists installed versions).

```
cd spikes/SCRUM-79-pdf-demo
py -3.13 -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
```

PowerShell: `.venv\Scripts\python` instead of `.venv/Scripts/python`.

## Run

```
.venv/Scripts/python demo.py <plan.pdf> [--reference <csv>] [--layout <name>] [--out <dir>]
```

- `--layout` picks the layout regardless of the file name: `cards` (the FK Planer card reader) or any key of `CONFIG` in `demo.py` or in SCRUM-40 `extract_pdf_text.py`. Default: lookup by the file name stem.
- `--out` sets the output folder. Default: `output/`.
- `--reference` overrides the reference lookup (see below).

IMF plan:

```
.venv/Scripts/python demo.py ../SCRUM-40-ocr/samples/imf-ft-1.pdf
```

FK Planer browser print (Wydział Informatyki i Telekomunikacji):

```
.venv/Scripts/python demo.py samples/inf-st-fkplaner.pdf
```

This layout is a list of cards, not a grid, so `CONFIG` in `demo.py` maps it to `{"reader": "cards"}` and `read_cards.py` reads it instead of the SCRUM-40 grid extractor. Sample notes are in `samples.md`.

FK Planer prints one day per PDF. For a full week, print each day to its own PDF and pass `--layout cards`, so any file name works; outputs are named after the file stem:

```
.venv/Scripts/python demo.py my-plan-tue.pdf --layout cards
```

Expected output for the IMF plan:

```
imf-ft-1.pdf: 15 rows -> ...\output\imf-ft-1.csv, ...\output\imf-ft-1.json
Reference: ...\SCRUM-40-ocr\reference\imf-ft-1.csv
Classes correct: 15/15
Per field: day 15/15, start 15/15, end 15/15, subject 15/15, kind 15/15, group 15/15, room 15/15, lecturer 15/15
Extra rows: 0
```

## Exit codes and fallback

| Code | Meaning |
|---|---|
| 0 | outputs written; accuracy printed, or skipped when no reference exists |
| 1 | unknown layout; the known layouts are listed |
| 2 | file cannot be read or 0 classes found; a one-line reason and a hint to run the IMF demo |

Before running a new PDF, check that it has a text layer (scans are not supported). `classify.py` takes a folder, not a file:

```
.venv/Scripts/python ../SCRUM-40-ocr/classify.py samples
```

## Output

- `output/<stem>.csv`: one row per class in the SCRUM-40 schema `day,start,end,subject,kind,group,room,lecturer`. The week marker is not in the CSV.
- `output/<stem>.json`: the same classes in the shape of `StructuredPlan` from `src/data/plan-parser.ts`. Only the JSON keys are Polish (`wydzial`, `oferty`, `dzien`, `zajecia`, `przedmiot`, ...) so the file matches that type; Python identifiers are English. Values follow `parseInfCell` in the same file: `rodzaj` is an INF letter (W, C, L, P, S; unknown `?`), an online class has `sposob` `online` and `sala` null, `tydzien` is the printed week marker ("Tydzień A") or `co tydz.`, `grupa` is copied as is. `_meta.parsedAt` is the run time, so the JSON changes on every run even when the plan does not.

## Accuracy reference

The script looks for `<stem>.csv` in `../SCRUM-40-ocr/reference/`, then in `reference/` in this folder, and takes the first one found. `--reference <path>` overrides the lookup. Without a reference it prints `No reference CSV found, accuracy skipped.` and still writes the outputs.

## Add a layout

By default the layout is picked by the PDF file name stem; `--layout <name>` overrides it. Known names are `cards` and the keys of `CONFIG` in `demo.py` and in `extract_pdf_text.py` (SCRUM-40); `demo.py` wins. To add a plan, add a key to the existing `CONFIG` in `demo.py`, keeping the entries already there:

```
CONFIG = {
    "inf-st-fkplaner": {"reader": "cards"},
    "my-plan": {"times": "text", "boxes": "rules", "x_tol": 3},
}
```

A card layout like FK Planer needs only `{"reader": "cards"}`. For a grid, `times` is `text`, `span` or `grid` and `boxes` is `rules` or `fill`, as in the SCRUM-40 entries. An unknown name exits with code 1 and lists the known layouts.

## Tests

```
.venv/Scripts/python -m unittest
```

## See what pdfplumber sees

How both readers work, in short: `pdfplumber.md`.

```
.venv/Scripts/python visualize.py ../SCRUM-40-ocr/samples/imf-ft-1.pdf
.venv/Scripts/python visualize.py samples/inf-st-fkplaner.pdf
```

Per page it prints the counts (chars grouped into words, rects, lines) and writes two images to `output/visual/` (gitignored): `<stem>-p<n>-words.png` with a blue box around every word from `extract_words`, and `<stem>-p<n>-shapes.png` with drawn rectangles in orange and lines in red. These boxes and shapes are all the readers work with: the PDF holds glyphs at coordinates, not a table.
