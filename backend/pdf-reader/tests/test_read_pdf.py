import io
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))

import card_reader  # noqa: E402
import grid_reader  # noqa: E402
import read_pdf  # noqa: E402

FIXTURES = HERE / "fixtures"
IMF = FIXTURES / "imf-ft-1.pdf"
CARDS = FIXTURES / "inf-st-fkplaner.pdf"


def run_cli(*argv):
    out = io.StringIO()
    code = read_pdf.main([str(a) for a in argv], out)
    return code, json.loads(out.getvalue())


class ReadPdfTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)

    def test_imf_grid_gives_fifteen_classes_every_week_and_no_error(self):
        code, doc = run_cli(IMF, "--layout", "grid")
        self.assertEqual((code, doc["error"], doc["layout"], doc["warnings"]), (0, None, "grid", []))
        self.assertEqual(len(doc["classes"]), 15)
        self.assertEqual({(c["file"], c["page"], c["week"]) for c in doc["classes"]}, {("imf-ft-1.pdf", 1, None)})

    def test_class_fields_use_null_for_missing_group_room_and_lecturer(self):
        _, doc = run_cli(IMF, "--layout", "grid")
        lecture = next(c for c in doc["classes"] if c["subject"] == "Ekonomia")
        self.assertEqual(lecture, {"file": "imf-ft-1.pdf", "page": 1, "day": "mon", "start": "13:00", "end": "14:30", "subject": "Ekonomia", "kind": "lecture", "group": None, "room": "F110", "lecturer": "VSh", "week": None})

    def test_fk_planer_cards_give_eight_classes_with_the_week_a_marker_mapped(self):
        code, doc = run_cli(CARDS, "--layout", "cards")
        self.assertEqual((code, len(doc["classes"]), doc["warnings"]), (0, 8, []))
        self.assertEqual([(c["subject"], c["week"]) for c in doc["classes"] if c["week"]], [("Technologie obiektowe", "A")])
        self.assertEqual(sorted({c["page"] for c in doc["classes"]}), [1, 2])

    def test_several_card_files_are_concatenated_in_argument_order(self):
        first, second = self.tmp / "pon.pdf", self.tmp / "wt.pdf"
        shutil.copy(CARDS, first)
        shutil.copy(CARDS, second)
        _, doc = run_cli(first, second, "--layout", "cards")
        self.assertEqual([c["file"] for c in doc["classes"]], ["pon.pdf"] * 8 + ["wt.pdf"] * 8)

    def test_each_card_file_takes_its_day_from_its_own_heading(self):
        first, second = self.tmp / "pon.pdf", self.tmp / "wt.pdf"
        shutil.copy(CARDS, first)
        shutil.copy(CARDS, second)
        days = [[(1, "Poniedziałek"), (1, "08:00–09:30"), (1, "A — W"), (1, "X")], [(1, "Wtorek"), (1, "10:00–11:30"), (1, "B — W"), (1, "Y")]]
        with mock.patch.object(card_reader, "page_lines", side_effect=days):
            _, doc = run_cli(first, second, "--layout", "cards")
        self.assertEqual([(c["file"], c["day"]) for c in doc["classes"]], [("pon.pdf", "mon"), ("wt.pdf", "tue")])

    def test_week_markers_map_to_a_and_b_and_anything_else_to_every_week(self):
        warnings = []
        weeks = [read_pdf.week_of({"week": w, "page": 1}, warnings, "f.pdf") for w in ("Tydzień A", "Tydzień B", "")]
        self.assertEqual((weeks, warnings), (["A", "B", None], []))

    def test_unknown_week_marker_gives_every_week_and_a_warning(self):
        warnings = []
        week = read_pdf.week_of({"week": "Tydzień C", "page": 2}, warnings, "f.pdf")
        self.assertEqual((week, warnings), (None, [{"file": "f.pdf", "page": 2, "problem": "unknown-week-marker", "text": "Tydzień C"}]))

    def test_unplaced_card_line_becomes_a_warning_with_file_page_problem_and_text(self):
        lines = [(1, "Poniedziałek"), (1, "08:00–09:30"), (1, "A — W"), (1, "X"), (1, "ONLINE"), (2, "Zajęcia odwołane")]
        with mock.patch.object(card_reader, "page_lines", return_value=lines):
            code, doc = run_cli(CARDS, "--layout", "cards")
        self.assertEqual((code, len(doc["classes"])), (0, 1))
        self.assertEqual(doc["warnings"], [{"file": "inf-st-fkplaner.pdf", "page": 2, "problem": "unplaced-line", "text": "Zajęcia odwołane"}])

    def test_class_without_hours_is_dropped_with_a_warning(self):
        row = {"day": "mon", "start": "", "end": "", "subject": "Fizyka", "kind": "lecture", "group": "", "room": "", "lecturer": "", "page": 1, "text": "Fizyka W 30h"}
        with mock.patch.object(grid_reader, "read", return_value=([row], [])):
            code, doc = run_cli(IMF, "--layout", "grid")
        self.assertEqual((code, doc["classes"]), (0, []))
        self.assertEqual(doc["warnings"], [{"file": "imf-ft-1.pdf", "page": 1, "problem": "class-without-time", "text": "Fizyka W 30h"}])

    def test_grid_page_warning_gets_the_file_name(self):
        warning = {"page": 2, "problem": "unread-page", "text": "Legenda"}
        with mock.patch.object(grid_reader, "read", return_value=([], [warning])):
            _, doc = run_cli(IMF, "--layout", "grid")
        self.assertEqual(doc["warnings"], [{"file": "imf-ft-1.pdf", **warning}])

    def test_zero_classes_is_a_success_with_an_empty_list(self):
        with mock.patch.object(card_reader, "page_lines", return_value=[(1, "Poniedziałek")]):
            code, doc = run_cli(CARDS, "--layout", "cards")
        self.assertEqual((code, doc["error"], doc["classes"]), (0, None, []))

    def test_image_only_pdf_is_rejected_as_having_no_text_layer(self):
        scan = self.tmp / "scan.pdf"
        Image.new("RGB", (200, 100), "white").save(scan, "PDF")
        code, doc = run_cli(scan, "--layout", "grid")
        self.assertEqual((code, doc["error"]["code"], doc["error"]["file"], doc["classes"]), (1, "pdf-no-text-layer", "scan.pdf", []))

    def test_file_that_is_not_a_pdf_is_rejected_as_invalid_pdf(self):
        fake = self.tmp / "plan.pdf"
        fake.write_text("day,start\nmon,08:00\n", encoding="utf-8")
        code, doc = run_cli(fake, "--layout", "cards")
        self.assertEqual((code, doc["error"]["code"], doc["error"]["file"]), (1, "invalid-pdf", "plan.pdf"))

    def test_missing_file_is_rejected_as_invalid_pdf(self):
        code, doc = run_cli(self.tmp / "missing.pdf", "--layout", "grid")
        self.assertEqual((code, doc["error"]["code"]), (1, "invalid-pdf"))

    def test_card_print_read_as_grid_is_rejected_as_unknown_layout(self):
        code, doc = run_cli(CARDS, "--layout", "grid")
        self.assertEqual((code, doc["error"]["code"], doc["error"]["file"]), (1, "pdf-unknown-layout", "inf-st-fkplaner.pdf"))

    def test_grid_plan_read_as_cards_is_rejected_as_unknown_layout(self):
        code, doc = run_cli(IMF, "--layout", "cards")
        self.assertEqual((code, doc["error"]["code"]), (1, "pdf-unknown-layout"))

    def test_error_in_a_later_file_discards_classes_from_earlier_files(self):
        fake = self.tmp / "b.pdf"
        fake.write_bytes(b"not a pdf")
        code, doc = run_cli(CARDS, fake, "--layout", "cards")
        self.assertEqual((code, doc["error"]["file"], doc["classes"]), (1, "b.pdf", []))

    def test_unexpected_crash_exits_three_with_an_internal_error_document(self):
        with mock.patch.object(grid_reader, "read", side_effect=RuntimeError("boom")):
            code, doc = run_cli(IMF, "--layout", "grid")
        self.assertEqual((code, doc["error"]["code"], doc["error"]["detail"]), (3, "reader-internal-error", "RuntimeError: boom"))

    def test_grid_layout_with_two_files_is_a_usage_error(self):
        with mock.patch("sys.stderr", io.StringIO()), self.assertRaises(SystemExit) as caught:
            read_pdf.main([str(IMF), str(IMF), "--layout", "grid"], io.StringIO())
        self.assertEqual(caught.exception.code, 2)

    def test_cli_prints_one_valid_utf8_json_document_on_stdout(self):
        done = subprocess.run([sys.executable, str(ROOT / "read_pdf.py"), str(CARDS), "--layout", "cards"], capture_output=True, check=False)
        doc = json.loads(done.stdout.decode("utf-8"))
        self.assertEqual((done.returncode, len(doc["classes"])), (0, 8))
        self.assertIn("Czyżyny", doc["classes"][0]["room"])

    def test_cli_prints_the_error_document_on_stdout_and_exits_one(self):
        done = subprocess.run([sys.executable, str(ROOT / "read_pdf.py"), str(CARDS), "--layout", "grid"], capture_output=True, check=False)
        self.assertEqual((done.returncode, json.loads(done.stdout.decode("utf-8"))["error"]["code"]), (1, "pdf-unknown-layout"))


if __name__ == "__main__":
    unittest.main()
