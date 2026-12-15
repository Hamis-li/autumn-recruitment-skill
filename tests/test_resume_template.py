"""Render only the synthetic template. Node.js and docx are optional dependencies."""

import shutil
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path
from xml.etree import ElementTree


SCRIPT = (Path(__file__).resolve().parents[1] / "skill" / "autumn-recruitment"
          / "assets" / "resume-themes" / "gold-minimal.js")


class ResumeTemplateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not shutil.which("node") or subprocess.run(
            ["node", "-e", "require.resolve('docx')"], cwd=SCRIPT.parent, capture_output=True
        ).returncode:
            raise unittest.SkipTest("Install Node.js and docx to render the Word sample")

    def test_example_needs_no_photo_or_personal_details(self):
        with tempfile.TemporaryDirectory() as directory:
            subprocess.run(["node", str(SCRIPT)], cwd=directory, check=True, capture_output=True)
            with zipfile.ZipFile(Path(directory) / "resume_gold_minimal.docx") as document:
                self.assertFalse(any(name.startswith("word/media/") for name in document.namelist()))
                root = ElementTree.fromstring(document.read("word/document.xml"))
                text = "".join(root.itertext())
            self.assertIn("示例同学", text)
            self.assertIn("请填写电话", text)
            self.assertNotRegex(text, r"@|1[3-9]\d{9}|政治面貌|民族|性别|出生|undefined")

    def test_invalid_photo_does_not_reveal_filename_or_write_output(self):
        script = """
          const { generateResume, data } = require(process.argv[1]);
          generateResume({ ...data, photo: "missing-private-example.jpg" }, "sample.docx")
            .catch(error => { console.error(error.message); process.exitCode = 1; });
        """
        with tempfile.TemporaryDirectory() as directory:
            result = subprocess.run(["node", "-e", script, str(SCRIPT)],
                                    cwd=directory, capture_output=True, encoding="utf-8")
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("无法读取证件照", result.stderr)
            self.assertNotIn("missing-private-example", result.stderr)
            self.assertFalse((Path(directory) / "sample.docx").exists())
