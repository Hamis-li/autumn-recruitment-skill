#!/usr/bin/env python3
"""简历和 JD 关键词核对。仅输出词表命中位置，不打印原文或估计录取概率。"""

import argparse
import json
import re
import unicodedata
from collections import defaultdict
from pathlib import Path


# 修改词表或提示语后运行 python jd_match.py --build-web-terms 更新离线网页。
KEYWORD_CATEGORIES = {
    "财务/会计": [
        "账务处理", "会计核算", "成本核算", "财务报表", "纳税申报",
        "税务", "审计", "财务管理", "财务分析", "预算管理",
        "金蝶", "用友", "SAP", "ERP", "Excel", "数据透视表",
        "应收账款", "应付账款", "往来对账", "凭证", "记账",
        "费用审核", "工资核算", "社保", "资产管理", "台账",
        "初级会计", "中级会计", "CPA", "智能财税"
    ],
    "产品经理": [
        "需求分析", "产品设计", "PRD", "原型", "Axure", "用户调研",
        "数据分析", "项目管理", "迭代", "用户体验",
        "竞品分析", "用户增长", "留存", "转化", "漏斗",
        "MVP", "敏捷", "Scrum", "KPI", "OKR"
    ],
    "运营": [
        "用户运营", "活动策划", "内容运营", "社群运营", "数据运营",
        "用户增长", "留存", "转化率", "拉新", "促活",
        "新媒体", "公众号", "小红书", "抖音", "短视频",
        "文案", "选题", "社群", "裂变", "私域"
    ],
    "技术开发": [
        "Java", "Python", "Go", "JavaScript", "TypeScript",
        "MySQL", "Redis", "MongoDB", "数据库", "SQL",
        "微服务", "分布式", "Spring Boot", "Django", "Flask",
        "React", "Vue", "前端", "后端", "算法",
        "Linux", "Git", "Docker", "Kubernetes", "性能优化"
    ],
    "人力资源": [
        "招聘", "培训", "绩效", "薪酬", "员工关系",
        "人才发展", "组织发展", "OD", "HRBP", "企业文化",
        "面试", "人才盘点", "胜任力", "EHR"
    ],
    "通用/软技能": [
        "沟通协调", "团队协作", "责任心", "细心严谨", "抗压能力",
        "学习能力", "执行力", "逻辑思维", "解决问题", "项目管理",
        "领导力", "组织能力", "文字表达", "英语", "普通话"
    ],
    "数据与空间分析": [
        "数据清洗", "数据可视化", "机器学习", "深度学习", "统计分析",
        "PostgreSQL", "Hadoop", "Spark", "Power BI", "Tableau", "Pandas",
        "GIS", "ArcGIS", "QGIS", "GeoPandas", "PostGIS", "遥感", "空间分析",
        "碳排放", "碳核算", "碳足迹", "环境监测"
    ],
}

ALIASES = {
    "Go": ["Golang"], "Kubernetes": ["K8s"], "Spring Boot": ["SpringBoot"],
    "JavaScript": ["JS"], "TypeScript": ["TS"], "PostgreSQL": ["Postgres"],
    "GIS": ["地理信息系统"], "CPA": ["注册会计师"], "用户体验": ["UX"],
}
RULES = {
    "conditional": r"无须|无需|不要求|不限|或|任选|任一|之一|择一|非必[备需须]",
    "preferred": r"优先|加分|更佳|最好|优选",
    "required": r"必须|必备|必需|硬性|需掌握|需熟悉|要求",
    "negative": r"未掌握|未接触|未使用|未学|不会|不熟|不懂|没有|未曾|从未|不了解|不具备|不擅长|尚未",
}
PRIORITIES = ["必备", "一般", "优先", "待核对"]


def _normalize(text):
    return unicodedata.normalize("NFKC", text).lower()


def _pattern(word):
    expr = re.escape(word).replace(r"\ ", r"\s+")
    return rf"(?<![a-z0-9_]){expr}(?![a-z0-9_])" if word.isascii() else expr


WORDS = {
    _normalize(term): word
    for terms in KEYWORD_CATEGORIES.values() for word in terms
    for term in [word, *ALIASES.get(word, [])]
}
TOKEN = re.compile("|".join(_pattern(word) for word in sorted(WORDS, key=len, reverse=True)))


def _terms(text):
    # 优先取完整长词，避免把社群运营再计作社群，把 MySQL 再计作 SQL。
    return dict.fromkeys(WORDS[" ".join(m[0].split())] for m in TOKEN.finditer(_normalize(text)))


def extract_keywords(jd_text):
    """保留前两个方向用于展示，覆盖率包含所有方向明确提到的词。"""
    terms = _terms(jd_text)
    counts = [(cat, sum(word in terms for word in words)) for cat, words in KEYWORD_CATEGORIES.items()]
    return list(terms), sorted(counts, key=lambda pair: pair[1], reverse=True)[:2]


def match_resume(resume_text, keywords):
    """兼容旧接口，也支持用户自定义的词。"""
    text = _normalize(resume_text)
    matched, missing = [], []
    for keyword in keywords:
        root = WORDS.get(_normalize(keyword), keyword)
        hit = any(word and re.search(_pattern(_normalize(word)), text)
                  for word in [root, *ALIASES.get(root, [])])
        (matched if hit else missing).append(keyword)
    return matched, missing


def _level(clause, default):
    for rule, level in (("conditional", "待核对"), ("preferred", "优先"), ("required", "必备")):
        if re.search(RULES[rule], clause):
            return level
    return default


def _mentions(text, job):
    mentions = defaultdict(list)
    heading = "一般"
    for line_no, line in enumerate(_normalize(text).split("\n"), 1):
        if not line.strip():
            heading = "一般"
            continue
        if line.rstrip().endswith(":"):
            heading = _level(line, "一般")
        for clause in re.split(r"[,;。!?]", line):
            if job:
                level = _level(clause, heading)
            else:
                level = "待核对" if re.search(RULES["negative"], clause) else "已提及"
            for word in _terms(clause):
                mentions[word].append((level, line_no))
    return mentions


def analyze_match(resume_text, jd_text):
    job, resume = _mentions(jd_text, True), _mentions(resume_text, False)
    rows = []
    for word, occurrences in job.items():
        level = min((label for label, _ in occurrences), key=PRIORITIES.index)
        evidence = resume[word]
        lines = sorted({n for label, n in evidence if label == "已提及"})
        uncertain = sorted({n for label, n in evidence if label == "待核对"})
        rows.append({
            "word": word, "level": level,
            "jd": sorted({n for _, n in occurrences}),
            "resume": lines, "check": uncertain,
        })
    rows.sort(key=lambda r: (PRIORITIES.index(r["level"]), bool(r["resume"])))
    return rows


def browser_terms():
    config = {"words": WORDS, "rules": RULES, "levels": PRIORITIES}
    return ("// Generated by scripts/jd_match.py --build-web-terms\nconst JD_TERMS = "
            + json.dumps(config, ensure_ascii=False, indent=2) + ";\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("resume", type=Path, nargs="?", help="UTF-8 简历文本")
    parser.add_argument("jd", type=Path, nargs="?", help="UTF-8 岗位描述")
    parser.add_argument("--build-web-terms", action="store_true", help="更新跟踪器的离线词表")
    args = parser.parse_args()
    if args.build_web_terms:
        target = Path(__file__).resolve().parents[1] / "tracker" / "jd_terms.js"
        target.write_bytes(browser_terms().encode("utf-8"))
        return
    if not args.resume or not args.jd:
        parser.error("请提供简历和岗位描述文件")
    try:
        resume, job = (path.read_text(encoding="utf-8-sig") for path in (args.resume, args.jd))
    except (OSError, UnicodeError) as exc:
        parser.error(f"请检查文件路径和 UTF-8 编码。{exc}")
    if not resume.strip() or not job.strip():
        parser.error("简历和岗位描述都需要有内容")
    rows = analyze_match(resume, job)
    if not rows:
        print("JD 中未识别到关键词，无法计算覆盖率。请手动核对岗位要求。")
        return

    _, categories = extract_keywords(job)
    print("简历与 JD 关键词核对")
    print("主要方向：" + "、".join(name for name, count in categories if count))
    for label, items in [("覆盖率", [r for r in rows if r["level"] != "待核对"]),
                         ("必备词覆盖率", [r for r in rows if r["level"] == "必备"])]:
        hits = sum(bool(r["resume"]) for r in items)
        value = f"{hits / len(items):.1%}（{hits}/{len(items)}）" if items else "—"
        print(f"{label}：{value}")
    print("可选、豁免等待核对要求不计入分母。仅有否定措辞的简历行不计为匹配。")
    for row in rows:
        evidence = "未见关键词" if not row["resume"] and not row["check"] else ""
        if row["resume"]:
            evidence += "简历第 " + "、".join(map(str, row["resume"])) + " 行"
        if row["check"]:
            evidence += " 请核对简历第 " + "、".join(map(str, row["check"])) + " 行措辞"
        jd = "、".join(map(str, row["jd"]))
        print(f"  {row['level']} · {row['word']} · JD 第 {jd} 行 · {evidence.strip()}")
    print("关键词只能帮助定位。请核对原始要求，并用真实经历说明具体贡献。")


if __name__ == "__main__":
    main()
