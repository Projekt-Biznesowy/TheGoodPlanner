import tempfile
import unittest
from pathlib import Path

import visualize

HERE = Path(__file__).resolve().parent
IMF = HERE.parent / "SCRUM-40-ocr" / "samples" / "imf-ft-1.pdf"
FK_PLANER = HERE / "samples" / "inf-st-fkplaner.pdf"


class VisualizeTest(unittest.TestCase):
    def test_writes_a_words_and_a_shapes_image_for_every_page(self):
        with tempfile.TemporaryDirectory() as tmp:
            written = visualize.render(FK_PLANER, Path(tmp), resolution=50)
            self.assertEqual([entry[0] for entry in written], [1, 2])
            for entry in written:
                self.assertTrue(entry[5].is_file())
                self.assertTrue(entry[6].is_file())

    def test_reports_fewer_words_than_chars_because_chars_are_grouped(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, chars, words, rects, lines, _, _ = visualize.render(IMF, Path(tmp), resolution=50)[0]
            self.assertGreater(chars, words)
            self.assertGreater(words, 0)
            self.assertGreater(rects + lines, 0)

    def test_main_prints_page_summary_and_returns_zero(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(visualize.main([str(IMF), "--out", tmp, "--resolution", "50"]), 0)


if __name__ == "__main__":
    unittest.main()
