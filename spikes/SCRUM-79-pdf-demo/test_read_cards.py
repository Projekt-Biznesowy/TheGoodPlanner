import unittest
from pathlib import Path

import read_cards

HERE = Path(__file__).resolve().parent
SAMPLE = HERE / "samples" / "inf-st-fkplaner.pdf"
REFERENCE = HERE / "reference" / "inf-st-fkplaner.csv"
COHORT = "I stopień stac sem. 5"


def card(*lines):
    return ["PLAN ROCZNIKA / GRUPY", COHORT, "Poniedziałek", *lines]


class ReadCardsTest(unittest.TestCase):
    def test_private_use_glyphs_map_to_colon_and_dashes(self):
        self.assertEqual(read_cards.normalize("09151045"), "09:15–10:45")
        self.assertEqual(read_cards.normalize("Bazy  W"), "Bazy — W")

    def test_time_range_parses_to_zero_padded_start_and_end(self):
        self.assertEqual(read_cards.parse_time("9:15–10:45"), ("09:15", "10:45"))
        self.assertIsNone(read_cards.parse_time("Poniedziałek"))

    def test_card_split_over_a_page_break_keeps_its_room(self):
        lines = card("11:00–12:30", "Metody — L", "Bar Olaf", f"{COHORT} · wybór W2", "12/6/26, 8:32 PM FK Planer", "s. L5 · Czyżyny")
        lines = [l for l in lines if not read_cards.is_chrome(l)]
        [row] = read_cards.parse_lines(lines)
        self.assertEqual(row["room"], "L5 · Czyżyny")
        self.assertEqual(row["group"], "wybór W2")

    def test_page_footer_and_print_date_are_chrome(self):
        self.assertTrue(read_cards.is_chrome("https://ii.pk.edu.pl/~fkruzel/plan-st/ 1/2"))
        self.assertTrue(read_cards.is_chrome("12/6/26, 8:32 PM FK Planer — plan stacjonarny"))
        self.assertFalse(read_cards.is_chrome("s. L1 · Czyżyny"))

    def test_online_room_is_kept_as_online(self):
        [row] = read_cards.parse_lines(card("15:15–16:45", "Sieci — W", "Białas Jerzy", COHORT, "ONLINE"))
        self.assertEqual(row["room"], "ONLINE")

    def test_group_line_with_only_the_cohort_gives_an_empty_group(self):
        [row] = read_cards.parse_lines(card("15:15–16:45", "Sieci — W", "Białas Jerzy", COHORT, "ONLINE"))
        self.assertEqual(row["group"], "")
        self.assertEqual(row["lecturer"], "Białas Jerzy")

    def test_kind_letters_map_to_schema_kinds(self):
        rows = read_cards.parse_lines(card(
            "08:00–09:30", "A — Ć", "X", "10:00–11:30", "B — C", "X", "12:00–13:30", "D — P", "X", "14:00–15:30", "E — L", "X",
        ))
        self.assertEqual([r["kind"] for r in rows], ["exercise", "exercise", "project", "lab"])

    def test_week_marker_line_is_not_taken_as_lecturer(self):
        [row] = read_cards.parse_lines(card("17:00–18:30", "Obiektowe — W", "Szuster Piotr", f"{COHORT} · wybór W5", "ONLINE", "Tydzień A"))
        self.assertEqual(row["lecturer"], "Szuster Piotr")

    def test_day_heading_sets_the_day_of_following_cards(self):
        rows = read_cards.parse_lines(card("08:00–09:30", "A — W", "X", "Wtorek", "08:00–09:30", "B — W", "Y"))
        self.assertEqual([r["day"] for r in rows], ["mon", "tue"])

    def test_full_sample_yields_as_many_rows_as_the_reference(self):
        expected = len(REFERENCE.read_text(encoding="utf-8").strip().splitlines()) - 1
        self.assertEqual(len(read_cards.read(SAMPLE)), expected)


if __name__ == "__main__":
    unittest.main()
