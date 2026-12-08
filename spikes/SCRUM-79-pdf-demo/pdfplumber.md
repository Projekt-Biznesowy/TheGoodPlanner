# How the PDF reader works

## What a PDF really holds

A PDF has no table, no cell and often no word. It holds drawing instructions: "put glyph `M` at (102.4, 310.0) in this font", "draw a line from A to B", "fill this rectangle". A timetable that looks like a grid is a set of glyphs placed on top of a set of lines. Any reader has to rebuild the structure from positions.

This works only when the PDF has a text layer (glyphs with known characters). A scan is one picture: no glyphs, nothing to read, so it is refused.

## What pdfplumber gives us

pdfplumber opens the PDF and lists, per page, objects with coordinates (`x0`, `x1`, `top`, `bottom`, in points from the top-left corner):

| Object | What it is | Used for |
|---|---|---|
| `page.chars` | one glyph and its box | raw material |
| `page.extract_words(x_tolerance=3)` | glyphs joined into a word when the gap between them is under `x_tolerance` points | the text of a cell |
| `page.extract_text_lines()` | words joined into a line when they share a baseline | the card reader |
| `page.rects`, `page.lines` | drawn rectangles and lines | the grid lines that bound a cell |

Everything after this is our code: geometry and regular expressions.

See it for yourself (images go to `output/visual/`):

```
.venv/Scripts/python visualize.py ../SCRUM-40-ocr/samples/imf-ft-1.pdf
```

`*-words.png` shows a blue box per word, `*-shapes.png` the rectangles (orange) and lines (red).

## Reader 1: grid (IMF plan, `extract_pdf_text.py` in SCRUM-40)

Example (simplified):

```
        | Poniedziałek | Wtorek |
  8:00  | Analiza W    |        |
        | A123  JKo    |        |
  9:45  |--------------|        |
```

1. Find the day headers ("Poniedziałek" or a date) and the time labels in the left column ("8:00").
2. Sort the thin rects and lines into horizontal and vertical rules.
3. For each word, take its centre and find the nearest rule on each side: those four rules are its cell.
4. Join the words of one cell and cut the text with regexes: time range, group (`gw01`), room (`A123`), kind (`W`, `Ćw`, `L`), lecturer (`JKo`). What is left is the subject.
5. Day = the header above the cell, closest in x. Start and end = the time labels the cell overlaps.

Each layout has a small config (`CONFIG`): where times come from (`text`, `span`, `grid`), whether cells are bounded by lines (`rules`) or by coloured fills (`fill`), and `x_tol`.

## Reader 2: cards (FK Planer print, `read_cards.py`)

The FK Planer print is a list, not a grid, so geometry matters less than order. Example card (made-up values):

```
Poniedziałek                          -> day
10:15 – 11:45                         -> a time line opens a new card
Programowanie obiektowe — L           -> subject and kind letter
dr Jan Kowalski                       -> lecturer
I stopień stac. sem. 5 / L03          -> group (after the cohort prefix)
s. 120                                -> room ("s. " prefix, or ONLINE)
Tydzień A                             -> week marker
```

1. Read all text lines of all pages in reading order (one card can break across pages).
2. Drop the browser header and footer: lines in the top or bottom 3.5% of the page that look like a print date, a URL or a page number.
3. Map private-use font glyphs (icons the page font uses as `:` and `–`) to normal characters.
4. Walk the lines: a weekday sets the day, a time range starts a card, other lines go into the current card and are classified by pattern. A line that fits nowhere is printed as a warning.

## Output and accuracy

Both readers return rows `day,start,end,subject,kind,group,room,lecturer`. `demo.py` writes them as CSV and as JSON in the app's plan shape, then compares them field by field with a hand-made reference CSV:

```
Classes correct: 15/15
Per field: day 15/15, start 15/15, ... lecturer 15/15
```

## Limits

- Rules and regexes are tuned to the layouts we have; a new faculty layout needs a new config or reader.
- The card reader is scored on one sample, so 8/8 is an upper bound.
- No text layer, no result: OCR was measured in SCRUM-40 and is far less accurate.

Further reading: the pdfplumber README (https://github.com/jsvine/pdfplumber), sections "Objects" and "Extracting text".
