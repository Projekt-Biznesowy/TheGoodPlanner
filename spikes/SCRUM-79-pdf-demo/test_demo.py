import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

import demo

IMF_PDF = demo.SPIKE_40 / "samples" / "imf-ft-1.pdf"
FK_PDF = demo.HERE / "samples" / "inf-st-fkplaner.pdf"


def run(argv, out_dir):
    stdout, stderr = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(stdout), contextlib.redirect_stderr(stderr):
        code = demo.main(argv, out_dir=out_dir)
    return code, stdout.getvalue(), stderr.getvalue()


class DemoTest(unittest.TestCase):
    def test_unknown_layout_exits_with_code_one_and_lists_known_layouts(self):
        with tempfile.TemporaryDirectory() as tmp:
            code, _, err = run(["no-such-plan.pdf"], Path(tmp))
            self.assertEqual(code, 1)
            self.assertIn("imf-ft-1", err)
            self.assertEqual(list(Path(tmp).iterdir()), [])

    def test_imf_run_writes_csv_and_json_and_reports_full_accuracy(self):
        with tempfile.TemporaryDirectory() as tmp:
            code, out, _ = run([str(IMF_PDF)], Path(tmp))
            self.assertEqual(code, 0)
            self.assertTrue((Path(tmp) / "imf-ft-1.csv").exists())
            plan = json.loads((Path(tmp) / "imf-ft-1.json").read_text(encoding="utf-8"))
            self.assertEqual(plan["_meta"]["sourceFile"], "imf-ft-1.pdf")
            self.assertIn("Classes correct: 15/15", out)

    def test_explicit_reference_wins_over_default_folders(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(demo.find_reference("x", "given.csv", [tmp]), Path("given.csv"))

    def test_reference_lookup_takes_first_folder_that_has_the_stem(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            (Path(b) / "x.csv").write_text("", encoding="utf-8")
            self.assertEqual(demo.find_reference("x", None, [a, b]), Path(b) / "x.csv")
            (Path(a) / "x.csv").write_text("", encoding="utf-8")
            self.assertEqual(demo.find_reference("x", None, [a, b]), Path(a) / "x.csv")

    def test_missing_reference_skips_accuracy_and_exits_zero(self):
        with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryDirectory() as empty:
            demo.REFERENCE_DIRS, saved = (Path(empty),), demo.REFERENCE_DIRS
            try:
                code, out, _ = run([str(IMF_PDF)], Path(tmp))
            finally:
                demo.REFERENCE_DIRS = saved
            self.assertEqual(code, 0)
            self.assertIn("accuracy skipped", out)

    def test_fk_planer_run_reports_all_eight_classes_correct(self):
        with tempfile.TemporaryDirectory() as tmp:
            code, out, _ = run([str(FK_PDF)], Path(tmp))
            self.assertEqual(code, 0)
            self.assertIn("Classes correct: 8/8", out)
            header = (Path(tmp) / "inf-st-fkplaner.csv").read_text(encoding="utf-8").splitlines()[0]
            self.assertEqual(header, "day,start,end,subject,kind,group,room,lecturer")

    def test_layout_flag_picks_the_reader_whatever_the_file_name(self):
        with tempfile.TemporaryDirectory() as tmp:
            renamed = Path(tmp) / "monday.pdf"
            renamed.write_bytes(FK_PDF.read_bytes())
            code, out, _ = run([str(renamed), "--layout", "cards", "--reference", str(demo.HERE / "reference" / "inf-st-fkplaner.csv"), "--out", str(Path(tmp) / "out")], Path(tmp) / "unused")
            self.assertEqual(code, 0)
            self.assertIn("Classes correct: 8/8", out)
            self.assertTrue((Path(tmp) / "out" / "monday.json").exists())
            self.assertFalse((Path(tmp) / "unused").exists())

    def test_unknown_layout_flag_exits_with_code_one_and_lists_cards(self):
        with tempfile.TemporaryDirectory() as tmp:
            code, _, err = run([str(FK_PDF), "--layout", "nope"], Path(tmp))
            self.assertEqual(code, 1)
            self.assertIn("cards", err)

    def test_unreadable_file_exits_with_code_two_and_a_hint_without_traceback(self):
        with tempfile.TemporaryDirectory() as tmp:
            broken = Path(tmp) / "broken.pdf"
            broken.write_text("not a pdf", encoding="utf-8")
            code, _, err = run([str(broken), "--layout", "cards"], Path(tmp) / "out")
            self.assertEqual(code, 2)
            self.assertIn("Cannot read broken.pdf", err)
            self.assertIn("imf-ft-1.pdf", err)
            self.assertNotIn("Traceback", err)
            self.assertFalse((Path(tmp) / "out").exists())

    def test_reader_returning_no_rows_exits_with_code_two(self):
        with tempfile.TemporaryDirectory() as tmp:
            saved = demo.read_cards.read
            demo.read_cards.read = lambda path, cfg=None: []
            try:
                code, _, err = run([str(FK_PDF)], Path(tmp))
            finally:
                demo.read_cards.read = saved
            self.assertEqual(code, 2)
            self.assertIn("no classes found", err)


if __name__ == "__main__":
    unittest.main()
