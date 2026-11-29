# Samples

Public timetables published on faculty pages, fetched 2026-11-24. Semester: winter 2026/27. Hand-made references are in `reference/` (SCRUM-40.2).

| File | Faculty | Source URL | Format | Notes |
|---|---|---|---|---|
| `samples/imf-ft-1.pdf` | Materials Engineering and Physics | https://imf.pk.edu.pl/wp-content/uploads/2026/10/ft_1.pdf | text PDF | Technical Physics, sem. 1; weekly grid, day columns, hours as row labels and in cells |
| `samples/wilit-1gc01.pdf` | Civil Engineering and Transport | https://wilit.pk.edu.pl/wp-content/uploads/2026/10/1gc01.pdf | text PDF | Civil Engineering part-time, group 1 gc01; columns are dates, not weekdays |
| `samples/arch-st1-sem1.pdf` | Architecture | https://arch.pk.edu.pl/wp-content/uploads/2026/11/2026_27_ST_1_ROK_1_SEM_1_STACJONARNE_16_11_2026.pdf | text PDF | Architecture full-time, year 1; 15-minute rows, cells list room, lecturer initials and group count |
| `samples/arch-ak-sem5.png` | Architecture | https://arch.pk.edu.pl/wp-content/uploads/2026/09/AK-V-sem-AK-scaled.png | PNG image, 603×2560 | Landscape Architecture, sem. 5; colored blocks, one cell split diagonally between two halves of the semester |

Source pages: https://imf.pk.edu.pl/studenci/na-studiach/rozklady-zajec/, https://wilit.pk.edu.pl/dla-studenta/organizacja-zajec/, https://arch.pk.edu.pl/dziekanat/plan-zajec/ (listed in Confluence "Plany zajęć na PK").

## Reference slices (SCRUM-40.2)

Ground truth built by reading the rendered documents; schema `day,start,end,subject,kind,group,room,lecturer`. `day` is `mon`..`fri` or an ISO date for WILiT. Times are 24h `HH:MM`; text is as printed, an unprinted field is empty.

| Reference | Slice | Classes |
|---|---|---|
| `reference/imf-ft-1.csv` | whole plan (one group), Mon-Fri | 15 |
| `reference/wilit-1gc01.csv` | date columns 2026-10-16 and 2026-10-17 | 8 |
| `reference/arch-st1-sem1.csv` | Wednesday, all columns | 12 |
| `reference/arch-ak-sem5.csv` | Monday and Tuesday | 13 |

`kind` mapping: W / WYKŁAD = `lecture`, Ć / Ćw = `exercise`, C (WILiT) = `exercise`, L = `lab`, P (WILiT) and STUDIO PROJEKTOWE = `project`. A kind that is not printed in the cell is `other`.

### Ambiguities

- IMF: "W 30h Ćw 15h" (Procesy chemiczne) and "W 15h / Cw 15h" (Opracowanie danych) are one block with two kinds; read as `lecture`.
- IMF: "Wstęp do pr." K01/K02, "Technologia informacyjna" K01/K02 and "Język angielski" print no kind; read as `other`. Subject "Wstęp do pr." is an abbreviation as printed.
- IMF: the K01 and K02 cells on Friday 10:30-12:00 are two classes.
- WILiT: the cell prints only the subject code, group and room, so `subject` is the code (MAT, GLG, RTC). Kind comes from the group code (gc = C, gl = L, gp = P) and the legend. MAT lecturer is the legend's only C lecturer; GLG and RTC list several lecturers without saying which group each one teaches, so `lecturer` is empty there.
- WILiT: a room such as `C(CUP)` is printed as number plus building in brackets and kept as one string.
- Architecture PDF: "A4, SK" (code plus initials) has no legend in the file; it is kept whole in `lecturer`. Lecture rooms are W1/W2 as printed. "N grupy" counts are not stored. Studio blocks have the studio (P1..S3) as `group`. The two lectures per half of the width (W1/W2 halves) are listed as printed, without deciding which halves of the cohort attend which.
- Architecture PNG: `group` is the letter of "grupa A/B/C"; "pół roku" (half of the semester) is not stored, so the three Ekologia cells on Tuesday are three rows. The diagonally split Budownictwo cell (I and II połowa semestru, both s. 5, same lecturer) is one row.
- Architecture PNG: times are read from the 15-minute row labels; a block ends where its last row ends. The image is low resolution, so lecturer spellings (e.g. "Środulska - Wielgus", "Staniewska") are readings, not copies.
