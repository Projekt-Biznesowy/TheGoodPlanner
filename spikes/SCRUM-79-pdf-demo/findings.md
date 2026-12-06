# SCRUM-81 findings: FK Planer PDF (Informatyka, I stopień stac. sem. 5, Monday, week B 30.11–06.12)

Obtained: FK Planer (https://ii.pk.edu.pl/~fkruzel/fk-planer-lti/public/plan-st/) has no PDF export, so the page was printed from Chrome ("Save as PDF"). The print shows only the selected day: one PDF holds one day. Sample: `samples/inf-st-fkplaner.pdf`, 2 pages A4.

Classify verdict: `text`, 2 pages, 1329 characters, 3% of the page area covered by images. The file is readable; the fallback to the IMF plan was not needed.

Layout: a list of cards (time, subject with kind letter, lecturer, group, room), not a grid, so the SCRUM-40 grid reader does not fit. A new reader `read_cards.py` joins text lines across pages (one card is split by the page break), drops the browser header and footer, maps the private-use font glyphs (colon, en dash, em dash) and parses each card.

Accuracy against the hand-made reference (`demo.py samples/inf-st-fkplaner.pdf`):

```
Classes correct: 8/8
Per field: day 8/8, start 8/8, end 8/8, subject 8/8, kind 8/8, group 8/8, room 8/8, lecturer 8/8
Extra rows: 0
```

Caveat: the reader was written and scored on the same single sample (8 classes); there is no held-out file, so 8/8 is an upper bound, not an estimate for other days or cohorts.

Lost: the "Tydzień A" week marker (the schema has no week field; the card is kept). A full week needs one print per day, five PDFs per cohort.

Proposal only: FK Planer also offers an Excel export and serves a public JSON snapshot. Both are structured sources and are likely a better input than a browser-printed PDF for this faculty.
