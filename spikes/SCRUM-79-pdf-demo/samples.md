# Samples

Timetable of the Faculty of Computer Science and Telecommunications (Wydział Informatyki i Telekomunikacji), Informatyka, full-time first-cycle studies, semester 5, whole cohort. Winter 2026/27. Hand-made reference is in `reference/` (SCRUM-81).

| File | Faculty | Source URL | Format | Notes |
|---|---|---|---|---|
| `samples/inf-st-fkplaner.pdf` | Computer Science and Telecommunications | https://ii.pk.edu.pl/~fkruzel/fk-planer-lti/public/plan-st/ | text PDF, 2 pages A4 | View "Rocznik / grupa", "I stopień stac sem. 5 — cały rocznik", Monday, week B 30.11–06.12 |

How it was obtained: FK Planer is a JavaScript web app with no PDF export (it offers only Excel). The page was printed from the Opera browser (Ctrl+P, "Save as PDF"; PDF metadata Creator `OPR/140`) on 2026-12-06. The print view shows only the currently selected day, so one PDF holds one day.

`classify.py` verdict: `text`, 2 pages, 1329 characters, 3% of the page area covered by images.

## Layout

- A vertical list of cards, one card per class; there is no grid, no hour axis and no day columns. The day is a single heading ("Poniedziałek") above the list. The text layer has 35 rects on page 1 and 23 on page 2 (card borders and colored stripes), and they do not describe table cells.
- Each card has five lines: time range, subject with a kind letter ("— L", "— W"), lecturer, group line, room line. An optional sixth line "Tydzień A" marks a class held only in week A.
- The text layer uses private-use glyphs from the embedded Inter font: the colon in times is U+E092, the en dash is U+E089 and the em dash before the kind letter is U+E08B. `extract_text` drops them, so "09:15–10:45" reads as "09151045" and "— L" as "  L".
- The room line is "s. L1 · Czyżyny" (room · campus) or "ONLINE". Joint classes print several lecturers as "Łabędź / Nytko / Orlof (wspólnie)". Elective classes print "wybór W2" (elective block) and optionally "/ grupa obieralna 1" (elective subgroup).
- The page break splits a card: the 11:00 "Metody uczenia maszynowego" card starts on page 1 and its room line "s. L5 · Czyżyny" is the first line of page 2. Browser header and footer (date, title, URL, "1/2") repeat on both pages.

## Reference slice (SCRUM-81)

Ground truth built by reading the rendered pages and checking the text layer; schema `day,start,end,subject,kind,group,room,lecturer`, same conventions as `spikes/SCRUM-40-ocr/samples.md`.

| Reference | Slice | Classes |
|---|---|---|
| `reference/inf-st-fkplaner.csv` | whole PDF: Monday, all cards | 8 |

`kind` mapping: W = `lecture`, L = `lab`.

Conventions for this source:

- `group` drops the cohort prefix "I stopień stac sem. 5" (it is the same on every card and is the slice itself) and keeps the rest as printed: "GL4", "wybór W2 / grupa obieralna 1", "wybór W5". A card that prints only the cohort is a whole-cohort class, so `group` is empty.
- `room` drops the "s." prefix and keeps room and campus as one string, "L1 · Czyżyny". "ONLINE" is printed in place of a room and is kept as `ONLINE`, not empty, because empty means "not printed".
- `lecturer` keeps joint lecturers whole, including "(wspólnie)".

### Ambiguities

- "Technologie obiektowe" 17:00–18:30 is marked "Tydzień A" while the printed week is B. The CSV schema has no week field, so the row is kept and the marker is lost in the CSV; the JSON keeps it in `tydzien`. A parser that drops week-A cards in week B would be right too.
- "wybór W2" appears both as the lecture group (whole elective block) and as the prefix of lab subgroups; whether a student in "grupa obieralna 1" also attends the "wybór W2" lecture is not stated in the PDF.
