# SCRUM-40 OCR spike

Can TheGoodPlanner read a PK timetable from a PDF or an image? Jira: https://projektbiznesowy.atlassian.net/browse/SCRUM-40

Standalone scripts, not part of the app. Samples are listed in `samples.md`.

## Setup (Windows, Git Bash)

Python 3.13 (`py -0p` lists installed versions).

```
cd spikes/SCRUM-40-ocr
py -3.13 -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt
```

PowerShell: `.venv\Scripts\python` instead of `.venv/Scripts/python`.

## Run

```
.venv/Scripts/python classify.py            # samples/
.venv/Scripts/python classify.py <folder>   # any folder of PDFs
```

```
.venv/Scripts/python extract_pdf_text.py    # samples/*.pdf -> output/pdf-text/*.csv
.venv/Scripts/python score.py output/pdf-text            # add --markdown for a table
```

`extract_pdf_text.py` rebuilds the grid from word positions and rules and writes the shared schema `day,start,end,subject,kind,group,room,lecturer`. `score.py` compares an output folder with `reference/` inside each reference slice; the PNG is `n/a (image)` for this tool.

`classify.py` prints, per PDF: verdict, pages, extractable characters, and the largest share of a page covered by images. A page is `text` with at least 50 extractable characters, `scan` when images cover at least half of it without text, `mixed` when both hold.

## Question 1: text PDFs or scans?

Text PDFs. On 2026-11-24 every timetable PDF linked from the three faculties that publish PDFs was classified: 78 files (Architecture 14, Materials Engineering and Physics 12, Civil Engineering and Transport 52), all `text`, none `scan` or `mixed`. Polish letters extract correctly (no U+FFFD replacement characters in the samples).

- OCR is not needed for PDFs. Their open problem is rebuilding the grid from positioned text (SCRUM-40.3).
- Image input exists only as separate PNG files on the Architecture page (three semesters). Those need OCR (SCRUM-40.4).
- The only scanned PDF found on these pages is a faculty resolution, not a timetable.
- The layouts differ per faculty: weekday columns (IMF, Architecture) against date columns (WILiT part-time), and 15- or 30-minute rows.
