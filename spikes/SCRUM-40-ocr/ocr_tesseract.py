import csv
import os
import sys
import time
import re
from pathlib import Path
from types import SimpleNamespace

import pdfplumber
import pytesseract
from PIL import Image

from extract_pdf_text import CONFIG, FIELDS, RANGE, TIME, cell_times, day_id, hhmm, parse_cell, rule_box

pytesseract.pytesseract.tesseract_cmd = os.environ.get("TESSERACT_CMD", r"C:\Program Files\Tesseract-OCR\tesseract.exe")
TESSDATA = Path(__file__).parent / "tessdata"
OPTIONS = f"--tessdata-dir {TESSDATA.as_posix()} --psm 11"


def load(path):
    if path.suffix == ".pdf":
        return pdfplumber.open(path).pages[0].to_image(resolution=300).original.convert("L")
    img = Image.open(path).convert("L")
    return img.resize((img.width * 3, img.height * 3), Image.LANCZOS)


def ocr_lines(img):
    data = pytesseract.image_to_data(img, lang="pol", config=OPTIONS, output_type=pytesseract.Output.DICT)
    lines, words = {}, []
    for i, text in enumerate(data["text"]):
        if text.strip() and float(data["conf"][i]) > 0:
            key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
            x, y, w, h = (data[k][i] for k in ("left", "top", "width", "height"))
            lines.setdefault(key, []).append((x, y, x + w, y + h, text))
            words.append([x, y, x + w, y + h, text.strip("|[]")])
    out = []
    for ws in lines.values():
        ws.sort()
        out.append([ws[0][0], min(w[1] for w in ws), ws[-1][2], max(w[3] for w in ws), " ".join(w[4] for w in ws)])
    return sorted(out, key=lambda l: (l[1], l[0])), words


def group_cells(lines):
    cells = []
    for x0, y0, x1, y1, text in lines:
        h = y1 - y0
        for c in cells:
            near_x = not RANGE.search(text) and x0 < c["x1"] + h and x1 > c["x0"] - h and abs((x0 + x1) / 2 - (c["x0"] + c["x1"]) / 2) < 0.6 * max(c["x1"] - c["x0"], x1 - x0)
            if near_x and 0 <= y0 - c["y1"] < 1.3 * h:
                c["x0"], c["x1"], c["y1"] = min(c["x0"], x0), max(c["x1"], x1), y1
                c["text"].append(text)
                break
        else:
            cells.append({"x0": x0, "y0": y0, "x1": x1, "y1": y1, "text": [text]})
    return cells


def minutes_map(labels):
    (y_a, m_a), (y_b, m_b) = labels[0], labels[-1]
    return lambda y: m_a + (y - y_a) * (m_b - m_a) / (y_b - y_a)


def clock(minutes):
    m = int(round(minutes / 5) * 5)
    return f"{m // 60:02d}:{m % 60:02d}"


def segments(img, min_len):
    data, w, pat = img.tobytes(), img.width, re.compile(b"\x00{%d,}" % min_len)
    segs = [(m.start() - y * w, m.end() - y * w, y) for y in range(img.height) for m in pat.finditer(data, y * w, (y + 1) * w)]
    lines = []
    for x0, x1, y in sorted(segs, key=lambda s: s[2]):
        for ln in reversed(lines[-40:]):
            if y - ln[3] <= 2 and abs(x0 - ln[0]) < 8 and abs(x1 - ln[1]) < 8:
                ln[3] = y
                break
        else:
            lines.append([x0, x1, y, y])
    return [(x0 - 4, x1 + 4, (y0 + y1) / 2) for x0, x1, y0, y1 in lines]


def find_rules(img):
    bw = img.point(lambda p: 0 if p < 140 else 255)
    hor = segments(bw, int(img.width * 0.04))
    ver = segments(bw.transpose(Image.Transpose.ROTATE_90), int(img.height * 0.02))
    return hor, [(img.width - 1 - yy, x0 + 4, x1 - 4) for x0, x1, yy in ver]


def group_boxes(words, hor, ver, size):
    page, cells = SimpleNamespace(width=size[0], height=size[1]), {}
    for w in words:
        box = rule_box((w[0] + w[2]) / 2, (w[1] + w[3]) / 2, hor, ver, page)
        cells.setdefault(box, []).append(w)
    out = []
    for box, ws in cells.items():
        ws.sort(key=lambda w: (round(w[1] / 20), w[0]))
        out.append({"x0": box[0], "y0": box[1], "x1": box[2], "y1": box[3], "text": [" ".join(w[4] for w in ws)]})
    return out


def extract(img, stem=""):
    lines, words = ocr_lines(img)
    heads = [((w[0] + w[2]) / 2, w[1], day_id(w[4])) for w in words if day_id(w[4])]
    if not heads:
        return []
    head_y = min(y for _, y, _ in heads)
    times = [w for w in words if TIME.match(w[4]) and w[1] > head_y]
    if len(times) < 2:
        return []
    left = min(l[0] for l in times)
    lab = [l for l in times if l[0] < left + 30]
    labels = [((l[1] + l[3]) / 2, int(hhmm(l[4])[:2]) * 60 + int(l[4][-2:])) for l in lab]
    if labels[0][0] == labels[-1][0]:
        return []
    to_min = minutes_map(labels)
    x_min = max(l[2] for l in lab)
    hor, ver = find_rules(img)
    grid = len(hor) > 3 and len(ver) > 3
    print(f"  rules: {len(hor)} horizontal, {len(ver)} vertical", flush=True)
    if grid:
        body = [w for w in words if w[1] > head_y + 10 and w[0] > x_min - 5 and not TIME.match(w[4])]
        cells = group_boxes(body, hor, ver, img.size)
    else:
        body = [l for l in lines if l[1] > head_y + 10 and l[0] > x_min and not (TIME.match(l[4]) and l[0] < left + 30)]
        cells = group_cells(body)
    page = SimpleNamespace(width=img.width, height=img.height)
    hhmm_labels = [((l[1] + l[3]) / 2, hhmm(l[4])) for l in lab]
    lab_box = {y: rule_box((l[0] + l[2]) / 2, y, hor, ver, page) for (y, _), l in zip(hhmm_labels, lab)}
    mode = CONFIG.get(stem, {}).get("times")
    rows = []
    for c in cells:
        if c["y1"] - c["y0"] < 40 or c["x1"] - c["x0"] < 40:
            continue
        row = parse_cell(re.sub(r"\bK[OD](\d)", r"K0\1", " ".join(c["text"])))
        if not row["subject"]:
            continue
        cx = (c["x0"] + c["x1"]) / 2
        above = [h for h in heads if h[1] < c["y0"]]
        if not above:
            continue
        band = max(h[1] for h in above)
        row["day"] = min((h for h in above if h[1] >= band - 20), key=lambda h: abs(h[0] - cx))[2]
        if not row["start"] and grid and mode == "span":
            row["start"], row["end"] = cell_times((c["x0"], c["y0"], c["x1"], c["y1"]), hhmm_labels, mode, lab_box)
        elif not row["start"]:
            near = [(y, m) for y, m in labels if y > band] or labels
            row["start"], row["end"] = (clock(min(near, key=lambda l: abs(l[0] - y))[1]) for y in (c["y0"], c["y1"]))
        if row["start"] != row["end"]:
            rows.append(row)
    return sorted(rows, key=lambda r: (r["day"], r["start"], r["group"]))


def main(folder, out):
    out.mkdir(parents=True, exist_ok=True)
    for path in sorted(p for p in Path(folder).iterdir() if p.suffix in (".pdf", ".png")):
        t = time.time()
        rows = extract(load(path), path.stem)
        with open(out / f"{path.stem}.csv", "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, FIELDS)
            writer.writeheader()
            writer.writerows(rows)
        print(f"{path.name}: {len(rows)} rows, {time.time() - t:.1f}s")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "samples", Path("output/tesseract"))
