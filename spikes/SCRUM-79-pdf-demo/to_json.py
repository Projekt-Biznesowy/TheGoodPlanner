import re
from datetime import datetime, timezone
from pathlib import PurePath

DAY_IDS = {
    "mon": "poniedzialek",
    "tue": "wtorek",
    "wed": "sroda",
    "thu": "czwartek",
    "fri": "piatek",
    "sat": "sobota",
    "sun": "niedziela",
}
WEEK_ORDER = list(DAY_IDS.values())
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
KIND_CODES = {"lecture": "W", "exercise": "C", "lab": "L", "project": "P", "seminar": "S"}
UNKNOWN_KIND = "?"
EVERY_WEEK = "co tydz."
ONLINE_ROOM = "online"
ROOM_PREFIX = re.compile(r"^s\.\s*")


def _text(value):
    return (value or "").strip()


def _nullable(value):
    return _text(value) or None


def _day_key(day):
    if day in WEEK_ORDER:
        return (0, WEEK_ORDER.index(day), "")
    if ISO_DATE.match(day):
        return (1, 0, day)
    return (2, 0, day)


def _class_entry(row):
    room = _text(row.get("room"))
    online = room.lower() == ONLINE_ROOM
    return {
        "przedmiot": _text(row.get("subject")),
        "prowadzacy": _text(row.get("lecturer")),
        "rodzaj": KIND_CODES.get(_text(row.get("kind")), UNKNOWN_KIND),
        "grupa": _nullable(row.get("group")),
        "sala": None if online else (ROOM_PREFIX.sub("", room) or None),
        "sposob": "online" if online else "stacjonarnie",
        "godzina": {"od": _nullable(row.get("start")), "do": _nullable(row.get("end"))},
        "tydzien": _text(row.get("week")) or EVERY_WEEK,
        "uwagi": None,
    }


def _slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def rows_to_structured_plan(rows, source_file, parsed_at=None):
    days = {}
    for row in rows:
        raw_day = _text(row.get("day"))
        day = DAY_IDS.get(raw_day, raw_day)
        days.setdefault(day, []).append(_class_entry(row))
    plan = [{"dzien": d, "zajecia": days[d]} for d in sorted(days, key=_day_key)]
    stem = PurePath(source_file).stem
    when = parsed_at or datetime.now(timezone.utc)
    return {
        "wydzial": {
            "nazwa": "",
            "oferty": [
                {
                    "id": _slug(stem),
                    "etykieta": stem,
                    "stopien": None,
                    "semestr": None,
                    "kierunek": None,
                    "specjalnosc": None,
                    "plan": plan,
                }
            ],
        },
        "_meta": {
            "sourceFile": PurePath(source_file).name,
            "parsedAt": when.astimezone(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
            "totalZajecia": len(rows),
            "formatDetected": "unknown",
        },
    }
