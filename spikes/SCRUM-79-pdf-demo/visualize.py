import argparse
import sys
from pathlib import Path

import pdfplumber

HERE = Path(__file__).resolve().parent
OUTPUT_DIR = HERE / "output" / "visual"

WORD_FILL = (0, 90, 255, 40)
WORD_STROKE = (0, 90, 255, 220)
RECT_FILL = (255, 140, 0, 30)
RECT_STROKE = (255, 140, 0, 220)
LINE_STROKE = (220, 0, 0, 230)


def render(pdf_path, out_dir, resolution=150, x_tolerance=3):
    out_dir.mkdir(parents=True, exist_ok=True)
    written = []
    with pdfplumber.open(pdf_path) as pdf:
        for number, page in enumerate(pdf.pages, start=1):
            prefix = f"{Path(pdf_path).stem}-p{number}"

            words = page.extract_words(x_tolerance=x_tolerance)
            image = page.to_image(resolution=resolution)
            image.draw_rects(words, fill=WORD_FILL, stroke=WORD_STROKE)
            words_png = out_dir / f"{prefix}-words.png"
            image.save(words_png)

            image = page.to_image(resolution=resolution)
            image.draw_rects(page.rects, fill=RECT_FILL, stroke=RECT_STROKE, stroke_width=2)
            image.draw_lines(page.lines, stroke=LINE_STROKE, stroke_width=2)
            shapes_png = out_dir / f"{prefix}-shapes.png"
            image.save(shapes_png)

            written.append((number, len(page.chars), len(words), len(page.rects), len(page.lines), words_png, shapes_png))
    return written


def main(argv=None):
    parser = argparse.ArgumentParser(description="Draw what pdfplumber sees: word boxes and drawn shapes.")
    parser.add_argument("pdf")
    parser.add_argument("--out", type=Path, default=OUTPUT_DIR)
    parser.add_argument("--resolution", type=int, default=150)
    args = parser.parse_args(argv)

    for number, chars, words, rects, lines, words_png, shapes_png in render(args.pdf, args.out, args.resolution):
        print(f"page {number}: {chars} chars -> {words} words, {rects} rects, {lines} lines")
        print(f"  {words_png}")
        print(f"  {shapes_png}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
