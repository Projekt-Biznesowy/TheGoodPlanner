import csv
import re
import sys
import tempfile
import time
from html.parser import HTMLParser
from pathlib import Path

import pdfplumber
from paddleocr import TableRecognitionPipelineV2

from extract_pdf_text import FIELDS, day_id, hhmm, parse_cell

CLOCK = re.compile(r"\b\d{1,2}[:.]\d{2}\b")


class TableHtml(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows, self.cell = [], None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.rows.append([])
        elif tag in ("td", "th"):
            self.cell = []
            self.rows[-1].append(self.cell)

    def handle_endtag(self, tag):
        if tag in ("td", "th"):
            self.cell = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)


def table_rows(html):
    parser = TableHtml()
    parser.feed(html)
    grid = [[re.sub(r"\s+", " ", " ".join(c)).strip() for c in row] for row in parser.rows]
    heads = {r: {i: day_id(t) for i, t in enumerate(cells) if i > 0} for r, cells in enumerate(grid)}
    heads = {r: {i: d for i, d in h.items() if d} for r, h in heads.items()}
    heads = {r: h for r, h in heads.items() if len(h) >= 2}
    rows = []
    for r, cells in enumerate(grid):
        above = [h for h in heads if h < r]
        if r in heads or not above or not cells:
            continue
        days = heads[max(above)]
        stamps = [hhmm(t) for t in CLOCK.findall(cells[0])]
        for i, text in enumerate(cells):
            if i == 0 or i not in days or not text:
                continue
            row = {**parse_cell(text), "day": days[i]}
            if not row["start"] and stamps:
                row["start"], row["end"] = stamps[0], stamps[-1] if len(stamps) > 1 else ""
            if row["subject"]:
                rows.append(row)
    return rows


def page_image(path, tmp):
    if path.suffix != ".pdf":
        return str(path)
    out = Path(tmp) / f"{path.stem}.png"
    pdfplumber.open(path).pages[0].to_image(resolution=300).original.save(out)
    return str(out)


def main(folder, out):
    out.mkdir(parents=True, exist_ok=True)
    pipe = TableRecognitionPipelineV2(
        text_recognition_model_name="latin_PP-OCRv5_mobile_rec",
        use_doc_orientation_classify=False,
        use_doc_unwarping=False,
        use_layout_detection=False,
        enable_mkldnn=False,
    )
    with tempfile.TemporaryDirectory() as tmp:
        for path in sorted(p for p in Path(folder).iterdir() if p.suffix in (".pdf", ".png")):
            t = time.time()
            tables = [tb["pred_html"] for res in pipe.predict(page_image(path, tmp)) for tb in res["table_res_list"]]
            rows = [r for html in tables for r in table_rows(html)]
            with open(out / f"{path.stem}.csv", "w", newline="", encoding="utf-8") as f:
                writer = csv.DictWriter(f, FIELDS)
                writer.writeheader()
                writer.writerows(rows)
            print(f"{path.name}: {len(tables)} tables, {len(rows)} rows, {time.time() - t:.1f}s", flush=True)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "samples", Path("output/paddle"))
