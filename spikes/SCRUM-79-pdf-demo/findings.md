# SCRUM-81 findings: FK Planer PDF (Informatyka, I stopień stac. sem. 5, Monday, week B 30.11–06.12)

Obtained: FK Planer (https://ii.pk.edu.pl/~fkruzel/fk-planer-lti/public/plan-st/) has no PDF export, so the page was printed from the Opera browser ("Save as PDF"; PDF metadata Creator `OPR/140`). The print shows only the selected day: one PDF holds one day. Sample: `samples/inf-st-fkplaner.pdf`, 2 pages A4.

Classify verdict: `text`, 2 pages, 1329 characters, 3% of the page area covered by images. The file is readable, so the IMF fallback was not needed.

Layout: a list of cards (time, subject with kind letter, lecturer, group, room), not a grid, so the SCRUM-40 grid reader does not fit. A new reader `read_cards.py` joins text lines across pages (one card is split by the page break), joins wrapped subjects up to the kind letter, drops the browser header and footer (margin band plus date, URL and page-number patterns), accepts any private-use font glyph as the time and kind separator, and warns on stderr about lines it cannot place.

Accuracy against the hand-made reference (`demo.py samples/inf-st-fkplaner.pdf`):

```
Classes correct: 8/8
Per field: day 8/8, start 8/8, end 8/8, subject 8/8, kind 8/8, group 8/8, room 8/8, lecturer 8/8
Extra rows: 0
```

The IMF plan still reads 15/15. JSON values follow the app's INF parser: kind letters W/C/L/P/S, an online class has no room, and the "Tydzień A" marker is kept in `tydzien`. Only the CSV loses the week marker (its schema has no week field).

Limitations:
- One sample (8 classes), used both to write and to score the reader: 8/8 is an upper bound, not an estimate for other days or cohorts.
- The reader depends on the browser print (page margins, print-date locale, font-subset glyphs). The checks were loosened for en-US and Polish dates and any private-use glyph, but no other print was tested.
- One PDF per day: a full week needs five prints per cohort (`demo.py <file> --layout cards` reads any file name).

Fallback: implemented. An unreadable file or 0 classes exits with code 2, a one-line reason and the command for the IMF demo.

Proposal only: FK Planer also offers an Excel export and serves a public JSON snapshot. Both are structured sources and are likely a better input than a browser-printed PDF for this faculty.
