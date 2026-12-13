#!/usr/bin/env python3
"""
简历 vs JD 关键词匹配检查工具
用法：python jd_match.py <简历文件> <JD文件>
输出：关键词覆盖率、匹配详情、缺失关键词建议
"""

import sys
import re
from pathlib import Path


def _contains_keyword(text, keyword):
    """英文词以 ASCII 单词为界，允许紧邻汉字，如「熟悉Go语言」。"""
    if not keyword:
        return False
    if not keyword.isascii():
        return keyword in text
    pattern = re.escape(keyword).replace(r"\ ", r"\s+")
    return re.search(rf"(?<!\w){pattern}(?!\w)", text, re.ASCII | re.IGNORECASE) is not None


def extract_keywords(jd_text):
    """从 JD 中提取核心能力关键词"""
    # 常见岗位能力关键词库（按方向分类）
    keyword_categories = {
        "财务/会计": [
            "账务处理", "会计核算", "成本核算", "财务报表", "纳税申报",
            "税务", "审计", "财务管理", "财务分析", "预算管理",
            "金蝶", "用友", "SAP", "ERP", "Excel", "数据透视表",
            "应收账款", "应付账款", "往来对账", "凭证", "记账",
            "费用审核", "工资核算", "社保", "资产管理", "台账",
            "初级会计", "中级会计", "CPA", "注册会计师", "智能财税"
        ],
        "产品经理": [
            "需求分析", "产品设计", "PRD", "原型", "Axure", "用户调研",
            "数据分析", "项目管理", "迭代", "用户体验", "UX",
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
            "面试", "人才盘点", "胜任力", "任职资格", "EHR"
        ],
        "通用/软技能": [
            "沟通协调", "团队协作", "责任心", "细心严谨", "抗压能力",
            "学习能力", "执行力", "逻辑思维", "解决问题", "项目管理",
            "领导力", "组织能力", "文字表达", "英语", "普通话"
        ]
    }

    # 只统计前两个方向在 JD 中实际出现的词，共用关键词只计一次。
    hits = {
        cat: [kw for kw in keywords if _contains_keyword(jd_text, kw)]
        for cat, keywords in keyword_categories.items()
    }
    top = sorted(hits, key=lambda cat: len(hits[cat]), reverse=True)[:2]
    top_cats = [(cat, len(hits[cat])) for cat in top]
    jd_keywords = dict.fromkeys(kw for cat in top for kw in hits[cat])
    return list(jd_keywords), top_cats


def match_resume(resume_text, keywords):
    """检查简历中包含多少关键词"""
    matched = []
    missing = []

    for kw in keywords:
        if _contains_keyword(resume_text, kw):
            matched.append(kw)
        else:
            missing.append(kw)

    return matched, missing


def main():
    if len(sys.argv) < 3:
        print("用法：python jd_match.py <简历文件> <JD文件>")
        print("示例：python jd_match.py resume.txt job_description.txt")
        sys.exit(1)

    resume_path = Path(sys.argv[1])
    jd_path = Path(sys.argv[2])

    if not resume_path.exists():
        print(f"错误：简历文件不存在 - {resume_path}")
        sys.exit(1)
    if not jd_path.exists():
        print(f"错误：JD 文件不存在 - {jd_path}")
        sys.exit(1)

    resume_text = resume_path.read_text(encoding="utf-8")
    jd_text = jd_path.read_text(encoding="utf-8")

    # 提取关键词
    keywords, top_cats = extract_keywords(jd_text)
    if not keywords:
        print("JD 中未识别到关键词，无法计算覆盖率。请检查岗位描述或手动核对要求。")
        return

    # 匹配
    matched, missing = match_resume(resume_text, keywords)

    # 计算覆盖率
    total = len(keywords)
    coverage = len(matched) / total * 100

    # 输出结果
    print("=" * 60)
    print("  简历 vs JD 关键词匹配报告")
    print("=" * 60)
    print()

    print(f"目标方向（按 JD 命中推断）：{', '.join(cat for cat, _ in top_cats if _ > 0)}")
    print(f"关键词总数：{total}")
    print(f"已匹配：{len(matched)}")
    print(f"缺失：{len(missing)}")
    print(f"覆盖率：{coverage:.1f}%")
    print()

    # 评级
    if coverage >= 80:
        grade = "🌟 优秀"
        advice = "关键词覆盖率很高，继续保持！可以再优化表达方式，让匹配更自然。"
    elif coverage >= 60:
        grade = "✅ 良好"
        advice = "覆盖率还不错，建议补充一些缺失的关键词，提升匹配度。"
    elif coverage >= 40:
        grade = "⚠️ 一般"
        advice = "覆盖率偏低，建议对照缺失关键词，在简历中自然地融入相关经历和技能。"
    else:
        grade = "🚨 偏低"
        advice = "覆盖率较低，需要认真对照 JD 调整简历，突出相关经历和能力。"

    print(f"评级：{grade}")
    print(f"建议：{advice}")
    print()

    print("-" * 60)
    print("  已匹配关键词")
    print("-" * 60)
    for kw in sorted(matched):
        print(f"  ✅ {kw}")
    print()

    print("-" * 60)
    print("  缺失关键词（建议补充）")
    print("-" * 60)
    for kw in sorted(missing):
        print(f"  ❌ {kw}")
    print()

    print("=" * 60)
    print("  优化建议")
    print("=" * 60)
    print()
    print("1. 不要机械堆砌关键词，要自然地融入经历描述中")
    print("2. 每个关键词最好有一段真实经历对应，用 STAR 法则展开")
    print("3. 简历顶部的求职意向和技能栏是关键词高频出现的好位置")
    print("4. 如果某些关键词你确实不会，不要硬写，可以用相关能力替代")
    print("5. 改完后再跑一次本脚本检查覆盖率变化")
    print()


if __name__ == "__main__":
    main()
