import csv
import sys
import unittest
from pathlib import Path

import pdfplumber

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import card_reader  # noqa: E402
from reader_error import UNKNOWN_LAYOUT, ReaderError  # noqa: E402

SAMPLE = HERE / "fixtures" / "inf-st-fkplaner.pdf"
REFERENCE = HERE / "fixtures" / "inf-st-fkplaner.csv"
COHORT = "I stopień stac sem. 5"


def on_page(*texts, page=1):
    return [(page, t) for t in texts]


def card(*lines):
    return on_page("PLAN ROCZNIKA / GRUPY", COHORT, "Poniedziałek", *lines)


def rows_of(lines):
    return card_reader.parse_lines(lines)[0]


class CardReaderTest(unittest.TestCase):
    def test_private_use_glyphs_map_to_colon_and_dashes(self):
        self.assertEqual(card_reader.normalize("09151045"), "09:15–10:45")
        self.assertEqual(card_reader.normalize("Bazy  W"), "Bazy — W")

    def test_time_range_parses_to_zero_padded_start_and_end(self):
        self.assertEqual(card_reader.parse_time("9:15–10:45"), ("09:15", "10:45"))
        self.assertIsNone(card_reader.parse_time("Poniedziałek"))

    def test_unknown_private_use_separators_still_give_time_and_kind(self):
        [row] = rows_of(card("09151045", "Bazy danych  W", "Nowak Jan", COHORT, "ONLINE"))
        self.assertEqual((row["start"], row["end"]), ("09:15", "10:45"))
        self.assertEqual((row["subject"], row["kind"]), ("Bazy danych", "lecture"))

    def test_page_footer_and_print_date_are_chrome(self):
        self.assertTrue(card_reader.is_chrome("https://ii.pk.edu.pl/~fkruzel/plan-st/ 1/2"))
        self.assertTrue(card_reader.is_chrome("6.12.2026, 20:32 FK Planer — plan stacjonarny"))
        self.assertFalse(card_reader.is_chrome("s. L1 · Czyżyny"))

    def test_card_split_over_a_page_break_keeps_its_room_and_the_page_of_its_time_line(self):
        lines = card("11:00–12:30", "Metody — L", "Bar Olaf") + on_page(f"{COHORT} · wybór W2", "s. L5 · Czyżyny", page=2)
        [row] = rows_of(lines)
        self.assertEqual((row["room"], row["group"], row["page"]), ("L5 · Czyżyny", "wybór W2", 1))

    def test_subject_wrapped_over_two_lines_is_joined_and_not_taken_as_lecturer(self):
        [row] = rows_of(card("09:15–10:45", "Podstawy sieci", "komputerowych — L", "Swałdek Krzysztof", f"{COHORT} / GL4", "s. L1 · Czyżyny"))
        self.assertEqual((row["subject"], row["kind"], row["lecturer"]), ("Podstawy sieci komputerowych", "lab", "Swałdek Krzysztof"))

    def test_group_without_cohort_prefix_is_found_by_its_place_before_the_room(self):
        [row] = rows_of(on_page("Poniedziałek", "09:15–10:45", "Metody — L", "Bar Olaf", "GL4", "s. L5 · Czyżyny"))
        self.assertEqual((row["lecturer"], row["group"]), ("Bar Olaf", "GL4"))

    def test_kind_letters_map_to_schema_kinds(self):
        rows = rows_of(card("08:00–09:30", "A — Ć", "X", "10:00–11:30", "B — C", "X", "12:00–13:30", "D — P", "X", "14:00–15:30", "E — L", "X"))
        self.assertEqual([r["kind"] for r in rows], ["exercise", "exercise", "project", "lab"])

    def test_week_marker_line_is_kept_as_week_and_not_taken_as_lecturer(self):
        rows = rows_of(card("17:00–18:30", "Obiektowe — W", "Szuster Piotr", COHORT, "ONLINE", "Tydzień A", "18:45–20:15", "Metody — W", "Bereta Michał", COHORT, "ONLINE"))
        self.assertEqual([(r["week"], r["lecturer"]) for r in rows], [("Tydzień A", "Szuster Piotr"), ("", "Bereta Michał")])

    def test_day_heading_sets_the_day_of_following_cards(self):
        rows = rows_of(card("08:00–09:30", "A — W", "X", "Wtorek", "08:00–09:30", "B — W", "Y"))
        self.assertEqual([r["day"] for r in rows], ["mon", "tue"])

    def test_line_the_reader_cannot_place_becomes_a_warning_with_its_page_and_text(self):
        rows, warnings = card_reader.parse_lines(card("15:15–16:45", "Sieci — W", "Białas Jerzy", COHORT, "ONLINE") + on_page("Zajęcia odwołane 12.11", page=2))
        self.assertEqual(rows[0]["lecturer"], "Białas Jerzy")
        self.assertEqual(warnings, [{"page": 2, "problem": "unplaced-line", "text": "Zajęcia odwołane 12.11"}])

    def test_card_before_any_day_heading_becomes_a_warning_instead_of_a_class(self):
        rows, warnings = card_reader.parse_lines(on_page("08:00–09:30", "A — W", "X", "Wtorek", "10:00–11:30", "B — W", "Y"))
        self.assertEqual([r["subject"] for r in rows], ["B"])
        self.assertEqual(warnings, [{"page": 1, "problem": "card-without-day", "text": "08:00–09:30"}])

    def test_real_pdf_pages_drop_browser_header_and_footer_but_keep_the_room_at_the_top_of_page_two(self):
        with pdfplumber.open(SAMPLE) as pdf:
            lines = card_reader.page_lines(pdf)
        texts = [t for _, t in lines]
        self.assertFalse([t for t in texts if "FK Planer — plan" in t or t.startswith("https://")])
        self.assertIn((2, "s. L5 · Czyżyny"), lines)

    def test_full_sample_matches_the_eight_reference_classes_row_by_row(self):
        with open(REFERENCE, encoding="utf-8", newline="") as f:
            expected = list(csv.DictReader(f))
        rows, warnings = card_reader.read(SAMPLE, SAMPLE.name)
        self.assertEqual([{k: r[k] for k in expected[0]} for r in rows], expected)
        self.assertEqual((len(rows), warnings), (8, []))

    def test_full_sample_keeps_its_one_week_a_marker(self):
        rows, _ = card_reader.read(SAMPLE, SAMPLE.name)
        self.assertEqual([(r["subject"], r["week"]) for r in rows if r["week"]], [("Technologie obiektowe", "Tydzień A")])

    def test_grid_plan_read_as_cards_is_an_unknown_layout(self):
        imf = HERE / "fixtures" / "imf-ft-1.pdf"
        with self.assertRaises(ReaderError) as caught:
            card_reader.read(imf, imf.name)
        self.assertEqual(caught.exception.code, UNKNOWN_LAYOUT)


if __name__ == "__main__":
    unittest.main()
