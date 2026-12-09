import csv
import sys
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import grid_reader  # noqa: E402
from reader_error import UNKNOWN_LAYOUT, ReaderError  # noqa: E402

FIXTURES = HERE / "fixtures"


class GridReaderTest(unittest.TestCase):
    def test_imf_sample_matches_all_fifteen_reference_classes(self):
        with open(FIXTURES / "imf-ft-1.csv", encoding="utf-8", newline="") as f:
            expected = sorted(tuple(r.values()) for r in csv.DictReader(f))
        rows, warnings = grid_reader.read(FIXTURES / "imf-ft-1.pdf", "imf-ft-1.pdf")
        self.assertEqual(warnings, [])
        self.assertEqual(sorted(tuple(r[k] for k in grid_reader.FIELDS) for r in rows), expected)
        self.assertEqual(len(rows), 15)

    def test_every_imf_class_is_on_page_one(self):
        rows, _ = grid_reader.read(FIXTURES / "imf-ft-1.pdf", "imf-ft-1.pdf")
        self.assertEqual({r["page"] for r in rows}, {1})

    def test_card_print_read_as_grid_is_an_unknown_layout(self):
        with self.assertRaises(ReaderError) as caught:
            grid_reader.read(FIXTURES / "inf-st-fkplaner.pdf", "inf-st-fkplaner.pdf")
        self.assertEqual((caught.exception.code, caught.exception.file), (UNKNOWN_LAYOUT, "inf-st-fkplaner.pdf"))

    def test_time_range_inside_a_cell_wins_over_the_hour_labels(self):
        row = grid_reader.parse_cell("Wstęp do pr. 14.45-15.30 W 15h F112 ASz")
        self.assertEqual((row["start"], row["end"], row["kind"], row["room"], row["lecturer"]), ("14:45", "15:30", "lecture", "F112", "ASz"))

    def test_k_group_cell_is_a_computer_lab(self):
        row = grid_reader.parse_cell("Wstęp do pr. K01 F112 ASz")
        self.assertEqual((row["kind"], row["group"]), ("lab", "K01"))

    def test_subject_words_starting_like_a_day_name_are_not_day_headings(self):
        self.assertEqual([grid_reader.day_id(w) for w in ("Pierścienie", "Piotr", "Wtorkowy", "Środowisko")], [None] * 4)

    def test_full_day_names_are_day_headings(self):
        self.assertEqual([grid_reader.day_id(w) for w in ("Poniedziałek", "wtorek", "Środa", "Czwartek", "Piątek")], ["mon", "tue", "wed", "thu", "fri"])

    def test_language_course_without_a_kind_marker_is_a_language_class(self):
        row = grid_reader.parse_cell("Język angielski F206 ZMa")
        self.assertEqual((row["subject"], row["kind"]), ("Język angielski", "language"))

    def test_every_page_with_a_grid_is_read(self):
        pages = [FakePage(1, True), FakePage(2, True)]
        read_page = lambda page, file_name: [{"page": page.page_number}]
        with mock.patch.object(grid_reader.pdfplumber, "open", return_value=FakePdf(pages)), mock.patch.object(grid_reader, "read_page", side_effect=read_page):
            rows, warnings = grid_reader.read("x.pdf", "x.pdf")
        self.assertEqual(([r["page"] for r in rows], warnings), ([1, 2], []))

    def test_later_page_with_text_but_no_grid_becomes_a_warning(self):
        pages = [FakePage(1, True), FakePage(2, True, "Legenda sal\nF112"), FakePage(3, False)]
        def read_page(page, file_name):
            if page.page_number > 1:
                raise ReaderError(UNKNOWN_LAYOUT, file_name, "no grid")
            return [{"page": 1}]
        with mock.patch.object(grid_reader.pdfplumber, "open", return_value=FakePdf(pages)), mock.patch.object(grid_reader, "read_page", side_effect=read_page):
            rows, warnings = grid_reader.read("x.pdf", "x.pdf")
        self.assertEqual(len(rows), 1)
        self.assertEqual(warnings, [{"page": 2, "problem": "unread-page", "text": "Legenda sal"}])

    def test_first_page_without_a_grid_is_still_an_unknown_layout(self):
        def read_page(page, file_name):
            raise ReaderError(UNKNOWN_LAYOUT, file_name, "no grid")
        with mock.patch.object(grid_reader.pdfplumber, "open", return_value=FakePdf([FakePage(1, True)])), mock.patch.object(grid_reader, "read_page", side_effect=read_page):
            with self.assertRaises(ReaderError):
                grid_reader.read("x.pdf", "x.pdf")


class FakePage:
    def __init__(self, page_number, has_text, text=""):
        self.page_number = page_number
        self.chars = [object()] if has_text else []
        self.text = text

    def extract_text(self):
        return self.text


class FakePdf:
    def __init__(self, pages):
        self.pages = pages

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


if __name__ == "__main__":
    unittest.main()
