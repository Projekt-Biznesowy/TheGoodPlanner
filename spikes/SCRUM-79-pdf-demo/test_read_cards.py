import csv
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
        lines = card("11:00–12:30", "Metody — L", "Bar Olaf", f"{COHORT} · wybór W2", "s. L5 · Czyżyny")
        [row] = read_cards.parse_lines(lines)
        self.assertEqual(row["room"], "L5 · Czyżyny")
        self.assertEqual(row["group"], "wybór W2")

    def test_page_footer_and_print_date_are_chrome(self):
        self.assertTrue(read_cards.is_chrome("https://ii.pk.edu.pl/~fkruzel/plan-st/ 1/2"))
        self.assertTrue(read_cards.is_chrome("12/6/26, 8:32 PM FK Planer — plan stacjonarny"))
        self.assertFalse(read_cards.is_chrome("s. L1 · Czyżyny"))

    def test_polish_print_date_header_is_chrome(self):
        self.assertTrue(read_cards.is_chrome("6.12.2026, 20:32 FK Planer — plan stacjonarny"))

    def test_lines_in_the_page_margin_band_are_chrome_whatever_their_text(self):
        self.assertTrue(read_cards.in_margin({"top": 16, "bottom": 24}, 842))
        self.assertTrue(read_cards.in_margin({"top": 819, "bottom": 827}, 842))
        self.assertFalse(read_cards.in_margin({"top": 32, "bottom": 42}, 842))

    def test_card_line_inside_the_margin_band_is_kept(self):
        self.assertFalse(read_cards.is_page_chrome("s. L5 · Czyżyny", {"top": 16, "bottom": 24}, 842))
        self.assertTrue(read_cards.is_page_chrome("6.12.2026, 20:32 FK Planer", {"top": 16, "bottom": 24}, 842))

    def test_repeated_page_title_inside_the_margin_band_is_chrome_but_outside_it_is_kept(self):
        titles = {read_cards.title_of("12/6/26, 8:32 PM FK Planer — plan stacjonarny")}
        self.assertTrue(read_cards.is_page_chrome("FK Planer — plan stacjonarny", {"top": 16, "bottom": 24}, 842, titles))
        self.assertFalse(read_cards.is_page_chrome("FK Planer — plan stacjonarny", {"top": 300, "bottom": 310}, 842, titles))

    def test_real_pdf_pages_drop_browser_header_and_footer_but_keep_the_room_at_the_top_of_page_two(self):
        lines = read_cards.page_lines(SAMPLE)
        self.assertFalse([l for l in lines if "FK Planer — plan" in l or l.startswith("https://")])
        self.assertEqual(lines.count("s. L5 · Czyżyny"), 2)
        self.assertEqual(lines[0], "FK Planer plan stacjonarny")

    def test_subject_wrapped_over_two_lines_is_joined_and_not_taken_as_lecturer(self):
        [row] = read_cards.parse_lines(card("09:15–10:45", "Podstawy sieci", "komputerowych — L", "Swałdek Krzysztof", f"{COHORT} / GL4", "s. L1 · Czyżyny"))
        self.assertEqual(row["subject"], "Podstawy sieci komputerowych")
        self.assertEqual(row["kind"], "lab")
        self.assertEqual(row["lecturer"], "Swałdek Krzysztof")

    def test_unknown_private_use_separators_still_give_time_and_kind(self):
        [row] = read_cards.parse_lines(card("09\ue0a115\ue0a210\ue0a145", "Bazy danych \ue0a3 W", "Nowak Jan", COHORT, "ONLINE"))
        self.assertEqual((row["start"], row["end"]), ("09:15", "10:45"))
        self.assertEqual((row["subject"], row["kind"]), ("Bazy danych", "lecture"))

    def test_missing_year_line_still_keeps_the_group_and_the_lecturer(self):
        lines = ["PLAN ROCZNIKA / GRUPY", "Poniedziałek", "09:15–10:45", "Metody — L", "Bar Olaf", f"{COHORT} · wybór W2 / grupa obieralna 1", "s. L5 · Czyżyny", "15:15–16:45", "Sieci — W", "Białas Jerzy", COHORT, "ONLINE"]
        rows = read_cards.parse_lines(lines)
        self.assertEqual([r["group"] for r in rows], ["wybór W2 / grupa obieralna 1", ""])
        self.assertEqual([r["lecturer"] for r in rows], ["Bar Olaf", "Białas Jerzy"])

    def test_group_without_cohort_prefix_is_found_by_its_place_before_the_room(self):
        lines = ["Poniedziałek", "09:15–10:45", "Metody — L", "Bar Olaf", "GL4", "s. L5 · Czyżyny"]
        [row] = read_cards.parse_lines(lines)
        self.assertEqual((row["lecturer"], row["group"]), ("Bar Olaf", "GL4"))

    def test_week_marker_is_emitted_as_week_and_cards_without_it_get_empty_week(self):
        rows = read_cards.parse_lines(card("17:00–18:30", "Obiektowe — W", "Szuster Piotr", COHORT, "ONLINE", "Tydzień A", "18:45–20:15", "Metody — W", "Bereta Michał", COHORT, "ONLINE"))
        self.assertEqual([r["week"] for r in rows], ["Tydzień A", ""])

    def test_full_sample_matches_the_reference_row_by_row(self):
        with open(REFERENCE, encoding="utf-8", newline="") as f:
            expected = list(csv.DictReader(f))
        rows = [{k: r[k] for k in expected[0]} for r in read_cards.read(SAMPLE)]
        self.assertEqual(rows, expected)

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
