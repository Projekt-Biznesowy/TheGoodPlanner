import csv
import re
import sys
from pathlib import Path

import pdfplumber

FIELDS = ["day", "start", "end", "subject", "kind", "group", "room", "lecturer"]
CONFIG = {
    "imf-ft-1": {"times": "text", "boxes": "rules", "x_tol": 3},
    "wilit-1gc01": {"times": "span", "boxes": "rules", "x_tol": 3},
    "arch-st1-sem1": {"times": "grid", "boxes": "fill", "x_tol": 6},
}
DAYS = {"poniedzia": "mon", "wtorek": "tue", "roda": "wed", "czwartek": "thu", "pi": "fri"}
TIME = re.compile(r"^\d{1,2}[:.]\d{2}$")
RANGE = re.compile(r"\b(\d{1,2})[.:](\d{2})\s*-\s*(\d{1,2})[.:](\d{2})\b")
DATE = re.compile(r"^(\d{2})\.(\d{2})\.(\d{4})$")
GROUP = re.compile(r"\bg([wclps])\d\d(\([A-Z]?\d?\))?|\bK\d\d\b")
ROOM = re.compile(r"\b[A-Z]\d{3}\b|\b\d{3}\([A-Z]\)|\b[A-Z]\([A-Z]+\)|\bW[12]\b")
LECT = re.compile(r"\b[A-Z]\d,\s*[A-Z]{2,4}\b|\b[A-Z]{2,3}[a-z]{1,2}\b(?:,\s*[A-Z]{2,3}[a-z]{1,2}\b)*")
KIND_WORD = re.compile(r"\b(W|Ćw|Ć|Cw|L)\s+\d+h?\b|\bWYKŁAD\b")
KIND_IDS = {"W": "lecture", "WYKŁAD": "lecture", "Ć": "exercise", "Ćw": "exercise", "Cw": "exercise", "L": "lab"}
GROUP_KINDS = {"w": "lecture", "c": "exercise", "l": "lab", "p": "project"}
NOISE = re.compile(r"\b\d+h\b|\b\d+\s+grupy\b|\bgrupy\b")


def day_id(text):
    m = DATE.match(text)
    if m:
        return f"{m[3]}-{m[2]}-{m[1]}"
    for key, day in DAYS.items():
        if re.match(key, text.lower()) or (key == "roda" and text.lower().endswith("roda")):
            return day
    return None


def hhmm(text):
    h, m = re.split(r"[:.]", text)
    return f"{int(h):02d}:{m}"


def is_black(color):
    return color in (0, 0.0, (0,), (0.0,), (0, 0, 0), (0.0, 0.0, 0.0)) or color is None


def is_light(color):
    return isinstance(color, (tuple, list)) and len(color) == 3 and min(color) > 0.99


def colored_boxes(page, x_min):
    pieces = {}
    for r in page.rects:
        c = r.get("non_stroking_color")
        if not r["fill"] or is_black(c) or is_light(c) or isinstance(c, float):
            continue
        if r["width"] < 8 or r["height"] < 4 or r["x0"] < x_min:
            continue
        pieces.setdefault((tuple(c), round(r["x0"]), round(r["x1"])), []).append(r)
    boxes = []
    for group in pieces.values():
        group.sort(key=lambda r: r["top"])
        cur = None
        for r in group:
            if cur and r["top"] <= cur[3] + 1.5:
                cur[3] = max(cur[3], r["bottom"])
            else:
                cur = [r["x0"], r["top"], r["x1"], r["bottom"]]
                boxes.append(cur)
    return boxes


def rules(page):
    hor, ver = [], []
    for r in page.rects + page.lines:
        w, h = r["x1"] - r["x0"], r["bottom"] - r["top"]
        if h <= 1.5 and w >= 10:
            hor.append((r["x0"], r["x1"], r["top"]))
        elif w <= 1.5 and h >= 10:
            ver.append((r["x0"], r["top"], r["bottom"]))
    return hor, ver


def rule_box(cx, cy, hor, ver, page):
    ys = [y for x0, x1, y in hor if x0 - 1 <= cx <= x1 + 1]
    xs = [x for x, y0, y1 in ver if y0 - 1 <= cy <= y1 + 1]
    return (
        max([x for x in xs if x <= cx], default=0),
        max([y for y in ys if y <= cy], default=0),
        min([x for x in xs if x > cx], default=page.width),
        min([y for y in ys if y > cy], default=page.height),
    )


def box_of(w, boxes, hor, ver, page):
    cx, cy = (w["x0"] + w["x1"]) / 2, (w["top"] + w["bottom"]) / 2
    inside = [b for b in boxes if b[0] <= cx <= b[2] and b[1] <= cy <= b[3]]
    if inside:
        return tuple(min(inside, key=lambda b: (b[2] - b[0]) * (b[3] - b[1])))
    return rule_box(cx, cy, hor, ver, page)


def cell_times(box, labels, mode, lab_box):
    if mode == "grid":
        hits = [t for y, t in labels if box[1] - 0.5 <= y <= box[3] + 0.5]
    else:
        hits = [t for y, t in labels if min(box[3], lab_box[y][3]) - max(box[1], lab_box[y][1]) > 2]
    if not hits:
        return "", ""
    step = 15 if mode == "grid" else 0
    h, m = map(int, hits[-1].split(":"))
    end = h * 60 + m + step
    return hits[0], f"{end // 60:02d}:{end % 60:02d}"


def parse_cell(text):
    row = dict.fromkeys(FIELDS, "")
    m = RANGE.search(text)
    if m:
        row["start"], row["end"] = hhmm(f"{m[1]}:{m[2]}"), hhmm(f"{m[3]}:{m[4]}")
        text = RANGE.sub(" ", text)
    g = GROUP.search(text)
    if g:
        row["group"] = g[0]
        row["kind"] = GROUP_KINDS.get(g[1] or "", "")
        text = text.replace(g[0], " ")
    r = ROOM.search(text)
    if r:
        row["room"] = r[0]
        text = text.replace(r[0], " ", 1)
    k = KIND_WORD.search(text)
    if k and not row["kind"]:
        row["kind"] = KIND_IDS[k[1] or k[0]]
    text = KIND_WORD.sub(" ", text)
    lec = LECT.search(text)
    if lec:
        row["lecturer"] = lec[0]
        text = text.replace(lec[0], " ", 1)
    row["lecturer"] = re.sub(r",\s*", ", ", row["lecturer"])
    row["subject"] = re.sub(r"\s+", " ", NOISE.sub(" ", text)).strip(" /,")
    row["kind"] = row["kind"] or ("other" if row["subject"] else "")
    return row


def side_label(side, box, head_y, heads):
    later = [w["top"] for w, d in heads if w["top"] > head_y]
    end = min(later, default=1e9)
    cands = [w for w in side if re.fullmatch(r"[A-Z]\d", w["text"]) and head_y < w["top"] < end and w["x1"] <= box[0] + 1]
    return max(cands, key=lambda w: w["x1"])["text"] if cands else ""


def extract(path, cfg):
    page = pdfplumber.open(path).pages[0]
    all_words = page.extract_words(x_tolerance=cfg["x_tol"], extra_attrs=["upright"])
    words = [w for w in all_words if w["upright"]]
    side = [w for w in all_words if not w["upright"]]
    heads = [(w, day_id(w["text"])) for w in words]
    heads = [(w, d) for w, d in heads if d]
    first_head = min(w["top"] for w, d in heads)
    time_words = [w for w in words if TIME.match(w["text"])]
    left = min(w["x0"] for w in time_words)
    labels = [w for w in time_words if w["x0"] < left + 5]
    x_min = max(w["x1"] for w in labels)
    hor, ver = rules(page)
    boxes = colored_boxes(page, x_min - 1) if cfg["boxes"] == "fill" else []
    label_pos = [((w["top"] + w["bottom"]) / 2, hhmm(w["text"])) for w in labels]
    lab_box = {y: rule_box((w["x0"] + w["x1"]) / 2, y, hor, ver, page) for (y, _), w in zip(label_pos, labels)}
    head_ids = {id(w) for w, d in heads}
    cells = {}
    for w in words:
        if w["x0"] < x_min or w["top"] < first_head or id(w) in head_ids or TIME.match(w["text"]):
            continue
        cells.setdefault(box_of(w, boxes, hor, ver, page), []).append(w)
    rows = []
    for box, ws in cells.items():
        ws.sort(key=lambda w: (round(w["top"] / 3), w["x0"]))
        row = parse_cell(" ".join(w["text"] for w in ws))
        above = [(w, d) for w, d in heads if w["top"] < box[1]]
        if not row["subject"] or not above:
            continue
        y = max(w["top"] for w, d in above)
        cx = (box[0] + box[2]) / 2
        row["day"] = min((x for x in above if x[0]["top"] >= y - 2), key=lambda x: abs((x[0]["x0"] + x[0]["x1"]) / 2 - cx))[1]
        if not row["group"] and row["kind"] == "other":
            row["group"] = side_label(side, box, y, heads)
            row["kind"] = "project" if row["group"] else "other"
        if not row["start"]:
            row["start"], row["end"] = cell_times(box, label_pos, cfg["times"], lab_box)
        rows.append(row)
    return sorted(rows, key=lambda r: (r["day"], r["start"], r["group"]))


def main(folder, out):
    out.mkdir(parents=True, exist_ok=True)
    for path in sorted(Path(folder).glob("*.pdf")):
        rows = extract(path, CONFIG[path.stem])
        with open(out / f"{path.stem}.csv", "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, FIELDS)
            writer.writeheader()
            writer.writerows(rows)
        print(f"{path.name}: {len(rows)} rows")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "samples", Path("output/pdf-text"))
