import sys
from pathlib import Path

import pdfplumber

MIN_CHARS_FOR_TEXT = 50
MIN_IMAGE_COVERAGE = 0.5


def image_coverage(page):
    page_area = page.width * page.height
    covered = sum(
        (min(img["x1"], page.width) - max(img["x0"], 0))
        * (min(img["bottom"], page.height) - max(img["top"], 0))
        for img in page.images
    )
    return min(covered / page_area, 1.0)


def classify_page(char_count, coverage):
    has_text = char_count >= MIN_CHARS_FOR_TEXT
    has_image = coverage >= MIN_IMAGE_COVERAGE
    if has_text and has_image:
        return "mixed"
    if has_text:
        return "text"
    if has_image:
        return "scan"
    return "empty"


def classify_pdf(path):
    with pdfplumber.open(path) as pdf:
        pages = [
            (len(page.chars), image_coverage(page)) for page in pdf.pages
        ]
    verdicts = {classify_page(chars, cov) for chars, cov in pages}
    verdict = verdicts.pop() if len(verdicts) == 1 else "mixed"
    return verdict, pages


def main(folder):
    pdfs = sorted(Path(folder).glob("*.pdf"))
    width = max((len(p.name) for p in pdfs), default=4)
    print(f"{'file':<{width}} {'verdict':<7} {'pages':>5} {'chars':>7} {'img cover':>9}")
    for path in pdfs:
        verdict, pages = classify_pdf(path)
        chars = sum(c for c, _ in pages)
        cover = max(cov for _, cov in pages)
        print(f"{path.name:<{width}} {verdict:<7} {len(pages):>5} {chars:>7} {cover:>9.0%}")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent / "samples")
