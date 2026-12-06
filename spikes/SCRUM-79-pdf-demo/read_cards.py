import re

import pdfplumber

FIELDS = ["day", "start", "end", "subject", "kind", "group", "room", "lecturer"]
GLYPHS = {"": ":", "": "–", "": "—"}
DAYS = {
    "poniedziałek": "mon",
    "wtorek": "tue",
    "środa": "wed",
    "czwartek": "thu",
    "piątek": "fri",
    "sobota": "sat",
    "niedziela": "sun",
}
KINDS = {"W": "lecture", "L": "lab", "Ć": "exercise", "C": "exercise", "P": "project"}
START = "PLAN ROCZNIKA / GRUPY"
TIME = re.compile(r"^(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})$")
SUBJECT = re.compile(r"^(.*?)\s*—\s*(\S+)$")
PRINT_DATE = re.compile(r"^\d{1,2}/\d{1,2}/\d{2,4}, \d{1,2}:\d{2}")
FOOTER = re.compile(r"^https?://\S+\s+\d+/\d+$")
SEPARATOR = re.compile(r"^\s*[/·]\s*")


def normalize(text):
    for glyph, char in GLYPHS.items():
        text = text.replace(glyph, char)
    return text.strip()


def parse_time(text):
    m = TIME.match(text)
    if not m:
        return None
    return f"{int(m[1]):02d}:{m[2]}", f"{int(m[3]):02d}:{m[4]}"


def is_chrome(text):
    return bool(PRINT_DATE.match(text) or FOOTER.match(text))


def page_lines(path):
    lines = []
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            for line in sorted(page.extract_text_lines(), key=lambda l: (l["top"], l["x0"])):
                text = normalize(line["text"])
                if text and not is_chrome(text):
                    lines.append(text)
    return lines


def group_of(text, cohort):
    if cohort and text.startswith(cohort):
        text = SEPARATOR.sub("", text[len(cohort):])
    return text.strip()


def card_row(day, times, body, cohort):
    row = dict.fromkeys(FIELDS, "")
    row["day"], (row["start"], row["end"]) = day, times
    rest = body
    if rest:
        m = SUBJECT.match(rest[0])
        if m and m[2] in KINDS:
            row["subject"], row["kind"] = m[1], KINDS[m[2]]
        else:
            row["subject"], row["kind"] = rest[0], "other"
        rest = rest[1:]
    for text in rest:
        if text.startswith("s. "):
            row["room"] = text[3:].strip()
        elif text.upper() == "ONLINE":
            row["room"] = "ONLINE"
        elif cohort and text.startswith(cohort):
            row["group"] = group_of(text, cohort)
        elif text.startswith("Tydzień "):
            continue
        elif not row["lecturer"]:
            row["lecturer"] = text
    return row


def parse_lines(lines):
    if START in lines:
        lines = lines[lines.index(START) + 1:]
    cohort = lines[0] if lines and lines[0].lower() not in DAYS and not parse_time(lines[0]) else ""
    rows, day, card = [], "", None
    for text in lines[1 if cohort else 0:]:
        times = parse_time(text)
        if text.lower() in DAYS or times:
            if card:
                rows.append(card_row(day, *card, cohort))
            card = (times, []) if times else None
            if not times:
                day = DAYS[text.lower()]
        elif card:
            card[1].append(text)
    if card:
        rows.append(card_row(day, *card, cohort))
    return rows


def read(path, cfg=None):
    return parse_lines(page_lines(path))
