import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

import demo

IMF_PDF = demo.SPIKE_40 / "samples" / "imf-ft-1.pdf"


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


if __name__ == "__main__":
    unittest.main()
