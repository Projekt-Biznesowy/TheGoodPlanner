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


def layout_for(stem):
    return CONFIG.get(stem) or extract_pdf_text.CONFIG.get(stem)


def known_layouts():
    return sorted(set(CONFIG) | set(extract_pdf_text.CONFIG))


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
        writer = csv.DictWriter(f, extract_pdf_text.FIELDS)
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


def main(argv=None, out_dir=OUTPUT_DIR):
    parser = argparse.ArgumentParser(description="Extract a PK timetable PDF to CSV and JSON.")
    parser.add_argument("pdf")
    parser.add_argument("--reference")
    args = parser.parse_args(argv)
    pdf = Path(args.pdf)
    cfg = layout_for(pdf.stem)
    if cfg is None:
        print(f"Unknown layout '{pdf.stem}'. Known layouts: {', '.join(known_layouts())}", file=sys.stderr)
        return 1
    reader = read_cards.read if cfg.get("reader") == "cards" else extract_pdf_text.extract
    rows = reader(pdf, cfg)
    csv_path, json_path = write_outputs(rows, pdf, Path(out_dir))
    print(f"{pdf.name}: {len(rows)} rows -> {csv_path}, {json_path}")
    ref_path = find_reference(pdf.stem, args.reference)
    if ref_path is None:
        print("No reference CSV found, accuracy skipped.")
        return 0
    report_accuracy(ref_path, csv_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
