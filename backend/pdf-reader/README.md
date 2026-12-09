# pdf-reader

The pdfplumber reader behind `POST /imports/pdf` (SCRUM-99). The Node backend spawns it; it reads PK timetable PDFs and prints one JSON document to stdout. The readers are copied from `spikes/SCRUM-40-ocr/extract_pdf_text.py` (grid) and `spikes/SCRUM-79-pdf-demo/read_cards.py` (cards).

## Setup and tests (Python 3.13)

```
py -3.13 -m venv backend/pdf-reader/.venv
backend/pdf-reader/.venv/Scripts/python -m pip install -r backend/pdf-reader/requirements.txt
backend/pdf-reader/.venv/Scripts/python -m unittest discover -s backend/pdf-reader/tests
```

On Linux and macOS the interpreter is `.venv/bin/python`.

## Usage

From the repository root:

```
backend/pdf-reader/.venv/Scripts/python backend/pdf-reader/read_pdf.py <file.pdf> [<file.pdf> ...] --layout grid|cards
```

On Linux and macOS: `backend/pdf-reader/.venv/bin/python backend/pdf-reader/read_pdf.py ...`.

- `grid`: the IMF weekly grid plan, exactly one file.
- `cards`: the FK Planer card print, one or more day files; classes are concatenated in argument order and each file takes its day from its own heading.

## Output

```json
{
  "layout": "cards",
  "error": null,
  "classes": [
    {
      "file": "pon.pdf", "page": 2, "day": "mon", "start": "17:00", "end": "18:30",
      "subject": "Technologie obiektowe", "kind": "lecture", "group": "wybór W5",
      "room": "ONLINE", "lecturer": "Szuster Piotr", "week": "A"
    }
  ],
  "warnings": [
    { "file": "pon.pdf", "page": 2, "problem": "unplaced-line", "text": "Zajęcia odwołane" }
  ]
}
```

- `day`: `mon` … `sun`. `start`, `end`: `HH:MM`.
- `kind`: `lecture`, `exercise`, `lab`, `project`, `language` or `other` (printed kind not recognized). In the grid, `K01`-style groups are `lab` and a subject starting with "Język" without a kind marker is `language`.
- `group`, `room`, `lecturer`: string or `null`. `room` is `ONLINE` for online classes.
- `week`: `A`, `B` or `null` (every week).
- `page`: 1-based page of the class (of its time line for cards).
- `warnings[].problem`: `unplaced-line` (a card line that is neither subject, group, room, lecturer nor week), `card-without-day` (a card before any day heading, dropped), `class-without-time` (a grid cell without hours, dropped), `unknown-week-marker` (a "Tydzień" line other than A or B, class kept as every week), `unread-page` (a grid page after the first that has text but no grid, skipped; `text` is its first line). The grid reads every page; page 1 must be a grid. `text` is the printed text. The backend formats them as `"<file> · s. <page> · <problem> · <text>"` with Polish problem labels.

On failure `classes` and `warnings` are empty and `error` is `{ "code", "file", "detail" }`; `detail` is English, for logs only.

| Exit | Meaning | `error.code` |
|---|---|---|
| 0 | read; zero classes is still 0 (the backend records a failed import) | `null` |
| 1 | a file cannot be read | `invalid-pdf` (cannot be opened as a PDF), `pdf-no-text-layer` (no characters on any page), `pdf-unknown-layout` (text does not match `--layout`) |
| 2 | wrong arguments (argparse); nothing on stdout | none |
| 3 | unexpected crash in the reader | `reader-internal-error` |

An error in any file fails the whole run.
