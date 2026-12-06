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
.venv/Scripts/python demo.py ../SCRUM-40-ocr/samples/imf-ft-1.pdf
```

FK Planer browser print (Wydział Informatyki i Telekomunikacji):

```
.venv/Scripts/python demo.py samples/inf-st-fkplaner.pdf
```

This layout is a list of cards, not a grid, so `CONFIG` in `demo.py` maps it to `{"reader": "cards"}` and `read_cards.py` reads it instead of the SCRUM-40 grid extractor. Sample notes are in `samples.md`.

Expected output for the IMF plan:

```
imf-ft-1.pdf: 15 rows -> ...\output\imf-ft-1.csv, ...\output\imf-ft-1.json
Reference: ...\SCRUM-40-ocr\reference\imf-ft-1.csv
Classes correct: 15/15
Per field: day 15/15, start 15/15, end 15/15, subject 15/15, kind 15/15, group 15/15, room 15/15, lecturer 15/15
Extra rows: 0
```

## Output

- `output/<stem>.csv`: one row per class in the SCRUM-40 schema `day,start,end,subject,kind,group,room,lecturer`.
- `output/<stem>.json`: the same classes in the shape of `StructuredPlan` from `src/data/plan-parser.ts`. The Polish field names (`wydzial`, `oferty`, `dzien`, `zajecia`, `przedmiot`, ...) are kept on purpose so the file matches that type. `_meta.parsedAt` is the run time, so the JSON changes on every run even when the plan does not.

## Accuracy reference

The script looks for `<stem>.csv` in `../SCRUM-40-ocr/reference/`, then in `reference/` in this folder, and takes the first one found. `--reference <path>` overrides the lookup. Without a reference it prints `No reference CSV found, accuracy skipped.` and still writes the outputs.

## Add a layout

The layout is picked by the PDF file name stem. Known stems come from `CONFIG` in `extract_pdf_text.py` (SCRUM-40) and from `CONFIG` in `demo.py`; `demo.py` wins. To add a plan, add an entry to `CONFIG` in `demo.py`, for example:

```
CONFIG = {"my-plan": {"times": "text", "boxes": "rules", "x_tol": 3}}
```

`times` is `text`, `span` or `grid` and `boxes` is `rules` or `fill`, as in the SCRUM-40 entries. An unknown stem exits with code 1 and lists the known layouts.

## Tests

```
.venv/Scripts/python -m unittest
```
