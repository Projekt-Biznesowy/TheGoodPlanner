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
RODZAJ = {"lecture": "W", "exercise": "ćw", "lab": "lab", "project": "proj"}
UNKNOWN_RODZAJ = "?"


def _text(value):
    return (value or "").strip()


def _nullable(value):
    return _text(value) or None


def _day_key(dzien):
    if dzien in WEEK_ORDER:
        return (0, WEEK_ORDER.index(dzien), "")
    if ISO_DATE.match(dzien):
        return (1, 0, dzien)
    return (2, 0, dzien)


def _zajecia(row):
    return {
        "przedmiot": _text(row.get("subject")),
        "prowadzacy": _text(row.get("lecturer")),
        "rodzaj": RODZAJ.get(_text(row.get("kind")), UNKNOWN_RODZAJ),
        "grupa": _nullable(row.get("group")),
        "sala": _nullable(row.get("room")),
        "sposob": "stacjonarnie",
        "godzina": {"od": _nullable(row.get("start")), "do": _nullable(row.get("end"))},
        "tydzien": None,
        "uwagi": None,
    }


def _slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def rows_to_structured_plan(rows, source_file, parsed_at=None):
    days = {}
    for row in rows:
        day = _text(row.get("day"))
        dzien = DAY_IDS.get(day, day)
        days.setdefault(dzien, []).append(_zajecia(row))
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
