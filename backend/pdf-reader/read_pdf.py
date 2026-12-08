import argparse
import json
import sys
from pathlib import Path

import pdfplumber

import card_reader
import grid_reader
from reader_error import INTERNAL, INVALID_PDF, NO_TEXT_LAYER, ReaderError

EXIT_OK = 0
EXIT_READER_ERROR = 1
EXIT_INTERNAL_ERROR = 3
WEEKS = {"Tydzień A": "A", "Tydzień B": "B"}


def check_text_layer(path, file_name):
    try:
        with pdfplumber.open(path) as pdf:
            has_text = any(page.chars for page in pdf.pages)
    except Exception as e:
        raise ReaderError(INVALID_PDF, file_name, f"{type(e).__name__}: {e}") from e
    if not has_text:
        raise ReaderError(NO_TEXT_LAYER, file_name, "no characters on any page")


def week_of(row, warnings, file_name):
    text = (row.get("week") or "").strip()
    if not text:
        return None
    if text in WEEKS:
        return WEEKS[text]
    warnings.append({"file": file_name, "page": row["page"], "problem": "unknown-week-marker", "text": text})
    return None


def to_class(row, file_name, week):
    return {
        "file": file_name,
        "page": row["page"],
        "day": row["day"],
        "start": row["start"],
        "end": row["end"],
        "subject": row["subject"],
        "kind": row["kind"],
        "group": row["group"] or None,
        "room": row["room"] or None,
        "lecturer": row["lecturer"] or None,
        "week": week,
    }


def read_file(path, layout):
    file_name = Path(path).name
    check_text_layer(path, file_name)
    if layout == "grid":
        rows, warnings = grid_reader.read(path, file_name), []
    else:
        rows, warnings = card_reader.read(path, file_name)
    warnings = [{"file": file_name, **w} for w in warnings]
    classes = []
    for row in rows:
        if not row["start"] or not row["end"]:
            warnings.append({"file": file_name, "page": row["page"], "problem": "class-without-time", "text": row.get("text") or row["subject"]})
            continue
        classes.append(to_class(row, file_name, week_of(row, warnings, file_name)))
    return classes, warnings


def run(paths, layout):
    classes, warnings = [], []
    for path in paths:
        file_classes, file_warnings = read_file(path, layout)
        classes += file_classes
        warnings += file_warnings
    return {"layout": layout, "error": None, "classes": classes, "warnings": warnings}


def failure(layout, code, file_name, detail):
    return {"layout": layout, "error": {"code": code, "file": file_name, "detail": detail}, "classes": [], "warnings": []}


def main(argv=None, out=None):
    out = out or sys.stdout
    parser = argparse.ArgumentParser(description="Read PK timetable PDFs and print one JSON document.")
    parser.add_argument("pdf", nargs="+")
    parser.add_argument("--layout", required=True, choices=["grid", "cards"])
    args = parser.parse_args(argv)
    if args.layout == "grid" and len(args.pdf) != 1:
        parser.error("layout grid takes exactly one PDF")
    try:
        doc, code = run(args.pdf, args.layout), EXIT_OK
    except ReaderError as e:
        doc, code = failure(args.layout, e.code, e.file, e.detail), EXIT_READER_ERROR
    except Exception as e:
        doc, code = failure(args.layout, INTERNAL, None, f"{type(e).__name__}: {e}"), EXIT_INTERNAL_ERROR
    json.dump(doc, out, ensure_ascii=False)
    out.write("\n")
    return code


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
