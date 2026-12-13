<div align="center">

# 🍂 秋招助手 Skill

> 一个运行在 TRAE 上的全链路秋招 AI 助手

[![版本](https://img.shields.io/badge/version-v1.2-blue.svg)](#)
[![许可证](https://img.shields.io/badge/license-MIT-green.svg)](#)
[![适用](https://img.shields.io/badge/适用-全专业-orange.svg)](#)
[![平台](https://img.shields.io/badge/平台-TRAE-lightgrey.svg)](#)

[功能介绍](#-功能) •
[快速开始](#-快速开始) •
[文件结构](#-文件结构) •
[使用指南](#-使用指南) •
[注意事项](#-注意事项)

</div>

---

## ✨ 功能

### 📊 智能投递跟踪
- 一张表管理所有投递，状态一目了然
- 自动生成**投递漏斗分析**，精准定位卡在哪一环
- 每周投递趋势、行业分布、渠道对比
- 内置网页版投递跟踪器，浏览器直接打开即用

### 📝 AI 简历改写
- 基于 **STAR 法则**，逐条优化经历描述
- **JD 关键词匹配检测**，帮你对齐岗位要求
- 覆盖 **8 大岗位方向**：财务 / 技术开发 / 产品 / 运营 / 市场营销 / 设计 / 人力资源 / 管培生

### 🎨 精美简历模板
- **白金极简风**：左右双栏、金色装饰，稳重专业
- 数据与样式分离，改完直接生成 **Word / PDF**
- 一页 A4，排版自动对齐

### 📖 分轮次面试准备
- 一面 / 二面 / 终面 / HR 面，各有侧重
- 行为面试题 STAR 答题框架
- 各岗位经典面试题 + 回答思路

### ✍️ 笔试备考指南
- 行测：言语理解、数量关系、判断推理、资料分析
- 各岗位专业笔试复习建议
- 银行 / 央企 / 互联网针对性策略

### 🎯 offer 决策辅助
- offer 对比表模板，多维度打分
- 薪资谈判技巧，帮你争取更好待遇

### 😊 情绪支持
- 被拒了？焦虑了？随时来找我聊聊
- 鼓励话术 + 心态调整建议

### 🔄 校招状态自动更新
- 每周自动搜索目标公司校招状态
- 不用每天手动刷官网，省时间

---

## 🚀 快速开始

### 环境要求

| 依赖 | 必须？ | 说明 |
|------|--------|------|
| TRAE 客户端 | ✅ 必须 | Skill 运行环境 |
| Python 3.7+ | ❌ 可选 | 运行统计/匹配脚本 |
| Node.js | ❌ 可选 | 生成 Word 版简历 |
| LibreOffice | ❌ 可选 | Word 转 PDF |

### 安装步骤

1. **下载** 本仓库（或 clone）
   ```bash
   git clone https://github.com/你的用户名/autumn-recruitment-skill.git
   ```

2. **复制** `skill/` 目录下的 `autumn-recruitment` 文件夹到 TRAE 的 skills 目录：

   ```
   # Windows
   C:\Users\你的用户名\.trae\skills\autumn-recruitment\

   # macOS
   ~/.trae/skills/autumn-recruitment/
   ```

3. **重启** TRAE，说「**秋招**」即可使用！

---

## 📖 使用指南

### 触发方式

在 TRAE 中输入以下关键词即可触发：

| 场景 | 触发词 |
|------|--------|
| 投递管理 | 秋招、投递、跟踪、进度 |
| 简历相关 | 改简历、简历优化、简历模板、写简历 |
| 面试准备 | 面试、面经、面试题 |
| 笔试备考 | 笔试、行测、备考 |
| offer 决策 | offer、选哪个、薪资谈判 |
| 情绪支持 | 焦虑、被拒、emo、压力大 |

### 使用示例

> **你**：帮我改一下简历，目标岗位是产品经理
>
> **秋招助手**：好的，我来帮你优化简历...

> **你**：帮我看看投递统计
>
> **秋招助手**：好的，我来分析一下你的投递数据...

### 打开投递跟踪器

直接双击 `skill/autumn-recruitment/tracker/index.html` 可离线添加、编辑和删除投递记录。首次打开为空表，内容只保存在当前浏览器中，页面不会自动上传记录。更换浏览器、移动文件、清除浏览数据或结束隐私浏览会话后，记录可能无法找回。请定期清空筛选并导出 CSV 备份。

公开网站仍为只读。通过本机 `sync_server.py` 启动的管理页会将修改同步到 GitHub，请勿在公开仓库的管理页录入私人信息。

### 记录求职进度和面试复盘

在离线或本机管理页面，点击公司名称下的「进度与复盘」。新建申请、修改「当前状态」或「面试进展」时，时间线会按本地保存日期留下一条记录。旧数据首次变更时会保留原状态，日期标为未知。从已投递直接改成 Offer 时，中间不会补写笔试和面试。

点击「写复盘」填写面试日期、轮次、问题与表现，还可以列出下次准备事项。支持补录、编辑和删除，复盘不会修改投递状态。

时间线与复盘只存于当前浏览器，离线页和本机管理页各自保存。管理页的普通备注和面试进展照常同步，私人内容请写在复盘中。日常 CSV 不含时间线或复盘。删除申请会一并删除本地历史，请提前点击「下载私密副本」保存该岗位的 JSON。副本未加密，可用文本编辑器阅读，请勿上传到公开仓库。

### 从网页导出投递报告

在投递跟踪器中点「导出 CSV」。导出只包含当前筛选结果，统计全部记录前请清空搜索和筛选条件。将文件另存为仓库根目录下的 `投递记录.csv`，然后在该目录运行

```bash
python -X utf8 skill/autumn-recruitment/scripts/tracking_stats.py 投递记录.csv --html
```

命令会打印统计结果，并在 CSV 旁生成 `投递战绩报告.html`。也可使用填写后的 [投递模板](skill/autumn-recruitment/assets/tracking-template.csv)。每条记录对应一次申请，同一公司多个岗位分别计数。

漏斗按当前状态推算累计进度。所有记录都计入目标，拿到 Offer 的记录也计入「面试及以后」等前序阶段，即使实际流程跳过了某一轮。「综合评估中」「已结束」只计到已投递，不推断轮次或拒绝结果。空状态按待投递处理，无法识别的状态列为未分类。

---

## 📁 文件结构

```
autumn-recruitment-skill/
├── README.md                     # 项目说明（本文件）
├── LICENSE                       # MIT 许可证
├── .gitignore                    # Git 忽略文件
│
├── skill/                        # Skill 本体（复制到 TRAE 即可用）
│   └── autumn-recruitment/
│       ├── SKILL.md              # Skill 主入口
│       ├── README.md             # Skill 使用说明
│       ├── assets/               # 模板资产
│       │   ├── tracking-template.csv
│       │   ├── resume-template.md
│       │   ├── resume-themes/
│       │   │   └── gold-minimal.js   # 白金极简风模板
│       │   └── offer-comparison.md
│       ├── references/           # 知识库（10+ 篇）
│       │   ├── timeline.md
│       │   ├── resume.md
│       │   ├── resume-themes.md
│       │   ├── written-test.md
│       │   ├── interview.md
│       │   ├── offer.md
│       │   ├── quality-gates.md
│       │   ├── reliability.md
│       │   ├── emotional-support.md
│       │   └── inner-mongolia-jobs.md
│       ├── scripts/              # 工具脚本
│       │   ├── jd_match.py
│       │   ├── tracking_stats.py
│       │   └── update_recruitment_status.py
│       └── tracker/              # 投递跟踪网页
│           ├── index.html
│           ├── app.js
│           ├── styles.css
│           ├── sync_server.py
│           └── records.json
│
└── docs/                         # 额外文档
    └── CHANGELOG.md              # 更新日志
```

---

## ⚠️ 注意事项

- 本 Skill 基于 **TRAE 客户端**运行
- 部分功能需要 Python / Node.js 环境（不装也能用核心功能）
- 定时任务需手动设置（参考 Skill 内 README）
- **仅供学习交流使用，不构成求职建议**
- 已清除全部个人信息，可安全公开使用

---

## 📝 更新日志

### v1.2（2026-09）
- ✅ 升级为全专业通用版（覆盖 8 大岗位方向）
- ✅ 清除全部个人信息，可安全公开
- ✅ 优化文档结构

### v1.1（2026-09）
- ✅ 新增白金极简风简历模板
- ✅ 新增校招状态自动更新功能
- ✅ 新增情绪支持模块

### v1.0（2026-09）
- 🎉 首次发布
- ✅ 投递跟踪 + 漏斗分析
- ✅ 简历改写 + JD 关键词匹配
- ✅ 面试/笔试/offer 全流程支持

---

## 🤝 贡献

欢迎提交 Issue 和 PR！

如果你觉得这个项目有用，欢迎 **Star ⭐** 支持一下 ~

---

## 📄 许可证

MIT License - 详见 [LICENSE](LICENSE) 文件

---

<div align="center">

**祝你早日拿到心仪的 offer！🎊**

*Made with ❤️ for 秋招人*

</div>
