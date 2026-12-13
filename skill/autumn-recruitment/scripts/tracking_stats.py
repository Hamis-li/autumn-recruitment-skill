#!/usr/bin/env python3
"""
投递记录统计分析工具（升级版）
用法：python tracking_stats.py <投递记录CSV文件> [--html]

功能：
  - 两级状态系统（待投递 → 测评 → 面试 → offer / 挂）
  - 当前状态分布及六层累计进度估算
  - 投递效率分析（按周/月趋势）
  - 去重检查
  - HTML 可视化报告（--html 参数）
"""

import sys
import csv
import json
from pathlib import Path
from collections import Counter, defaultdict
from datetime import datetime, timedelta


# ============================================================================
# 两级状态系统定义
# ============================================================================

# 一级状态组
PRIMARY_GROUPS = ["待投递", "进行中", "未通过·挂", "Offer", "已结束", "未分类"]

# 二级状态 → 一级组映射
STATUS_TO_GROUP = {
    # 待投递
    "待投递": "待投递",
    "收藏": "待投递",
    # 模板和网页跟踪器使用的状态
    "已投递": "进行中",
    "笔试中": "进行中",
    "面试中": "进行中",
    "一面中": "进行中",
    "综合评估中": "进行中",
    "已结束": "已结束",
    # 进行中 - 测评阶段
    "待测评·笔试": "进行中",
    "测评中": "进行中",
    "已测评": "进行中",
    # 进行中 - 面试阶段
    "一面": "进行中",
    "二面": "进行中",
    "三面": "进行中",
    "HR面": "进行中",
    "终面": "进行中",
    # 未通过·挂（带原因）
    "简历挂": "未通过·挂",
    "测评挂": "未通过·挂",
    "笔试挂": "未通过·挂",
    "一面挂": "未通过·挂",
    "二面挂": "未通过·挂",
    "三面挂": "未通过·挂",
    "HR面挂": "未通过·挂",
    "终面挂": "未通过·挂",
    "放弃": "已结束",
    # Offer
    "Offer": "Offer",
    "已接Offer": "Offer",
    "Offer比较中": "Offer",
}

# 进度刻度（进行中组内排序用，数字越大越靠后）
PROGRESS_RANK = {
    "待投递": 0,
    "收藏": 0,
    "已投递": 0,
    "待测评·笔试": 1,
    "笔试中": 2,
    "测评中": 2,
    "已测评": 3,
    "面试中": 4,
    "一面中": 4,
    "一面": 4,
    "二面": 5,
    "三面": 6,
    "HR面": 7,
    "终面": 8,
    "Offer": 9,
    "已接Offer": 9,
    "Offer比较中": 9,
}


def get_group(status):
    """获取状态所属的一级组"""
    return STATUS_TO_GROUP.get(status, "未分类")


def get_rank(status):
    """获取状态的进度排序值"""
    return PROGRESS_RANK.get(status, -1)


# ============================================================================
# 数据加载
# ============================================================================

def load_records(csv_path):
    """兼容投递模板、旧表格及网页跟踪器导出的 CSV。"""
    company_keys = ("公司名称", "企业名称", "公司")
    position_keys = ("岗位名称", "岗位方向", "岗位")

    def field(row, keys):
        for key in keys:
            value = (row.get(key) or "").strip()
            if value:
                return value
        return ""

    records = []
    with open(csv_path, "r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames:
            reader.fieldnames = [name.strip() for name in reader.fieldnames]
            if not set(reader.fieldnames).intersection(company_keys + position_keys):
                raise ValueError("CSV 缺少公司或岗位列，请使用投递模板或跟踪器导出的 CSV")
        for row in reader:
            # 跳过空行
            company = field(row, company_keys)
            position = field(row, position_keys)
            if not company and not position:
                continue
            # 标准化字段名
            row["_company"] = company
            row["_position"] = position
            row["_status"] = field(row, ("当前状态", "状态")) or "待投递"
            row["_date"] = field(row, ("投递日期",))
            records.append(row)
    return records


# ============================================================================
# 数据分析
# ============================================================================

def analyze(records):
    """全面分析投递数据"""
    total = len(records)

    # --- 状态统计 ---
    status_counter = Counter()
    group_counter = Counter()
    for r in records:
        status = r["_status"]
        status_counter[status] += 1
        group_counter[get_group(status)] += 1

    # --- 漏斗分析 ---
    # 保留旧版累计进度口径供历史对照。CSV 不含状态变更，无法恢复真实的跨阶段转化。
    def count(*statuses):
        return sum(status_counter[s] for s in statuses)

    target = total
    applied = total - group_counter["待投递"] - group_counter["未分类"]
    offer = group_counter["Offer"]
    final_round = offer + count("HR面", "终面", "HR面挂", "终面挂")
    current_interview = count("一面", "二面", "三面", "一面中", "面试中", "HR面", "终面")
    interview = current_interview + offer + count("一面挂", "二面挂", "三面挂", "HR面挂", "终面挂")
    assessment = interview + count("待测评·笔试", "笔试中", "测评中", "已测评", "测评挂", "笔试挂")
    rejected = group_counter.get("未通过·挂", 0)

    # 转化率（以上一层为分母）
    def rate(numer, denom):
        return numer / denom * 100 if denom > 0 else 0

    stages = [
        ("目标投递", target), ("已投递", applied), ("测评及以后", assessment),
        ("面试及以后", interview), ("终面及以后", final_round), ("拿到Offer", offer),
    ]
    funnel = []
    previous = target
    for name, n in stages:
        funnel.append({"name": name, "count": n, "rate_top": rate(n, target), "rate_prev": rate(n, previous)})
        previous = n

    # --- 公司性质/行业分布 ---
    type_counter = Counter()
    industry_counter = Counter()
    for r in records:
        ctype = r.get("企业性质") or r.get("公司类型") or r.get("类型") or "其他"
        industry = r.get("行业分类") or r.get("行业") or "其他"
        if ctype.strip():
            type_counter[ctype.strip()] += 1
        if industry.strip():
            industry_counter[industry.strip()] += 1

    # --- 挂的原因分布 ---
    fail_reasons = Counter()
    for r in records:
        status = r["_status"]
        if get_group(status) == "未通过·挂":
            fail_reasons[status] += 1

    # --- 时间趋势（按周） ---
    weekly = defaultdict(int)
    monthly = defaultdict(int)
    missing_dates = 0
    for r in records:
        date_str = r["_date"]
        if get_group(r["_status"]) in ("待投递", "未分类"):
            continue
        # 旧表可能只有月日，不能把历史申请归入运行脚本的年份。
        for fmt in ["%Y-%m-%d", "%Y/%m/%d", "%Y.%m.%d"]:
            try:
                dt = datetime.strptime(date_str, fmt)
            except ValueError:
                continue
            weekly[dt.strftime("%Y-W%W")] += 1
            monthly[dt.strftime("%Y-%m")] += 1
            break
        else:
            missing_dates += 1

    return {
        "total": total,
        "status_counter": status_counter,
        "group_counter": group_counter,
        "funnel": funnel,
        "offer": offer,
        "rejected": rejected,
        "interview": interview,
        "current_interview": current_interview,
        "missing_dates": missing_dates,
        "assessment": assessment,
        "applied": applied,
        "target": target,
        "type_counter": type_counter,
        "industry_counter": industry_counter,
        "fail_reasons": fail_reasons,
        "weekly": dict(sorted(weekly.items())),
        "monthly": dict(sorted(monthly.items())),
    }


# ============================================================================
# 文本报告
# ============================================================================

def print_report(data):
    """打印统计报告"""
    print()
    print("╔" + "═" * 58 + "╗")
    print("║" + " " * 15 + "🎯 秋招投递统计报告" + " " * 20 + "║")
    print("╚" + "═" * 58 + "╝")
    print()

    print(f"  📊 目标总数：{data['total']} 条")
    print(f"  🎤 当前面试：{data['current_interview']} 条  |  ✅ Offer：{data['offer']} 条  |  ❌ 未通过：{data['rejected']} 条")
    if data["missing_dates"]:
        print(f"  {data['missing_dates']} 条申请缺少完整有效的投递日期，未计入时间趋势。")
    print()

    # --- 转化漏斗 ---
    print("─" * 60)
    print("  📈 累计进度估算")
    print("  CSV 只有当前状态，按旧口径将 Offer 计入所有前序阶段。实际路径请查看跟踪器的投递漏斗。")
    print("─" * 60)
    print()

    max_count = max(data['target'], 1)
    for i, stage in enumerate(data["funnel"]):
        bar_len = int(stage["count"] / max_count * 28)
        bar = "█" * bar_len
        indent = "  " * i
        print(f"  {indent}{stage['name']:<8} {stage['count']:>3} 条 ({stage['rate_top']:>5.1f}%) {bar}")
        if i > 0 and stage["count"] > 0:
            print(f"  {indent}         占上层估算数量的 {stage['rate_prev']:.1f}%")
    print()

    # --- 关键指标 ---
    overall_offer_rate = data["funnel"][-1]["rate_top"]
    if data["total"]:
        print(f"  当前 Offer 占全部记录的 {overall_offer_rate:.1f}%")
    print()

    # --- 挂的原因分析 ---
    if data["fail_reasons"]:
        print("─" * 60)
        print("  💔 挂掉原因分布")
        print("─" * 60)
        print()
        total_fail = sum(data["fail_reasons"].values())
        for reason, count in data["fail_reasons"].most_common():
            pct = count / total_fail * 100
            bar_len = int(pct / 100 * 20)
            bar = "█" * bar_len
            print(f"  {reason:<8} {count:>2} 次 ({pct:>5.1f}%) {bar}")
        print()

    # --- 各状态详情（按组分类） ---
    print("─" * 60)
    print("  📋 状态详情")
    print("─" * 60)
    print()

    for group in PRIMARY_GROUPS:
        count = data["group_counter"].get(group, 0)
        if count == 0:
            continue
        print(f"  【{group}】{count} 条")
        # 该组下的所有状态
        group_statuses = [(s, c) for s, c in data["status_counter"].items()
                          if get_group(s) == group]
        # 按进度排序
        group_statuses.sort(key=lambda x: -get_rank(x[0]))
        for status, cnt in group_statuses:
            pct = cnt / data["total"] * 100
            print(f"    · {status:<10} {cnt:>2} 条 ({pct:>4.1f}%)")
        print()

    # --- 行业分布 ---
    if data["industry_counter"]:
        print("─" * 60)
        print("  🏭 行业分布 Top 10")
        print("─" * 60)
        print()
        for ind, cnt in data["industry_counter"].most_common(10):
            pct = cnt / data["total"] * 100
            bar_len = int(pct / 100 * 20)
            bar = "█" * bar_len
            print(f"  {ind:<14} {cnt:>2} 条 ({pct:>4.1f}%) {bar}")
        print()

    # --- 周趋势 ---
    if data["weekly"]:
        print("─" * 60)
        print("  📅 每周投递趋势")
        print("─" * 60)
        print()
        max_week = max(data["weekly"].values(), default=1)
        for week, cnt in list(data["weekly"].items())[-8:]:
            bar_len = int(cnt / max_week * 20)
            bar = "█" * bar_len
            print(f"  {week:<12} {cnt:>2} 条 {bar}")
        print()

    # --- 建议 ---
    print("═" * 60)
    print("  💡 智能建议")
    print("═" * 60)
    print()

    if data["total"] == 0:
        print("  还没有投递记录，赶紧行动起来！")
    elif overall_offer_rate == 0 and data["interview"] == 0:
        print("  CSV 暂无面试标记，请先核对记录是否完整。")
        print("  1. 加快投递速度，增加投递数量")
        print("  2. 优化简历，提高匹配度")
        print("  3. 多找内推渠道，提升简历通过率")
    elif data["interview"] > 0 and overall_offer_rate == 0:
        print("  ⚠️ 有面试但还没 Offer，重点提升面试：")
        print("  1. 每次面试后及时复盘，沉淀面经笔记")
        print("  2. 对简历每条 bullet 做深度准备（STAR+数据）")
        print("  3. 练习自我介绍和表达，录视频回看")
        # 分析挂在哪一轮
        fail_rounds = {k: v for k, v in data["fail_reasons"].items() if "面" in k}
        if fail_rounds:
            most_fail = max(fail_rounds, key=fail_rounds.get)
            print(f"  💡 你目前挂得最多的是「{most_fail}」，重点突破这一轮")
    elif overall_offer_rate > 0:
        print(f"  🎉 已经拿到 {data['offer']} 个 Offer，恭喜！")
        print("  可以用 offer 对比表辅助决策，也可以继续冲更好的机会。")
    print()

    # 情绪支持
    if data["rejected"] > 5 and data["offer"] == 0:
        print("  💛 被拒是秋招的常态，不代表你不够好。")
        print("     每一次失败都是在为最终的 Offer 铺路，坚持住！")
        print()


# ============================================================================
# HTML 可视化报告
# ============================================================================

def generate_html(data, output_path):
    """生成 HTML 可视化报告"""
    funnel_data = json.dumps(data["funnel"], ensure_ascii=False)
    status_data = json.dumps(dict(data["status_counter"]), ensure_ascii=False).replace("<", "\\u003c")
    group_data = json.dumps(dict(data["group_counter"]), ensure_ascii=False)
    industry_data = json.dumps(dict(data["industry_counter"].most_common(10)), ensure_ascii=False).replace("<", "\\u003c")
    weekly_data = json.dumps(data["weekly"], ensure_ascii=False)
    fail_data = json.dumps(dict(data["fail_reasons"]), ensure_ascii=False)

    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>秋招投递战绩 · 可视化报告</title>
<style>
  * {{ margin: 0; padding: 0; box-sizing: border-box; }}
  body {{
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    background: #f5f7fa;
    color: #333;
    padding: 20px;
  }}
  .container {{ max-width: 900px; margin: 0 auto; }}
  .header {{
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 40px;
    border-radius: 16px;
    margin-bottom: 24px;
    text-align: center;
  }}
  .header h1 {{ font-size: 28px; margin-bottom: 8px; }}
  .header .subtitle {{ opacity: 0.9; font-size: 14px; }}
  .stats-row {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
    margin-bottom: 24px;
  }}
  .stat-card {{
    background: white;
    border-radius: 12px;
    padding: 20px;
    text-align: center;
    box-shadow: 0 2px 8px rgba(0,0,0,0.06);
  }}
  .stat-card .num {{ font-size: 32px; font-weight: 700; margin-bottom: 4px; }}
  .stat-card .label {{ font-size: 13px; color: #888; }}
  .stat-card.blue .num {{ color: #185fa5; }}
  .stat-card.green .num {{ color: #5a9216; }}
  .stat-card.red .num {{ color: #d9534f; }}
  .stat-card.orange .num {{ color: #f0ad4e; }}
  .section {{
    background: white;
    border-radius: 12px;
    padding: 24px;
    margin-bottom: 24px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.06);
  }}
  .section h2 {{ font-size: 18px; margin-bottom: 20px; color: #2c3e50; }}
  /* 漏斗图 */
  .funnel {{ display: flex; flex-direction: column; align-items: center; gap: 4px; }}
  .funnel-stage {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 20px;
    border-radius: 8px;
    color: white;
    font-weight: 600;
    transition: all 0.3s;
  }}
  .funnel-stage:hover {{ transform: scale(1.02); }}
  .funnel-stage .stage-name {{ font-size: 14px; }}
  .funnel-stage .stage-count {{ font-size: 20px; }}
  .funnel-rate {{
    font-size: 12px;
    color: #888;
    text-align: right;
    margin-top: 2px;
    margin-bottom: 8px;
  }}
  /* 条形图 */
  .bar-chart {{ display: flex; flex-direction: column; gap: 10px; }}
  .bar-item {{ display: flex; align-items: center; gap: 12px; }}
  .bar-label {{ width: 100px; font-size: 13px; text-align: right; flex-shrink: 0; }}
  .bar-track {{ flex: 1; height: 28px; background: #f0f2f5; border-radius: 6px; overflow: hidden; }}
  .bar-fill {{
    height: 100%;
    border-radius: 6px;
    transition: width 0.8s ease;
    display: flex;
    align-items: center;
    padding-left: 8px;
    color: white;
    font-size: 12px;
    font-weight: 500;
  }}
  .bar-value {{ width: 50px; font-size: 13px; text-align: left; flex-shrink: 0; }}
  .footer {{
    text-align: center;
    color: #aaa;
    font-size: 12px;
    padding: 20px;
  }}
  .suggestions {{
    background: #fff8e6;
    border-left: 4px solid #f0ad4e;
    padding: 16px 20px;
    border-radius: 0 8px 8px 0;
    margin-top: 16px;
  }}
  .suggestions h3 {{ color: #b8860b; margin-bottom: 8px; font-size: 15px; }}
  .suggestions ul {{ padding-left: 20px; }}
  .suggestions li {{ margin-bottom: 6px; font-size: 14px; }}
  @media (max-width: 600px) {{
    .stats-row {{ grid-template-columns: repeat(2, 1fr); }}
    .header h1 {{ font-size: 22px; }}
  }}
</style>
</head>
<body>
<div class="container">
  <div class="header">
    <h1>🎯 秋招投递战绩</h1>
    <div class="subtitle">生成时间：{datetime.now().strftime('%Y年%m月%d日 %H:%M')}</div>
  </div>

  <div class="stats-row">
    <div class="stat-card orange">
      <div class="num">{data['total']}</div>
      <div class="label">全部记录</div>
    </div>
    <div class="stat-card blue">
      <div class="num">{data['current_interview']}</div>
      <div class="label">当前面试</div>
    </div>
    <div class="stat-card green">
      <div class="num">{data['offer']}</div>
      <div class="label">拿到 Offer</div>
    </div>
    <div class="stat-card red">
      <div class="num">{data['rejected']}</div>
      <div class="label">未通过</div>
    </div>
  </div>

  <div class="section">
    <h2>📋 各状态分布</h2>
    <div class="bar-chart" id="status-chart"></div>
  </div>

  <details class="section">
    <summary>累计进度估算（旧版口径）</summary>
    <p>CSV 只有当前状态。此处将 Offer 计入前序阶段，无法判断是否实际参加过笔试或面试。实际路径请查看跟踪器的投递漏斗。</p>
    <div class="funnel" id="funnel"></div>
  </details>

  <div class="section">
    <h2>🏭 行业分布 Top 10</h2>
    <div class="bar-chart" id="industry-chart"></div>
  </div>

  <div class="section">
    <h2>📅 每周投递趋势</h2>
    <p>{data['missing_dates']} 条申请缺少完整有效的投递日期，未计入时间趋势。</p>
    <div class="bar-chart" id="weekly-chart"></div>
  </div>

  <div class="section">
    <h2>💡 建议</h2>
    <div id="suggestions"></div>
  </div>

  <div class="footer">
    秋招加油 · 数据本地存储 · 隐私安全
  </div>
</div>

<script>
const funnelData = {funnel_data};
const statusData = {status_data};
const groupData = {group_data};
const industryData = {industry_data};
const weeklyData = {weekly_data};
const failData = {fail_data};

// 漏斗颜色
const funnelColors = ['#7fb1e3', '#4a90d9', '#2f6fb0', '#1a5276', '#5a9216', '#7dcea0'];

// 渲染漏斗
const funnelEl = document.getElementById('funnel');
const maxFunnel = funnelData[0].count || 1;
funnelData.forEach((stage, i) => {{
  const width = 30 + (stage.count / maxFunnel) * 70;
  const div = document.createElement('div');
  div.className = 'funnel-stage';
  div.style.width = width + '%';
  div.style.background = `linear-gradient(90deg, ${{funnelColors[i]}}, ${{funnelColors[i]}}dd)`;
  div.innerHTML = `
    <span class="stage-name">${{stage.name}}</span>
    <span class="stage-count">${{stage.count}} 条</span>
  `;
  funnelEl.appendChild(div);
  if (i > 0) {{
    const rateDiv = document.createElement('div');
    rateDiv.className = 'funnel-rate';
    rateDiv.textContent = funnelData[i-1].count ? `占上层估算数量的 ${{stage.rate_prev.toFixed(1)}}%` : '无上层记录';
    rateDiv.style.width = width + '%';
    funnelEl.appendChild(rateDiv);
  }}
}});

// 通用条形图渲染
function renderBarChart(containerId, data, colors = ['#185fa5', '#6aa8e0', '#b9c9a0', '#f0ad4e', '#d9534f']) {{
  const el = document.getElementById(containerId);
  const entries = Object.entries(data);
  if (entries.length === 0) {{
    el.innerHTML = '<p style="color:#aaa;text-align:center;padding:20px;">暂无数据</p>';
    return;
  }}
  const max = Math.max(...entries.map(e => e[1]), 1);
  entries.forEach(([label, value], i) => {{
    const pct = (value / max * 100).toFixed(0);
    const color = colors[i % colors.length];
    const item = document.createElement('div');
    item.className = 'bar-item';
    item.innerHTML = `
      <div class="bar-label"></div>
      <div class="bar-track">
        <div class="bar-fill" style="width:${{pct}}%;background:${{color}};">${{value}}</div>
      </div>
    `;
    item.querySelector('.bar-label').textContent = label;
    el.appendChild(item);
  }});
}}

// 状态图 - 按组排序
const statusOrder = ['待投递', '待测评·笔试', '测评中', '已测评', '一面', '二面', '三面', 'HR面', '终面', 'Offer', '已接Offer', '简历挂', '测评挂', '笔试挂', '一面挂', '二面挂', '放弃'];
const sortedStatus = {{}};
statusOrder.forEach(s => {{ if (statusData[s]) sortedStatus[s] = statusData[s]; }});
Object.keys(statusData).forEach(s => {{ if (!sortedStatus[s]) sortedStatus[s] = statusData[s]; }});
renderBarChart('status-chart', sortedStatus, ['#95a5a6', '#3498db', '#2980b9', '#1a5276', '#27ae60', '#2ecc71', '#52be80', '#82e0aa', '#abebc6', '#27ae60', '#1e8449', '#e74c3c', '#c0392b', '#a93226', '#922b21', '#7b241c', '#95a5a6']);

renderBarChart('industry-chart', industryData);
renderBarChart('weekly-chart', weeklyData, ['#9b59b6', '#8e44ad', '#7d3c98', '#6c3483']);

// 建议
const sugEl = document.getElementById('suggestions');
const offerRate = funnelData[funnelData.length-1].rate_top;
const interviewCount = {data['interview']};
const offerCount = {data['offer']};

let sug = '';
if (offerCount === 0 && interviewCount === 0) {{
  sug = `
    <div class="suggestions">
      <h3>⚡ 加快投递节奏</h3>
      <ul>
        <li>CSV 暂无面试标记，请先核对记录是否完整。</li>
        <li>优化简历，针对不同岗位调整关键词</li>
        <li>多渠道投递：官网 + 招聘平台 + 内推</li>
      </ul>
    </div>
  `;
}} else if (offerCount === 0 && interviewCount > 0) {{
  const failEntries = Object.entries(failData).filter(([k]) => k.includes('面'));
  let failTip = '';
  if (failEntries.length > 0) {{
    const worst = failEntries.sort((a,b) => b[1]-a[1])[0];
    failTip = `<li>你目前挂得最多的是「${{worst[0]}}」，重点突破这一轮</li>`;
  }}
  sug = `
    <div class="suggestions">
      <h3>🎤 重点提升面试</h3>
      <ul>
        <li>每次面试后及时复盘，记录面经</li>
        <li>对简历每条 bullet 做深度准备（STAR + 数据）</li>
        <li>练习自我介绍，控制在 1-2 分钟</li>
        ${{failTip}}
      </ul>
    </div>
  `;
}} else if (offerCount > 0) {{
  sug = `
    <div class="suggestions" style="background:#e8f5e9;border-left-color:#4caf50;">
      <h3 style="color:#2e7d32;">🎉 恭喜拿到 Offer！</h3>
      <ul>
        <li>用 Offer 对比表综合评估各个选择</li>
        <li>可以继续冲刺更好的机会</li>
        <li>谈薪技巧可以参考 skill 里的 offer 模块</li>
      </ul>
    </div>
  `;
}}
sugEl.innerHTML = sug;
</script>
</body>
</html>
"""

    with open(output_path, "w", encoding="utf-8") as f:
        f.write(html)
    return output_path


# ============================================================================
# 去重检查
# ============================================================================

def check_duplicates(records):
    """检查重复投递"""
    pairs = []
    for r in records:
        company = r["_company"]
        position = r["_position"]
        if company and position:
            pairs.append((company, position))

    counter = Counter(pairs)
    duplicates = {k: v for k, v in counter.items() if v > 1}

    if duplicates:
        print("⚠️  发现重复投递：")
        for (company, position), count in duplicates.items():
            print(f"   {company} - {position}：投递了 {count} 次")
        print()


# ============================================================================
# 主入口
# ============================================================================

def main():
    args = sys.argv[1:]
    if not args:
        print("用法：python tracking_stats.py <投递记录CSV文件> [--html]")
        print()
        print("选项：")
        print("  --html    生成 HTML 可视化报告")
        print()
        print("示例：")
        print("  python tracking_stats.py 投递跟踪表.csv")
        print("  python tracking_stats.py 投递跟踪表.csv --html")
        sys.exit(1)

    csv_path = Path(args[0])
    if not csv_path.exists():
        print(f"错误：文件不存在 - {csv_path}")
        sys.exit(1)

    generate_html_flag = "--html" in args

    try:
        records = load_records(csv_path)
    except (ValueError, csv.Error) as error:
        sys.exit(f"读取投递记录失败：{error}")
    data = analyze(records)
    print_report(data)
    check_duplicates(records)

    if generate_html_flag:
        output = csv_path.parent / "投递战绩报告.html"
        generate_html(data, output)
        print(f"  ✅ HTML 报告已生成：{output}")
        print()


if __name__ == "__main__":
    main()
