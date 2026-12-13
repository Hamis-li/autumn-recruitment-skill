import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory


SCRIPTS = Path(__file__).resolve().parents[1] / "skill" / "autumn-recruitment" / "scripts"
sys.path.insert(0, str(SCRIPTS))
import jd_match


class JDMatchTests(unittest.TestCase):
    def test_coverage_checks_all_directions_once_and_canonicalizes_aliases(self):
        text = "社群运营、Golang、Go、K8s、Excel、地理信息系统、GeoPandas、沟通协调、SpringBoot"
        expected = ["社群运营", "Go", "Kubernetes", "Excel", "GIS", "GeoPandas", "沟通协调", "Spring Boot"]
        keywords, _ = jd_match.extract_keywords(text)
        self.assertCountEqual(keywords, expected)
        self.assertEqual(jd_match.match_resume(text, expected), (expected, []))
        self.assertEqual(jd_match.extract_keywords("ArcGIS、QGIS 和 PostgreSQL")[0],
                         ["ArcGIS", "QGIS", "PostgreSQL"])

    def test_required_preferred_alternatives_and_resume_line_numbers(self):
        job = "必备技能：\nＰｙｔｈｏｎ、SQL\n\n加分项：\nK8s、QGIS\nJava 或 Go\n不要求英语"
        resume = "使用Python做项目。\n不会SQL。\n部署 Kubernetes、QGIS，使用 MySQL。"
        rows = {r["word"]: r for r in jd_match.analyze_match(resume, job)}
        self.assertEqual(rows["Python"], {"word": "Python", "level": "必备",
                                           "jd": [2], "resume": [1], "check": []})
        self.assertEqual(rows["SQL"]["check"], [2])
        self.assertEqual(rows["SQL"]["resume"], [])
        for term in ["Kubernetes", "QGIS"]:
            self.assertEqual(rows[term]["level"], "优先")
            self.assertEqual(rows[term]["resume"], [3])
        for term in ["Java", "Go", "英语"]:
            self.assertEqual(rows[term]["level"], "待核对")

    def test_duplicates_mixed_context_and_web_term_consistency(self):
        row, = jd_match.analyze_match("不熟悉 Go\n用 Go、Golang 写工具", "Go 优先。Go\n必备 Go")
        self.assertEqual(row, {"word": "Go", "level": "必备", "jd": [1, 2],
                               "resume": [2], "check": [1]})
        source = (SCRIPTS.parent / "tracker" / "jd_terms.js").read_text(encoding="utf-8")
        self.assertEqual(source, jd_match.browser_terms())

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
                ("要求Go或Java", "覆盖率：—"),
                ("要求Django、Go，JavaScript优先", "必备词覆盖率：50.0%（1/2）"),
                ("暂无岗位描述", "未识别到关键词"),
            ]:
                with self.subTest(description=description):
                    job.write_text(description, encoding="utf-8")
                    result = subprocess.run(
                        [sys.executable, "-X", "utf8", SCRIPTS / "jd_match.py", resume, job],
                        capture_output=True, encoding="utf-8", check=True,
                    )
                    self.assertIn(expected, result.stdout)
                    self.assertNotIn("使用Django和JavaScript", result.stdout)
                    self.assertNotIn("评级", result.stdout)
                    if description == "暂无岗位描述":
                        self.assertNotIn("评级：", result.stdout)
