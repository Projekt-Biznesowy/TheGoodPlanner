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

```
.venv/Scripts/python ocr_tesseract.py      # samples/*.pdf and *.png -> output/tesseract/*.csv
.venv/Scripts/python -I score.py output/tesseract
```

`extract_pdf_text.py` rebuilds the grid from word positions and rules and writes the shared schema `day,start,end,subject,kind,group,room,lecturer`. `score.py` compares an output folder with `reference/` inside each reference slice; the PNG is `n/a (image)` for this tool.

`classify.py` prints, per PDF: verdict, pages, extractable characters, and the largest share of a page covered by images. A page is `text` with at least 50 extractable characters, `scan` when images cover at least half of it without text, `mixed` when both hold.

## Tesseract setup (Windows, SCRUM-40.4)

```
winget install --id UB-Mannheim.TesseractOCR -e
```

Installs Tesseract 5.4 to `C:\Program Files\Tesseract-OCR\tesseract.exe` (override with the `TESSERACT_CMD` environment variable). The installer ships only `eng` and `osd`. Polish needs `pol.traineddata`: download `pol.traineddata` and `eng.traineddata` from https://github.com/tesseract-ocr/tessdata_best (the slower, more accurate models) into `tessdata/` (gitignored); the script passes `--tessdata-dir` to it. Alternatively tick "Polish" under additional language data in the installer, or copy `pol.traineddata` into `C:\Program Files\Tesseract-OCR\tessdata` as administrator.

`ocr_tesseract.py` uses pixels only: PDF page 1 rendered at 300 dpi with pdfplumber, the PNG upscaled 3x with Pillow. Words come from `image_to_data` (`--psm 11`, `pol`); cells are rebuilt by grouping OCR lines that touch vertically, days come from header x, times from a linear fit through the time labels or from a printed range. It does not detect grid lines.

## Docling (SCRUM-40.8)

Docling 2.152.0 with its layout model and TableFormer (`ACCURATE` mode); OCR is on with `lang=["pl"]` (default engine RapidOCR). For PDFs Docling uses the text layer; the OCR matters only for the PNG. Separate venv, because it pulls torch (about 1.3 GB in the venv, CPU build). Python 3.13 had all wheels, so no older version was needed. `uv` is used to create it:

```
uv venv --python 3.13 .venv-docling
uv pip install --python .venv-docling/Scripts/python.exe -r requirements-docling.txt --index-strategy unsafe-best-match
HF_HUB_DISABLE_SYMLINKS_WARNING=1 PYTHONUTF8=1 .venv-docling/Scripts/python ocr_docling.py   # -> output/docling/*.csv
.venv/Scripts/python -I score.py output/docling
```

The first run downloads the layout model (164 MB) and TableFormer (342 MB) from Hugging Face into `~/.cache/huggingface`; RapidOCR models ship inside the pip package. No key needed. `ocr_docling.py` imports field parsing from `extract_pdf_text.py`, so the Docling venv also installs `pdfplumber`. PowerShell: set `$env:PYTHONUTF8 = "1"` and use `.venv-docling\Scripts\python`.

## PaddleOCR PP-Structure (SCRUM-40.9)

PaddleOCR 3.7.0 on `paddlepaddle` 3.3.1 (CPU), pipeline `TableRecognitionPipelineV2` (the table recognition pipeline of the PP-StructureV3 family): table cell detection (RT-DETR), table structure (SLANeXt, wired or wireless picked by a classifier) and OCR, returning HTML with `rowspan` and `colspan`. Settings: layout detection off (the whole page is treated as one table), document orientation and unwarping off, `text_recognition_model_name="latin_PP-OCRv5_mobile_rec"` (Latin script incl. Polish diacritics; there is no `lang="pl"` on this pipeline) and `enable_mkldnn=False` (with oneDNN on, CPU inference crashed with `ConvertPirAttribute2RuntimeAttribute not support`). Python 3.13 had all wheels. Input is pixels only: PDF page 1 rendered at 300 dpi with pdfplumber, the PNG as is (no upscaling). Separate venv (about 1 GB):

```
uv venv --python 3.13 .venv-paddle
uv pip install --python .venv-paddle/Scripts/python.exe -r requirements-paddle.txt
PYTHONUTF8=1 PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True .venv-paddle/Scripts/python ocr_paddle.py   # -> output/paddle/*.csv
.venv/Scripts/python -I score.py output/paddle
```

The first run downloads the models (about 970 MB in `~/.paddlex/official_models`: the two SLANeXt structure models 698 MB, the two cell detectors 248 MB, text detector 109 MB, small classifiers and the Latin recognizer). No key needed. `pdfplumber` is installed in this venv because `extract_pdf_text.py` imports it. PowerShell: set `$env:PYTHONUTF8 = "1"` and `$env:PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK = "True"`, use `.venv-paddle\Scripts\python`.

## Reproduce the results table (SCRUM-40.6)

After the setup above (venv, requirements, Tesseract and `tessdata/`), from `spikes/SCRUM-40-ocr/`. Git Bash:

```
PY=.venv/Scripts/python; $PY extract_pdf_text.py && $PY ocr_tesseract.py; PYTHONUTF8=1 .venv-docling/Scripts/python ocr_docling.py; PYTHONUTF8=1 PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True .venv-paddle/Scripts/python ocr_paddle.py; for d in pdf-text tesseract docling paddle; do echo "## $d"; $PY -I score.py output/$d --markdown; done
```

PowerShell:

```
$py = ".venv\Scripts\python"; & $py extract_pdf_text.py; & $py ocr_tesseract.py; $env:PYTHONUTF8 = "1"; & ".venv-docling\Scripts\python" ocr_docling.py; $env:PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK = "True"; & ".venv-paddle\Scripts\python" ocr_paddle.py; foreach ($d in "pdf-text","tesseract","docling","paddle") { "## $d"; & $py -I score.py "output/$d" --markdown }
```

Each row is `sample | classes correct/total | per-field hits | extra rows`. Takes about 25 s without Docling and about 1 minute more with Docling and about 3.5 minutes more with PaddleOCR (they need their venvs above). Results and their reading are in `results.md`.

## Question 1: text PDFs or scans?

Text PDFs. On 2026-11-24 every timetable PDF linked from the three faculties that publish PDFs was classified: 78 files (Architecture 14, Materials Engineering and Physics 12, Civil Engineering and Transport 52), all `text`, none `scan` or `mixed`. Polish letters extract correctly (no U+FFFD replacement characters in the samples).

- OCR is not needed for PDFs. Their open problem is rebuilding the grid from positioned text (SCRUM-40.3).
- Image input exists only as separate PNG files on the Architecture page (three semesters). Those need OCR (SCRUM-40.4).
- The only scanned PDF found on these pages is a faculty resolution, not a timetable.
- The layouts differ per faculty: weekday columns (IMF, Architecture) against date columns (WILiT part-time), and 15- or 30-minute rows.
