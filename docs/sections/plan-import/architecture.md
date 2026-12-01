# Plan import: architecture

## Purpose

The admin brings the semester timetable into the system once, and every user's plan is built from it (SCRUM-35). Without it there is no real data for the demo or for testing either side.

## Inputs at PK (Confluence "Plany zajęć na PK", SCRUM-33)

| Faculty | Published as |
|---|---|
| Informatics and Mathematics | FK Planner with an Excel export, plus a plain Excel file |
| Electrical and Computer Engineering | FK Planner variant with Excel, PDF and iCalendar export |
| Chemical Engineering and Technology | one large Excel file |
| Environmental Engineering and Energy | one large Excel file plus Word files |
| Materials Engineering and Physics | PDFs |
| Civil Engineering and Transport | PDFs |
| Architecture | PDFs with screenshots, each different |
| Mechanical | unclear |

The MVP accepts PK XLSX only (ROADMAP, meeting 28.10). SCRUM-40 decides whether PDF or image input is worth adding.

## Pipeline

```
upload (SCRUM-39)            parse (P1)                 import (P2)              assign (P3)
admin picks .xlsx  ──►  stored file + metadata  ──►  rows → classes, groups,  ──►  semester plan  ──►  groups ready
type/size check         (semester, date,             rooms, lecturers;            replaces the old     for the
in the app and API      uploader, id)                per-row error report         one, keeps choices   one-time choice
```

- Sprint 1 stops after storing the file: no parsing (SCRUM-39).
- The app's import screen (`src/app/admin/import.tsx`) checks the extension (`classifyPickedFile`), parses into `StructuredPlan` (`src/data/plan-parser.ts`, owned by Piotr Kątniak), and adapts the result into a per-row validation report via `src/data/import-report.ts` (SCRUM-76): live row-checking progress during `"Parser sprawdza plik"`, `"N poprawnych / N błędów / N grup"` counters, `"BŁĘDY W PLIKU"` list (`"w. <row> · <problem> · <column>"`), and gating `"Zastąp plan semestru"` until `errorCount === 0` with `"Wgraj poprawiony plik"` otherwise. The server repeats every check.

## Data (Confluence ERD)

- `import_planu`: one import with status (`W_TOKU`, `ZAKONCZONY`, `BLAD`), counts of new, changed and conflicting items, and a report.
- `zajecia`: a class series (subject, group, type, weekday, hours, recurrence `CO_TYDZIEN` / `TYDZIEN_A` / `TYDZIEN_B` / `WYBRANE_DATY`, a source key used to match series between imports).
- `termin`: one occurrence with current values and the values from the last import (`zrodlo_*`), so a re-import can tell an import change from a manual one.
- `konflikt_importu`: a collision between a new import and a manual change, resolved by the change's author.

## OCR spike (SCRUM-40)

- Lives in `spikes/SCRUM-40-ocr/`: a script, a README with how to run it, the hand-made reference for each sample plan and the results table. It is not part of the app and is not reviewed as production code.
- Accuracy is measured as correctly read classes per plan, with each field compared to the reference; merged cells and multi-line entries are the known risk.
- Output: findings and a go/no-go for the ticket, drafted for the user to paste into Jira.

## Open questions

- Fixtures folder path and naming (SCRUM-39 bootstrap).
- File size limit for uploads.
- Whether automatic download from faculty pages is feasible (SCRUM-39 quick test).
- Whether the PK XLSX layout differs between faculties enough to need several readers (P1).
