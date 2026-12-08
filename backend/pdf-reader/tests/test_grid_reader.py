import csv
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import grid_reader  # noqa: E402
from reader_error import UNKNOWN_LAYOUT, ReaderError  # noqa: E402

FIXTURES = HERE / "fixtures"


class GridReaderTest(unittest.TestCase):
    def test_imf_sample_matches_all_fifteen_reference_classes(self):
        with open(FIXTURES / "imf-ft-1.csv", encoding="utf-8", newline="") as f:
            expected = sorted(tuple(r.values()) for r in csv.DictReader(f))
        rows = grid_reader.read(FIXTURES / "imf-ft-1.pdf", "imf-ft-1.pdf")
        self.assertEqual(sorted(tuple(r[k] for k in grid_reader.FIELDS) for r in rows), expected)
        self.assertEqual(len(rows), 15)

    def test_every_imf_class_is_on_page_one(self):
        rows = grid_reader.read(FIXTURES / "imf-ft-1.pdf", "imf-ft-1.pdf")
        self.assertEqual({r["page"] for r in rows}, {1})

    def test_card_print_read_as_grid_is_an_unknown_layout(self):
        with self.assertRaises(ReaderError) as caught:
            grid_reader.read(FIXTURES / "inf-st-fkplaner.pdf", "inf-st-fkplaner.pdf")
        self.assertEqual((caught.exception.code, caught.exception.file), (UNKNOWN_LAYOUT, "inf-st-fkplaner.pdf"))

    def test_time_range_inside_a_cell_wins_over_the_hour_labels(self):
        row = grid_reader.parse_cell("Wstęp do pr. 14.45-15.30 W 15h F112 ASz")
        self.assertEqual((row["start"], row["end"], row["kind"], row["room"], row["lecturer"]), ("14:45", "15:30", "lecture", "F112", "ASz"))


if __name__ == "__main__":
    unittest.main()
