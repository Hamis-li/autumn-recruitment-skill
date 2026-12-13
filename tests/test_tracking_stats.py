import json
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory


SKILL = Path(__file__).resolve().parents[1] / "skill" / "autumn-recruitment"
sys.path.insert(0, str(SKILL / "scripts"))
import tracking_stats as stats


class TrackingStatsTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)

    def load(self, text):
        path = self.folder / "applications.csv"
        path.write_text(text, encoding="utf-8-sig")
        return stats.load_records(path)

    def test_web_export_and_html(self):
        rows = self.load(
            '公司,岗位,类型,状态,投递日期,面试进展,地点,投递入口,备注\n'
            '"甲,乙","研发","全职","待投递","2026-09-01","","","",""\n'
            '丙,研发,实习,已投递,2026-09-02,,,,\n'
            '丁,产品,校招,面试中,2026-09-03,,,,"第一行\n第二行"\n'
            '戊,研发,校招,Offer,2026-09-04,,,,\n'
        )
        self.assertEqual(rows[0]["_company"], "甲,乙")
        self.assertEqual(rows[0]["_position"], "研发")
        data = stats.analyze(rows)
        self.assertEqual(data["rejected"], 0)
        self.assertEqual(data["monthly"], {"2026-09": 3})
        self.assertEqual([s["count"] for s in data["funnel"]], [4, 3, 2, 2, 1, 1])
        self.assertEqual(data["funnel"][1]["rate_prev"], 75)
        self.assertEqual(data["funnel"][-1]["rate_top"], 25)

        report = stats.generate_html(data, self.folder / "report.html").read_text(encoding="utf-8")
        stages = report.split("const funnelData = ")[1].split(";", 1)[0]
        self.assertEqual(json.loads(stages), data["funnel"])

    def test_template_and_legacy_headers(self):
        self.assertEqual(stats.load_records(SKILL / "assets" / "tracking-template.csv"), [])
        for header in ("公司名称,岗位名称,当前状态", " 企业名称 ,岗位方向,当前状态"):
            with self.subTest(header=header):
                rows = self.load(header + "\n甲,产品,已投递\n乙,研发\n")
                self.assertEqual([row["_status"] for row in rows], ["已投递", "待投递"])
                self.assertEqual(stats.analyze(rows)["applied"], 1)

    def test_detailed_stages_and_closed_records(self):
        statuses = ["笔试中", "二面挂", "HR面挂", "已接Offer", "综合评估中", "已结束", "自定义"]
        rows = self.load("公司,状态\n" + "".join(f"甲,{s}\n" for s in statuses))
        data = stats.analyze(rows)
        self.assertEqual([s["count"] for s in data["funnel"]], [7, 6, 4, 3, 2, 1])
        self.assertEqual(data["rejected"], 2)
        self.assertEqual(data["group_counter"]["未分类"], 1)

    def test_empty_and_offer_only(self):
        for rows, expected in [([], 0), (self.load("公司,状态\n甲,Offer\n"), 100)]:
            for stage in stats.analyze(rows)["funnel"]:
                self.assertEqual(stage["rate_top"], expected)
                self.assertEqual(stage["rate_prev"], expected)

    def test_unrecognized_headers(self):
        with self.assertRaisesRegex(ValueError, "公司或岗位"):
            self.load("姓名,日期\n甲,2026-09-01\n")

    def test_snapshot_does_not_invent_interviews_rejections_or_years(self):
        rows = self.load("公司,状态,投递日期\n甲,Offer,09/01\n乙,放弃,2026-02-29\n丙,面试中,2026.09.01\n")
        data = stats.analyze(rows)
        self.assertEqual(data["current_interview"], 1)
        self.assertEqual(data["rejected"], 0)
        self.assertEqual(data["group_counter"]["已结束"], 1)
        self.assertEqual(data["missing_dates"], 2)
        self.assertEqual(data["monthly"], {"2026-09": 1})
        report = stats.generate_html(data, self.folder / "report.html").read_text(encoding="utf-8")
        self.assertIn("累计进度估算", report)
        self.assertIn("CSV 只有当前状态", report)
        self.assertNotIn("上一层转化率", report)


if __name__ == "__main__":
    unittest.main()
