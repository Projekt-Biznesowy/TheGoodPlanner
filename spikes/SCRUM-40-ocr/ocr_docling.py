import csv
import re
import sys
import time
from collections import Counter
from pathlib import Path

from docling.datamodel.base_models import InputFormat
from docling.datamodel.pipeline_options import OcrAutoOptions, PdfPipelineOptions, TableFormerMode
from docling.document_converter import DocumentConverter, ImageFormatOption, PdfFormatOption

from extract_pdf_text import FIELDS, day_id, hhmm, parse_cell

CLOCK = re.compile(r"\b\d{1,2}[:.]\d{2}\b")


def converter():
    opts = PdfPipelineOptions(do_table_structure=True, do_ocr=True, ocr_options=OcrAutoOptions(lang=["pl"]))
    opts.table_structure_options.mode = TableFormerMode.ACCURATE
    return DocumentConverter(format_options={
        InputFormat.PDF: PdfFormatOption(pipeline_options=opts),
        InputFormat.IMAGE: ImageFormatOption(pipeline_options=opts),
    })


def table_rows(table):
    grid = {}
    for c in table.data.table_cells:
        grid.setdefault(c.start_row_offset_idx, []).append(c)
    heads = {r: {c.start_col_offset_idx: day_id(c.text.strip()) for c in cs if c.start_col_offset_idx > 0} for r, cs in grid.items()}
    heads = {r: {col: d for col, d in h.items() if d} for r, h in heads.items()}
    heads = {r: h for r, h in heads.items() if len(h) >= 2}
    rows = []
    for r, cs in sorted(grid.items()):
        above = [h for h in heads if h < r]
        if r in heads or not above:
            continue
        days = heads[max(above)]
        stamps = [hhmm(t) for c in cs if c.start_col_offset_idx == 0 for t in CLOCK.findall(c.text)]
        for c in cs:
            day = days.get(c.start_col_offset_idx)
            text = re.sub(r"\s+", " ", c.text).strip()
            if c.start_col_offset_idx == 0 or not day or not text:
                continue
            row = {**parse_cell(text), "day": day}
            if not row["start"] and stamps:
                row["start"], row["end"] = stamps[0], stamps[-1] if len(stamps) > 1 else ""
            if row["subject"]:
                rows.append(row)
    return rows


def main(folder, out):
    out.mkdir(parents=True, exist_ok=True)
    conv = converter()
    for path in sorted(p for p in Path(folder).iterdir() if p.suffix in (".pdf", ".png")):
        t = time.time()
        doc = conv.convert(path).document
        rows = [r for tb in doc.tables for r in table_rows(tb)]
        with open(out / f"{path.stem}.csv", "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, FIELDS)
            writer.writeheader()
            writer.writerows(rows)
        labels = dict(Counter(str(i.label.value) for i, _ in doc.iterate_items()))
        print(f"{path.name}: {len(doc.tables)} tables, {len(rows)} rows, {time.time() - t:.1f}s, items {labels}", flush=True)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "samples", Path("output/docling"))
