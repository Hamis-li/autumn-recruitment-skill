# 秋招助手 Skill — 安装使用说明

只看演示时，双击 `tracker/demo.html` 即可体验虚构投递、面试复盘和 JD 核对。示例只在本页内存中修改，刷新恢复，无需安装 TRAE。

## 📦 安装方法

### 方式一：手动安装（推荐）
1. 将 `autumn-recruitment` 整个文件夹复制到 TRAE 的 skills 目录：
   - Windows: `%USERPROFILE%\.trae\skills\`
   - macOS: `~/.trae/skills/`
   - Linux: `~/.trae/skills/`

2. 重启 TRAE 或刷新，即可使用

### 方式二：快速验证
在 TRAE 中输入「秋招」「改简历」「投递跟踪」等关键词，看是否触发 skill 响应。

---

## 🚀 功能清单

| 模块 | 说明 | 触发关键词 |
|------|------|-----------|
| 📊 投递跟踪 | 管理投递进度、漏斗分析、统计可视化 | 投递、跟踪、进度 |
| 📝 简历改写 | 简历优化、JD 关键词匹配、多主题模板 | 简历、改简历、润色 |
| 🎨 简历主题 | 白金极简风等精美模板，生成 Word/PDF | 简历模板、白金极简风 |
| 📖 面试准备 | 分轮次面试、行为面试、技术面准备 | 面试、一面、二面 |
| ✍️ 笔试准备 | 行测、专业知识、题库推荐 | 笔试、行测 |
| 🎯 offer 决策 | offer 对比、薪资谈判、决策建议 | offer、选哪个 |
| 🏢 企业信息 | 国企/银行/央企/民企校招信息汇总 | 企业、公司、单位 |
| 😊 情绪支持 | 被拒/焦虑时的心理支持 | 焦虑、被拒、emo |
| 🔄 自动更新 | 每周自动更新校招状态 | 自动、更新 |

---

## 📁 文件结构

```
autumn-recruitment/
├── SKILL.md                    # Skill 主文件（入口）
├── assets/                     # 模板资产
│   ├── tracking-template.csv   # 投递跟踪表模板
│   ├── resume-template.md      # 简历通用模板
│   ├── resume-themes/          # 简历精美主题模板
│   │   └── gold-minimal.js     #   白金极简风（Word 生成）
│   └── offer-comparison.md     # offer 对比表模板
├── references/                 # 知识库
│   ├── timeline.md             # 秋招时间线
│   ├── resume.md               # 简历改写方法论
│   ├── resume-themes.md        # 简历样式指南
│   ├── written-test.md         # 笔试策略
│   ├── interview.md            # 面试准备
│   ├── offer.md                # offer 决策
│   ├── quality-gates.md        # 质量闸门
│   ├── reliability.md          # 可靠性协议
│   ├── emotional-support.md    # 情绪支持
│   └── inner-mongolia-jobs.md  # 内蒙古企业清单
├── scripts/                    # 工具脚本
│   ├── jd_match.py             # JD 关键词匹配
│   ├── tracking_stats.py       # 投递统计分析
│   └── update_recruitment_status.py  # 校招状态更新
└── tracker/                    # 投递跟踪网页
    ├── demo.html               # 虚构资料演示
    ├── index.html
    ├── app.js
    ├── insights.js
    ├── jd_terms.js
    ├── styles.css
    ├── sync_server.py
    └── records.json
```

---

## 💡 使用建议

1. **第一次使用**：说「帮我初始化秋招投递表」，生成你的专属跟踪表
2. **日常使用**：说「XX 公司投递了，状态改成已投递」来更新进度
3. **查看统计**：说「帮我看看投递统计」生成分析报告
4. **改简历**：说「帮我改简历，目标岗位是 XX」开始简历优化
5. **生成 Word 简历**：说「用白金极简风生成 Word 版简历」

---

## ⚙️ 系统要求

- TRAE 客户端（任意平台）
- Python 3.7+（运行统计脚本时需要）
- Node.js（生成 Word 版简历时需要）
- LibreOffice（生成 PDF 时需要，可选）

---

## 🔄 自动更新说明

本 skill 内置每周自动更新校招状态的定时任务，需要在 TRAE 中手动设置：

1. 打开 TRAE 定时任务
2. 创建新任务，名称：秋招校招状态每周更新
3. Cron 表达式：`0 9 * * 1`（每周一早上 9 点）
4. 时区：Asia/Shanghai
5. 任务内容参考 SKILL.md 中的「校招状态自动更新」章节

---

## 📝 版本信息

- 版本：v1.2 最终公开版
- 创建日期：2026-09
- 适用人群：所有专业应届毕业生（全行业通用）
- 特色功能：全链路秋招助手、投递跟踪漏斗分析、简历多主题模板、8大岗位方向、情绪支持、自动校招状态更新
- 请在仓库外填写个人简历并保存照片。直接打开 `tracker/index.html` 时申请记录保存在当前浏览器。本机同步服务会将普通申请字段提交到 GitHub，分享前请检查内容。
