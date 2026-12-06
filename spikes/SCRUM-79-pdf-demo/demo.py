import argparse
import csv
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SPIKE_40 = HERE.parent / "SCRUM-40-ocr"
sys.path.insert(0, str(SPIKE_40))
sys.path.insert(0, str(HERE))

import extract_pdf_text  # noqa: E402
import read_cards  # noqa: E402
import score as scoring  # noqa: E402
from to_json import rows_to_structured_plan  # noqa: E402

CONFIG = {"inf-st-fkplaner": {"reader": "cards"}}
OUTPUT_DIR = HERE / "output"
REFERENCE_DIRS = (SPIKE_40 / "reference", HERE / "reference")
IMF_HINT = "Try the IMF demo instead: .venv/Scripts/python demo.py ../SCRUM-40-ocr/samples/imf-ft-1.pdf"


def layout_for(name):
    if name == "cards":
        return {"reader": "cards"}
    return CONFIG.get(name) or extract_pdf_text.CONFIG.get(name)


def known_layouts():
    return sorted({"cards"} | set(CONFIG) | set(extract_pdf_text.CONFIG))


def find_reference(stem, explicit=None, dirs=None):
    if explicit:
        return Path(explicit)
    for folder in dirs or REFERENCE_DIRS:
        candidate = Path(folder) / f"{stem}.csv"
        if candidate.exists():
            return candidate
    return None


def write_outputs(rows, pdf, out_dir):
    out_dir.mkdir(parents=True, exist_ok=True)
    csv_path = out_dir / f"{pdf.stem}.csv"
    with open(csv_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, extract_pdf_text.FIELDS, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)
    json_path = out_dir / f"{pdf.stem}.json"
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(rows_to_structured_plan(rows, pdf.name), f, ensure_ascii=False, indent=2)
        f.write("\n")
    return csv_path, json_path


def report_accuracy(ref_path, csv_path):
    ref = scoring.load(ref_path)
    correct, hits, extra = scoring.score(ref, scoring.load(csv_path))
    n = len(ref)
    print(f"Reference: {ref_path}")
    print(f"Classes correct: {correct}/{n}")
    print("Per field: " + ", ".join(f"{k} {hits[k]}/{n}" for k in scoring.FIELDS))
    print(f"Extra rows: {extra}")


def read_rows(pdf, cfg):
    reader = read_cards.read if cfg.get("reader") == "cards" else extract_pdf_text.extract
    try:
        rows = reader(pdf, cfg)
    except Exception as e:
        return None, f"{type(e).__name__}: {str(e).splitlines()[0] if str(e) else 'no details'}"
    if not rows:
        return None, "no classes found (no text layer or a different layout)"
    return rows, ""


def main(argv=None, out_dir=OUTPUT_DIR):
    parser = argparse.ArgumentParser(description="Extract a PK timetable PDF to CSV and JSON.")
    parser.add_argument("pdf")
    parser.add_argument("--reference")
    parser.add_argument("--layout", help="layout name; default is the PDF file name stem")
    parser.add_argument("--out", help="output folder; default is output/")
    args = parser.parse_args(argv)
    pdf = Path(args.pdf)
    name = args.layout or pdf.stem
    cfg = layout_for(name)
    if cfg is None:
        print(f"Unknown layout '{name}'. Known layouts: {', '.join(known_layouts())}", file=sys.stderr)
        return 1
    rows, reason = read_rows(pdf, cfg)
    if rows is None:
        print(f"Cannot read {pdf.name}: {reason}", file=sys.stderr)
        print(IMF_HINT, file=sys.stderr)
        return 2
    csv_path, json_path = write_outputs(rows, pdf, Path(args.out or out_dir))
    print(f"{pdf.name}: {len(rows)} rows -> {csv_path}, {json_path}")
    ref_path = find_reference(pdf.stem, args.reference)
    if ref_path is None:
        print("No reference CSV found, accuracy skipped.")
        return 0
    report_accuracy(ref_path, csv_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
