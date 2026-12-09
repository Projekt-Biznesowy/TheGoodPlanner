import re

import pdfplumber

from reader_error import UNKNOWN_LAYOUT, ReaderError

FIELDS = ["day", "start", "end", "subject", "kind", "group", "room", "lecturer", "week"]
GLYPHS = {"\ue092": ":", "\ue089": "\u2013", "\ue08b": "\u2014"}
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
MARGIN = 0.035
SEP = r"\s*[^\w\s]\s*"
TIME = re.compile(rf"^(\d{{1,2}}){SEP}(\d{{2}})\s*[^\w\s]+\s*(\d{{1,2}}){SEP}(\d{{2}})$")
SUBJECT = re.compile(r"^(.*?)\s*[—–\-:\ue000-\uf8ff]\s*(\S+)$")
PRINT_DATE = re.compile(r"^(\d{1,2}[/.]\d{1,2}[/.]\d{2,4}|\d{4}-\d{2}-\d{2}),?\s*\d{1,2}:\d{2}(:\d{2})?(\s*[AaPp]\.?[Mm]\.?)?")
FOOTER = re.compile(r"^\S+://\S+\s+\d+/\d+$")
SEPARATOR = re.compile(r"\s+[/·]\s+")
COHORT_HINT = re.compile(r"stopień|sem\.", re.IGNORECASE)
WEEK = "Tydzień "


def normalize(text):
    for glyph, char in GLYPHS.items():
        text = text.replace(glyph, char)
    return text.strip()


def parse_time(text):
    m = TIME.match(text)
    if not m:
        return None
    return f"{int(m[1]):02d}:{m[2]}", f"{int(m[3]):02d}:{m[4]}"


def is_chrome(text, titles=()):
    return bool(PRINT_DATE.match(text) or FOOTER.match(text)) or text in titles


def title_of(text):
    m = PRINT_DATE.match(text)
    return text[m.end():].strip() if m else ""


def in_margin(line, height):
    return line["bottom"] <= height * MARGIN or line["top"] >= height * (1 - MARGIN)


def is_page_chrome(text, line, height, titles=()):
    return in_margin(line, height) and is_chrome(text, titles)


def page_lines(pdf):
    lines, titles = [], set()
    for page in pdf.pages:
        for line in sorted(page.extract_text_lines(), key=lambda l: (l["top"], l["x0"])):
            text = normalize(line["text"])
            if in_margin(line, page.height) and title_of(text):
                titles.add(title_of(text))
            if text and not is_page_chrome(text, line, page.height, titles):
                lines.append((page.page_number, text))
    return lines


def is_room(text):
    return text.startswith("s. ") or text.upper() == "ONLINE"


def kind_of(text):
    m = SUBJECT.match(text)
    if m and m[2] in KINDS:
        return m[1], KINDS[m[2]]
    return None


def has_cohort_hint(text):
    return bool(COHORT_HINT.search(SEPARATOR.split(text, maxsplit=1)[0]))


def group_of(text, cohort):
    if cohort and text.startswith(cohort):
        return re.sub(r"^\s*[/·]\s*", "", text[len(cohort):]).strip()
    parts = SEPARATOR.split(text, maxsplit=1)
    if has_cohort_hint(text):
        return parts[1].strip() if len(parts) > 1 else ""
    return text.strip()


def split_subject(body):
    texts = [t for _, t in body]
    limit = next((i for i, t in enumerate(texts) if is_room(t) or t.startswith(WEEK)), len(texts))
    for i, text in enumerate(texts[:limit]):
        found = kind_of(text)
        if found:
            return " ".join([*texts[:i], found[0]]), found[1], body[i + 1:]
    if not body:
        return "", "other", []
    return texts[0], "other", body[1:]


def is_group(text, index, details, cohort):
    if (cohort and text.startswith(cohort)) or has_cohort_hint(text):
        return True
    before_room = index + 1 < len(details) and is_room(details[index + 1][1])
    return before_room and index > 0


def card_row(day, page, times, body, cohort, warnings):
    row = dict.fromkeys(FIELDS, "")
    row["day"], (row["start"], row["end"]), row["page"] = day, times, page
    row["subject"], row["kind"], details = split_subject(body)
    group_seen = False
    for i, (line_page, text) in enumerate(details):
        if is_room(text):
            row["room"] = "ONLINE" if text.upper() == "ONLINE" else text[3:].strip()
        elif text.startswith(WEEK):
            row["week"] = text
        elif not group_seen and is_group(text, i, details, cohort):
            row["group"], group_seen = group_of(text, cohort), True
        elif not row["lecturer"]:
            row["lecturer"] = text
        else:
            warnings.append({"page": line_page, "problem": "unplaced-line", "text": text})
    return row


def has_day_heading(lines):
    return any(text.lower() in DAYS for _, text in lines)


def parse_lines(lines):
    texts = [t for _, t in lines]
    if START in texts:
        lines = lines[texts.index(START) + 1:]
    first = lines[0][1] if lines else ""
    cohort = first if first and first.lower() not in DAYS and not parse_time(first) else ""
    rows, warnings, day, card = [], [], "", None

    def close(card):
        page, times, body = card
        if day:
            rows.append(card_row(day, page, times, body, cohort, warnings))
        else:
            warnings.append({"page": page, "problem": "card-without-day", "text": f"{times[0]}–{times[1]}"})

    for page, text in lines[1 if cohort else 0:]:
        times = parse_time(text)
        if text.lower() in DAYS or times:
            if card:
                close(card)
            card = (page, times, []) if times else None
            if not times:
                day = DAYS[text.lower()]
        elif card:
            card[2].append((page, text))
    if card:
        close(card)
    return rows, warnings


def read(path, file_name):
    with pdfplumber.open(path) as pdf:
        lines = page_lines(pdf)
    if not has_day_heading(lines):
        raise ReaderError(UNKNOWN_LAYOUT, file_name, "no day heading of the FK Planer card layout")
    return parse_lines(lines)
