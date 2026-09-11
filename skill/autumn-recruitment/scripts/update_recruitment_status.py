"""
秋招校招状态自动更新脚本
功能：批量搜索投递表中各家公司的 2027 届校招最新状态，更新到 CSV 中
用法：python update_recruitment_status.py <投递表.csv> [--max 数量] [--force]
"""

import csv
import sys
import json
import time
import os
import urllib.request
import urllib.parse
from datetime import datetime
from pathlib import Path


def search_company_status(company_name, year="2027"):
    """
    搜索某公司的校招状态
    返回: (status, detail, source_url)
      status: 未开始 / 即将开始 / 网申中 / 笔试阶段 / 面试阶段 / offer 发放 / 已结束 / 未知
      detail: 详细说明
      source_url: 信息来源链接
    """
    query = f"{company_name} {year}届校园招聘 秋招 开启时间"
    
    try:
        # 使用百度搜索（简单的 HTML 搜索）
        url = f"https://www.baidu.com/s?wd={urllib.parse.quote(query)}"
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
        }
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=10) as resp:
            html = resp.read().decode("utf-8", errors="ignore")
        
        # 简单提取搜索结果中的关键信息
        status_keywords = {
            "网申中": ["网申", "报名中", "招聘中", "正在招聘", "已开启", "进行中", "投递入口", "校园招聘"],
            "即将开始": ["即将开启", "即将开始", "敬请期待", "预计", "将于", "9月", "8月", "10月"],
            "笔试阶段": ["笔试", "在线测评", "测评通知"],
            "面试阶段": ["面试", "面试通知", "一面", "二面"],
            "offer 发放": ["offer", "录用", "签约"],
            "已结束": ["已结束", "已截止", "报名截止", "网申截止"],
            "未开始": ["暂未开始", "尚未开始", "未开启", "暂无"],
        }
        
        # 从摘要文本中判断状态
        text_lower = html.lower()
        
        # 简单规则匹配
        found_status = "未知"
        found_detail = ""
        
        # 优先匹配
        for status, keywords in status_keywords.items():
            for kw in keywords:
                if kw in html:
                    found_status = status
                    found_detail = f"搜索结果中发现关键词：{kw}"
                    break
            if found_status != "未知":
                break
        
        # 提取可能的时间信息
        time_info = ""
        for month in ["8月", "9月", "10月", "11月", "12月"]:
            if month in html and "截止" in html:
                time_info = f"网申截止约{month}"
                break
        
        if time_info:
            found_detail += f"，{time_info}"
        
        if not found_detail:
            found_detail = "需进一步到官网确认"
            
        return found_status, found_detail, url
        
    except Exception as e:
        return "未知", f"搜索失败: {str(e)}", ""


def update_csv(input_file, output_file=None, max_companies=None, force=False):
    """
    更新 CSV 中的校招状态
    force=True 时强制更新所有公司，否则只更新 3 天前的
    """
    if output_file is None:
        output_file = input_file
    
    # 读取 CSV
    rows = []
    fieldnames = []
    
    with open(input_file, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        fieldnames = reader.fieldnames.copy()
        rows = list(reader)
    
    # 确保有校招状态相关的列
    new_columns = ["校招状态", "状态详情", "最后更新时间"]
    for col in new_columns:
        if col not in fieldnames:
            fieldnames.append(col)
    
    today = datetime.now().strftime("%Y-%m-%d %H:%M")
    updated_count = 0
    total = len(rows)
    
    if max_companies:
        total = min(total, max_companies)
    
    print(f"📊 共 {len(rows)} 家公司，准备更新 {total} 家...")
    print(f"⏰ 更新时间：{today}\n")
    
    for i, row in enumerate(rows):
        if max_companies and i >= max_companies:
            break
            
        company = row.get("公司名称", "").strip()
        if not company:
            continue
            
        # 检查是否需要更新（3天内更新过的跳过，除非 force）
        last_update = row.get("最后更新时间", "")
        if not force and last_update:
            try:
                last_date = datetime.strptime(last_update.split(" ")[0], "%Y-%m-%d")
                days_diff = (datetime.now() - last_date).days
                if days_diff < 3:
                    print(f"⏭️  [{i+1}/{total}] {company} — 3天内已更新 ({last_update})，跳过")
                    continue
            except:
                pass
        
        print(f"🔍 [{i+1}/{total}] 正在搜索：{company}...", end=" ")
        
        status, detail, source = search_company_status(company)
        
        # 更新行数据
        row["校招状态"] = status
        row["状态详情"] = detail
        row["最后更新时间"] = today
        
        status_emoji = {
            "网申中": "🟢",
            "即将开始": "🟡",
            "笔试阶段": "🔵",
            "面试阶段": "🟣",
            "offer 发放": "🏆",
            "已结束": "⚫",
            "未开始": "⚪",
            "未知": "❓"
        }.get(status, "❓")
        
        print(f"{status_emoji} {status}")
        
        updated_count += 1
        
        # 礼貌性延迟，避免请求太快
        if i < total - 1:
            time.sleep(1.5)
    
    # 写回 CSV
    with open(output_file, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)
    
    # 统计
    status_counts = {}
    for row in rows:
        s = row.get("校招状态", "未知")
        status_counts[s] = status_counts.get(s, 0) + 1
    
    print(f"\n✅ 更新完成！共更新 {updated_count} 家")
    print(f"\n📈 状态统计：")
    for status, count in sorted(status_counts.items(), key=lambda x: -x[1]):
        emoji = {
            "网申中": "🟢", "即将开始": "🟡", "笔试阶段": "🔵",
            "面试阶段": "🟣", "offer 发放": "🏆", "已结束": "⚫",
            "未开始": "⚪", "未知": "❓"
        }.get(status, "❓")
        print(f"   {emoji} {status}: {count} 家")
    
    print(f"\n📄 结果已保存到：{output_file}")
    return updated_count


def main():
    if len(sys.argv) < 2:
        print("用法：python update_recruitment_status.py <投递表.csv> [选项]")
        print("选项：")
        print("  --max N     最多更新 N 家（默认全部）")
        print("  --force     强制更新所有（忽略3天限制）")
        print("  --output F  输出到指定文件（默认覆盖原文件）")
        sys.exit(1)
    
    input_file = sys.argv[1]
    if not os.path.exists(input_file):
        print(f"❌ 文件不存在：{input_file}")
        sys.exit(1)
    
    max_companies = None
    force = False
    output_file = None
    
    i = 2
    while i < len(sys.argv):
        if sys.argv[i] == "--max" and i + 1 < len(sys.argv):
            max_companies = int(sys.argv[i + 1])
            i += 2
        elif sys.argv[i] == "--force":
            force = True
            i += 1
        elif sys.argv[i] == "--output" and i + 1 < len(sys.argv):
            output_file = sys.argv[i + 1]
            i += 2
        else:
            i += 1
    
    update_csv(input_file, output_file, max_companies, force)


if __name__ == "__main__":
    main()
