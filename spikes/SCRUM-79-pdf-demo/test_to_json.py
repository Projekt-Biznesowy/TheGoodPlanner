import unittest
from datetime import datetime, timezone

from to_json import rows_to_structured_plan


def row(**overrides):
    base = {
        "day": "mon",
        "start": "08:00",
        "end": "09:30",
        "subject": "Analiza",
        "kind": "lecture",
        "group": "gw01",
        "room": "A101",
        "lecturer": "JKo",
    }
    base.update(overrides)
    return base


class RowsToStructuredPlanTest(unittest.TestCase):
    def build(self, rows, source="samples/imf-ft-1.pdf"):
        return rows_to_structured_plan(rows, source, datetime(2026, 12, 6, tzinfo=timezone.utc))

    def test_top_level_keys_match_structured_plan(self):
        plan = self.build([row()])
        self.assertEqual(set(plan), {"wydzial", "_meta"})
        self.assertEqual(set(plan["wydzial"]), {"nazwa", "oferty"})
        self.assertEqual(set(plan["_meta"]), {"sourceFile", "parsedAt", "totalZajecia", "formatDetected"})

    def test_offer_day_and_class_keys_match_structured_plan(self):
        oferta = self.build([row()])["wydzial"]["oferty"][0]
        self.assertEqual(
            set(oferta),
            {"id", "etykieta", "stopien", "semestr", "kierunek", "specjalnosc", "plan"},
        )
        dzien = oferta["plan"][0]
        self.assertEqual(set(dzien), {"dzien", "zajecia"})
        self.assertEqual(
            set(dzien["zajecia"][0]),
            {"przedmiot", "prowadzacy", "rodzaj", "grupa", "sala", "sposob", "godzina", "tydzien", "uwagi"},
        )
        self.assertEqual(set(dzien["zajecia"][0]["godzina"]), {"od", "do"})

    def test_whole_pdf_becomes_one_offer_named_after_the_file_stem(self):
        oferty = self.build([row(), row(day="tue")])["wydzial"]["oferty"]
        self.assertEqual(len(oferty), 1)
        self.assertEqual(oferty[0]["id"], "imf-ft-1")
        self.assertEqual(oferty[0]["etykieta"], "imf-ft-1")

    def test_offer_metadata_missing_from_csv_is_null(self):
        oferta = self.build([row()])["wydzial"]["oferty"][0]
        for key in ("stopien", "semestr", "kierunek", "specjalnosc"):
            self.assertIsNone(oferta[key])

    def test_class_fields_missing_from_csv_get_defaults(self):
        zajecia = self.build([row()])["wydzial"]["oferty"][0]["plan"][0]["zajecia"][0]
        self.assertEqual(zajecia["tydzien"], "co tydz.")
        self.assertIsNone(zajecia["uwagi"])
        self.assertEqual(zajecia["sposob"], "stacjonarnie")

    def test_empty_nullable_cells_become_null(self):
        zajecia = self.build([row(group="", room=" ", start="", end="")])["wydzial"]["oferty"][0]["plan"][0]["zajecia"][0]
        self.assertIsNone(zajecia["grupa"])
        self.assertIsNone(zajecia["sala"])
        self.assertEqual(zajecia["godzina"], {"od": None, "do": None})

    def test_empty_non_nullable_cells_stay_empty_strings(self):
        zajecia = self.build([row(subject="", lecturer="")])["wydzial"]["oferty"][0]["plan"][0]["zajecia"][0]
        self.assertEqual(zajecia["przedmiot"], "")
        self.assertEqual(zajecia["prowadzacy"], "")

    def test_class_values_are_copied_from_the_row(self):
        zajecia = self.build([row()])["wydzial"]["oferty"][0]["plan"][0]["zajecia"][0]
        self.assertEqual(zajecia["przedmiot"], "Analiza")
        self.assertEqual(zajecia["prowadzacy"], "JKo")
        self.assertEqual(zajecia["grupa"], "gw01")
        self.assertEqual(zajecia["sala"], "A101")
        self.assertEqual(zajecia["godzina"], {"od": "08:00", "do": "09:30"})

    def test_weekday_ids_use_the_xlsx_parser_day_names(self):
        plan = self.build([row(day=d) for d in ("mon", "tue", "wed", "thu", "fri")])
        days = [d["dzien"] for d in plan["wydzial"]["oferty"][0]["plan"]]
        self.assertEqual(days, ["poniedzialek", "wtorek", "sroda", "czwartek", "piatek"])

    def test_days_are_ordered_monday_to_friday_then_dates_ascending(self):
        rows = [row(day=d) for d in ("2026-10-12", "fri", "2026-10-05", "mon", "wed")]
        days = [d["dzien"] for d in self.build(rows)["wydzial"]["oferty"][0]["plan"]]
        self.assertEqual(days, ["poniedzialek", "sroda", "piatek", "2026-10-05", "2026-10-12"])

    def test_classes_of_the_same_day_are_grouped_in_csv_order(self):
        rows = [row(subject="A"), row(day="tue", subject="B"), row(subject="C")]
        plan = self.build(rows)["wydzial"]["oferty"][0]["plan"]
        self.assertEqual([z["przedmiot"] for z in plan[0]["zajecia"]], ["A", "C"])

    def test_total_zajecia_counts_every_row(self):
        rows = [row(), row(day="tue"), row(day="2026-10-05")]
        self.assertEqual(self.build(rows)["_meta"]["totalZajecia"], 3)

    def test_empty_csv_gives_empty_plan_and_zero_total(self):
        plan = self.build([])
        self.assertEqual(plan["wydzial"]["oferty"][0]["plan"], [])
        self.assertEqual(plan["_meta"]["totalZajecia"], 0)

    def test_kind_ids_map_to_inf_parser_single_letter_rodzaj_codes(self):
        kinds = {"lecture": "W", "exercise": "C", "lab": "L", "project": "P", "seminar": "S", "other": "?", "": "?"}
        for kind, rodzaj in kinds.items():
            with self.subTest(kind=kind):
                zajecia = self.build([row(kind=kind)])["wydzial"]["oferty"][0]["plan"][0]["zajecia"][0]
                self.assertEqual(zajecia["rodzaj"], rodzaj)

    def first_class(self, **overrides):
        return self.build([row(**overrides)])["wydzial"]["oferty"][0]["plan"][0]["zajecia"][0]

    def test_online_room_becomes_online_mode_with_null_room(self):
        for room in ("ONLINE", "online", " Online "):
            with self.subTest(room=room):
                zajecia = self.first_class(room=room)
                self.assertEqual(zajecia["sposob"], "online")
                self.assertIsNone(zajecia["sala"])

    def test_physical_room_keeps_stationary_mode(self):
        zajecia = self.first_class(room="F101")
        self.assertEqual(zajecia["sposob"], "stacjonarnie")
        self.assertEqual(zajecia["sala"], "F101")

    def test_room_prefix_s_dot_is_stripped_like_the_inf_parser(self):
        self.assertEqual(self.first_class(room="s. 152")["sala"], "152")

    def test_week_marker_is_kept_verbatim_as_tydzien(self):
        self.assertEqual(self.first_class(week="Tydzień A")["tydzien"], "Tydzień A")

    def test_missing_or_blank_week_means_every_week(self):
        self.assertEqual(self.first_class()["tydzien"], "co tydz.")
        self.assertEqual(self.first_class(week="  ")["tydzien"], "co tydz.")
        self.assertEqual(self.first_class(week=None)["tydzien"], "co tydz.")

    def test_group_is_copied_verbatim_without_year_prefix_changes(self):
        self.assertEqual(self.first_class(group="1Gk01")["grupa"], "1Gk01")

    def test_meta_marks_format_unknown_and_records_source_and_time(self):
        meta = self.build([row()])["_meta"]
        self.assertEqual(meta["formatDetected"], "unknown")
        self.assertEqual(meta["sourceFile"], "imf-ft-1.pdf")
        self.assertEqual(meta["parsedAt"], "2026-12-06T00:00:00.000Z")

    def test_parsed_at_defaults_to_current_utc_time_in_iso_format(self):
        parsed_at = rows_to_structured_plan([], "x.pdf")["_meta"]["parsedAt"]
        self.assertTrue(parsed_at.endswith("Z"))
        datetime.fromisoformat(parsed_at.replace("Z", "+00:00"))


if __name__ == "__main__":
    unittest.main()
