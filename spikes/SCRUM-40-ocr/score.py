import csv
import re
import sys
from pathlib import Path

FIELDS = ["day", "start", "end", "subject", "kind", "group", "room", "lecturer"]


def norm(value):
    value = re.sub(r"\s+", " ", value or "").strip().lower()
    m = re.fullmatch(r"(\d{1,2})[:.](\d{2})", value)
    return f"{int(m[1]):02d}:{m[2]}" if m else value


def load(path):
    with open(path, newline="", encoding="utf-8") as f:
        return [{k: norm(r.get(k)) for k in FIELDS} for r in csv.DictReader(f)]


def equal_fields(a, b):
    return sum(a[k] == b[k] for k in FIELDS)


def score(ref, pred):
    days = {r["day"] for r in ref}
    pred = [p for p in pred if p["day"] in days]
    free = list(range(len(pred)))
    hits = dict.fromkeys(FIELDS, 0)
    correct = 0
    for r in ref:
        if not free:
            break
        best = max(free, key=lambda i: (equal_fields(r, pred[i]), -i))
        free.remove(best)
        for k in FIELDS:
            hits[k] += r[k] == pred[best][k]
        correct += equal_fields(r, pred[best]) == len(FIELDS)
    return correct, hits, len(free)


def main(out_dir, markdown):
    lines = []
    for ref_path in sorted(Path("reference").glob("*.csv")):
        ref = load(ref_path)
        pred_path = Path(out_dir) / ref_path.name
        if not pred_path.exists():
            na = "n/a (image)" if (Path("samples") / f"{ref_path.stem}.png").exists() and Path(out_dir).name == "pdf-text" else "n/a"
            lines.append((ref_path.stem, na, "", ""))
            continue
        correct, hits, extra = score(ref, load(pred_path))
        n = len(ref)
        per_field = ", ".join(f"{k} {hits[k]}/{n}" for k in FIELDS)
        lines.append((ref_path.stem, f"{correct}/{n}", per_field, str(extra)))
    for name, total, per_field, extra in lines:
        if markdown:
            print(f"| {name} | {total} | {per_field} | {extra} |")
        elif per_field:
            print(f"{name}: classes {total}; {per_field}; extra rows {extra}")
        else:
            print(f"{name}: {total}")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--markdown"]
    main(args[0], "--markdown" in sys.argv)
