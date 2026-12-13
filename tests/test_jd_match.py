import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory


SCRIPTS = Path(__file__).resolve().parents[1] / "skill" / "autumn-recruitment" / "scripts"
sys.path.insert(0, str(SCRIPTS))
import jd_match


class JDMatchTests(unittest.TestCase):
    def test_embedded_terms_do_not_count_in_either_input(self):
        text = "精通Django、MongoDB、JavaScript、MySQL和Linux"
        keywords, categories = jd_match.extract_keywords(text)
        self.assertCountEqual(keywords, ["Django", "MongoDB", "JavaScript", "MySQL", "Linux"])
        self.assertEqual(categories[0], ("技术开发", 5))
        self.assertEqual(categories[1][1], 0)
        embedded = ["Go", "OD", "Java", "SQL", "UX"]
        self.assertEqual(jd_match.match_resume(text, embedded), ([], embedded))

    def test_chinese_neighbors_spacing_and_case(self):
        text = "掌握gO语言、JAVA/sql及Spring  Boot，具备数据库经验"
        expected = ["Go", "Java", "SQL", "Spring Boot", "数据库"]
        self.assertCountEqual(jd_match.extract_keywords(text)[0], expected)
        self.assertEqual(jd_match.match_resume(text, expected), (expected, []))
        self.assertEqual(jd_match.match_resume("go_test xGO GO2", ["Go"]), ([], ["Go"]))

    def test_short_descriptions_only_count_explicit_terms_once(self):
        self.assertEqual(jd_match.extract_keywords("熟悉Django")[0], ["Django"])
        self.assertEqual(jd_match.extract_keywords("参与项目管理，负责项目管理")[0], ["项目管理"])
        self.assertEqual(jd_match.extract_keywords("")[0], [])

    def test_cli_coverage(self):
        with TemporaryDirectory() as folder:
            resume = Path(folder) / "resume.txt"
            job = Path(folder) / "jd.txt"
            resume.write_text("使用Django和JavaScript", encoding="utf-8")
            for description, expected in [
                ("要求Go、Java和Django", "覆盖率：33.3%"),
                ("暂无岗位描述", "未识别到关键词"),
            ]:
                with self.subTest(description=description):
                    job.write_text(description, encoding="utf-8")
                    result = subprocess.run(
                        [sys.executable, "-X", "utf8", SCRIPTS / "jd_match.py", resume, job],
                        capture_output=True, encoding="utf-8", check=True,
                    )
                    self.assertIn(expected, result.stdout)
                    if description == "暂无岗位描述":
                        self.assertNotIn("评级：", result.stdout)
