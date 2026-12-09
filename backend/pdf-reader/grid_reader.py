import re

import pdfplumber

from reader_error import UNKNOWN_LAYOUT, ReaderError

FIELDS = ["day", "start", "end", "subject", "kind", "group", "room", "lecturer"]
IMF = {"times": "text", "boxes": "rules", "x_tol": 3}
DAYS = {
    re.compile(r"^poniedzia.?ek:?$", re.I): "mon",
    re.compile(r"^wtorek:?$", re.I): "tue",
    re.compile(r"^.?roda:?$", re.I): "wed",
    re.compile(r"^czwartek:?$", re.I): "thu",
    re.compile(r"^pi.?tek:?$", re.I): "fri",
}
TIME = re.compile(r"^\d{1,2}[:.]\d{2}$")
RANGE = re.compile(r"\b(\d{1,2})[.:](\d{2})\s*-\s*(\d{1,2})[.:](\d{2})\b")
DATE = re.compile(r"^(\d{2})\.(\d{2})\.(\d{4})$")
GROUP = re.compile(r"\bg([wclps])\d\d(\([A-Z]?\d?\))?|\bK\d\d\b")
ROOM = re.compile(r"\b[A-Z]\d{3}\b|\b\d{3}\([A-Z]\)|\b[A-Z]\([A-Z]+\)|\bW[12]\b")
LECT = re.compile(r"\b[A-Z]\d,\s*[A-Z]{2,4}\b|\b[A-Z]{2,3}[a-z]{1,2}\b(?:,\s*[A-Z]{2,3}[a-z]{1,2}\b)*")
KIND_WORD = re.compile(r"\b(W|Ćw|Ć|Cw|L)\s+\d+h?\b|\bWYKŁAD\b")
KIND_IDS = {"W": "lecture", "WYKŁAD": "lecture", "Ć": "exercise", "Ćw": "exercise", "Cw": "exercise", "L": "lab"}
GROUP_KINDS = {"w": "lecture", "c": "exercise", "l": "lab", "p": "project"}
COMPUTER_LAB_KIND = "lab"
LANGUAGE = re.compile(r"^Język\b")
NOISE = re.compile(r"\b\d+h\b|\b\d+\s+grupy\b|\bgrupy\b")


def day_id(text):
    m = DATE.match(text)
    if m:
        return f"{m[3]}-{m[2]}-{m[1]}"
    for pattern, day in DAYS.items():
        if pattern.match(text):
            return day
    return None


def hhmm(text):
    h, m = re.split(r"[:.]", text)
    return f"{int(h):02d}:{m}"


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


def cell_times(box, labels, lab_box):
    hits = [t for y, t in labels if min(box[3], lab_box[y][3]) - max(box[1], lab_box[y][1]) > 2]
    if not hits:
        return "", ""
    return hits[0], hits[-1]


def parse_cell(text):
    row = dict.fromkeys(FIELDS, "")
    m = RANGE.search(text)
    if m:
        row["start"], row["end"] = hhmm(f"{m[1]}:{m[2]}"), hhmm(f"{m[3]}:{m[4]}")
        text = RANGE.sub(" ", text)
    g = GROUP.search(text)
    if g:
        row["group"] = g[0]
        row["kind"] = GROUP_KINDS.get(g[1], "") if g[1] else COMPUTER_LAB_KIND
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
    if not row["kind"] and LANGUAGE.match(row["subject"]):
        row["kind"] = "language"
    row["kind"] = row["kind"] or ("other" if row["subject"] else "")
    return row


def side_label(side, box, head_y, heads):
    later = [w["top"] for w, d in heads if w["top"] > head_y]
    end = min(later, default=1e9)
    cands = [w for w in side if re.fullmatch(r"[A-Z]\d", w["text"]) and head_y < w["top"] < end and w["x1"] <= box[0] + 1]
    return max(cands, key=lambda w: w["x1"])["text"] if cands else ""


def has_header_row(heads):
    tops = sorted(w["top"] for w, _ in heads)
    return any(b - a <= 2 for a, b in zip(tops, tops[1:]))


def read_page(page, file_name, cfg=IMF):
    all_words = page.extract_words(x_tolerance=cfg["x_tol"], extra_attrs=["upright"])
    words = [w for w in all_words if w["upright"]]
    side = [w for w in all_words if not w["upright"]]
    heads = [(w, day_id(w["text"])) for w in words]
    heads = [(w, d) for w, d in heads if d]
    time_words = [w for w in words if TIME.match(w["text"])]
    if not has_header_row(heads) or len(time_words) < 2:
        raise ReaderError(UNKNOWN_LAYOUT, file_name, "no row of day headings or no hour labels of the grid layout")
    first_head = min(w["top"] for w, d in heads)
    left = min(w["x0"] for w in time_words)
    labels = [w for w in time_words if w["x0"] < left + 5]
    x_min = max(w["x1"] for w in labels)
    right = max(w["x0"] for w in time_words)
    max_head_x1 = max(w["x1"] for w, _ in heads)
    right_labels = (
        [
            w
            for w in time_words
            if w["x0"] > right - 5 and any(abs(w["top"] - lab["top"]) <= 2 for lab in labels)
        ]
        if right > x_min and right > max_head_x1
        else []
    )
    if len(right_labels) < 2:
        right_labels = []
    hor, ver = rules(page)
    label_pos = [((w["top"] + w["bottom"]) / 2, hhmm(w["text"])) for w in labels]
    lab_box = {y: rule_box((w["x0"] + w["x1"]) / 2, y, hor, ver, page) for (y, _), w in zip(label_pos, labels)}
    head_ids = {id(w) for w, d in heads}
    label_ids = {id(w) for w in labels + right_labels}
    cells = {}
    for w in words:
        if w["x0"] < x_min or w["top"] < first_head or id(w) in head_ids or id(w) in label_ids:
            continue
        cx, cy = (w["x0"] + w["x1"]) / 2, (w["top"] + w["bottom"]) / 2
        cells.setdefault(rule_box(cx, cy, hor, ver, page), []).append(w)
    rows = []
    for box, ws in cells.items():
        ws.sort(key=lambda w: (round(w["top"] / 3), w["x0"]))
        text = " ".join(w["text"] for w in ws)
        row = parse_cell(text)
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
            row["start"], row["end"] = cell_times(box, label_pos, lab_box)
        row["page"], row["text"] = page.page_number, text
        rows.append(row)
    return sorted(rows, key=lambda r: (r["day"], r["start"], r["group"]))


def first_line(page):
    return ((page.extract_text() or "").strip().splitlines() or [""])[0][:80]


def read(path, file_name):
    rows, warnings = [], []
    with pdfplumber.open(path) as pdf:
        for index, page in enumerate(pdf.pages):
            if index > 0 and not page.chars:
                continue
            try:
                rows += read_page(page, file_name)
            except ReaderError:
                if index == 0:
                    raise
                warnings.append({"page": page.page_number, "problem": "unread-page", "text": first_line(page)})
    return rows, warnings
