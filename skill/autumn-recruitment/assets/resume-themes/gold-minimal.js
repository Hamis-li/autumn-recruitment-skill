// 白金极简风简历生成模板
// 使用方式：node resume-template-gold-minimal.js <姓名> <照片路径> <输出文件名>
// 数据通过 data 对象传入，按需修改

const { Document, Packer, Paragraph, TextRun, AlignmentType, Table, TableRow, TableCell,
        ImageRun, WidthType, BorderStyle, VerticalAlign, ShadingType } = require('docx');
const fs = require('fs');

const cjkFont = "Microsoft YaHei";
const asciiFont = "Arial";

// ========== 主题配色：白金极简风 ==========
const THEME = {
  name: "白金极简风",
  style: "左右双栏 / 浅灰左栏 / 金色装饰线 / 极简现代",
  colors: {
    leftBg: "#f5f5f5",      // 左栏背景：浅灰
    gold: "#c9a96e",         // 金色装饰
    darkText: "#2c2c2c",     // 深色文字
    midText: "#5a5a5a",      // 中灰文字
    lightText: "#888888",    // 浅灰文字
    rightBg: "#ffffff",      // 右栏背景：白
    lineGray: "#e0e0e0"      // 分割线
  },
  layout: {
    leftWidth: 2700,         // 左栏宽度（DXA）
    rightWidth: 7046,        // 右栏宽度（DXA）
    pageWidth: 11906,        // A4 宽度
    pageHeight: 16838        // A4 高度
  },
  fonts: {
    cjk: "Microsoft YaHei",
    ascii: "Arial",
    decorative: "Georgia"    // 装饰性英文字体
  }
};

// ========== 简历数据（示例数据，请替换为你的真实信息） ==========
const data = {
  name: "张三",
  gender: "男",
  ethnicity: "汉族",
  political: "中共党员",
  birthYear: "200X年",
  location: "XX市",
  phone: "13800000000",
  email: "example@email.com",
  available: "202X年X月",
  target: "目标岗位",
  photo: "请替换为你的证件照路径（.jpg/.png）",

  intro: "熟悉全套账务处理流程，具备总账核算、往来账管理、财务报表编制等实操经验。工作严谨细致，期望在财务会计领域深耕发展。",

  education: [
    {
      school: "XX大学",
      major: "会计学 · 本科",
      period: "20XX.09 - 20XX.06",
      honors: ["国家奖学金", "校一等奖学金"]
    },
    {
      school: "XX职业技术学院",
      major: "大数据与会计 · 大专",
      period: "20XX.09 - 20XX.07",
      honors: ["优秀毕业生"]
    }
  ],

  skills: [
    "全套账务处理",
    "成本核算与分析",
    "往来账管理核对",
    "财务报表编制",
    "凭证档案管理",
    "Excel数据处理",
    "金蝶/用友操作"
  ],

  certificates: [
    "初级会计职称",
    "智能财税（中级）",
    "普通话二甲"
  ],

  internships: [
    {
      company: "XX科技有限公司",
      position: "财务会计实习生",
      period: "20XX.XX - 20XX.XX",
      bullets: [
        "独立负责总账及明细分类账登记与核算，完成应收应付等往来账务核对清理，月度结账零差错",
        "编制资产负债表、利润表等财务报表，规范整理财务档案，完成月度凭证装订归档工作",
        "负责成本费用审核核算与监督，管理资产台账；独立完成员工工资核算及社保申报"
      ]
    }
  ],

  campus: [
    {
      org: "会计协会",
      position: "社长",
      period: "20XX.XX - 20XX.XX",
      bullets: [
        "统筹社团各部门分工协作，策划组织会计知识竞赛、财税专题交流等专业活动",
        "负责社团经费管理，建立规范收支台账，定期公示财务明细"
      ]
    },
    {
      org: "XX班级 / 学生党支部",
      position: "班长 / 支委",
      period: "20XX.XX - 20XX.XX",
      bullets: [
        "统筹班级日常事务管理，组织班会团日活动，协调班委分工",
        "协助支部书记开展党务工作，负责党员信息管理和党费收缴"
      ]
    }
  ],

  projects: [
    {
      name: "XX项目名称",
      role: "核心成员",
      year: "20XX年",
      bullets: ["参与项目财务测算与成本分析，负责预算编制与投入产出比评估"]
    }
  ],

  honors: "国家奖学金、校一等奖学金、优秀学生干部"
};

// ========== 生成函数 ==========
function generateResume(resumeData, outputPath) {
  const d = resumeData;
  const C = THEME.colors;
  const L = THEME.layout;

  const noBorder = {
    top: { style: BorderStyle.NONE },
    bottom: { style: BorderStyle.NONE },
    left: { style: BorderStyle.NONE },
    right: { style: BorderStyle.NONE }
  };

  // 左栏标题
  function leftTitle(text) {
    return new Paragraph({
      spacing: { before: 130, after: 50 },
      children: [new TextRun({
        text, bold: true, size: 19, color: C.darkText,
        font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont }
      })],
      border: { bottom: { style: BorderStyle.SINGLE, size: 5, color: C.gold, space: 3 } }
    });
  }

  function leftBody(text, size = 16) {
    return new Paragraph({
      spacing: { after: 18 },
      children: [new TextRun({
        text, size, color: C.midText,
        font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont }
      })]
    });
  }

  function leftBullet(text, size = 16) {
    return new Paragraph({
      spacing: { after: 14 },
      indent: { left: 150 },
      children: [
        new TextRun({ text: "• ", size, color: C.gold,
          font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont } }),
        new TextRun({ text, size, color: C.midText,
          font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont } })
      ]
    });
  }

  // 右栏标题
  function rightTitle(text) {
    return new Paragraph({
      spacing: { before: 130, after: 60 },
      children: [new TextRun({
        text, bold: true, size: 21, color: C.darkText,
        font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont }
      })],
      border: { bottom: { style: BorderStyle.SINGLE, size: 5, color: C.gold, space: 3 } }
    });
  }

  function rightSub(title, subtitle, date) {
    return new Paragraph({
      spacing: { after: 22, before: 55 },
      children: [
        new TextRun({ text: title, bold: true, size: 18, color: C.darkText,
          font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont } }),
        new TextRun({ text: subtitle ? `  |  ${subtitle}` : "", size: 17, color: C.midText,
          font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont } }),
        new TextRun({ text: `  ${date}`, size: 16, color: C.lightText,
          font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont } }),
      ]
    });
  }

  function rightBullet(text) {
    return new Paragraph({
      spacing: { after: 16 },
      indent: { left: 240, hanging: 160 },
      children: [
        new TextRun({ text: "• ", size: 17, color: C.gold,
          font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont } }),
        new TextRun({ text, size: 17, color: C.darkText,
          font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont } })
      ]
    });
  }

  // 构建左栏内容
  const leftChildren = [];

  // 照片
  leftChildren.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 140 },
    children: [new ImageRun({
      type: "jpg",
      data: fs.readFileSync(d.photo),
      transformation: { width: 125, height: 165 },
      altText: { title: "证件照", description: d.name + "证件照", name: "photo" }
    })]
  }));

  // 联系方式
  leftChildren.push(leftTitle("联系方式"));
  leftChildren.push(leftBody("📱 " + d.phone));
  leftChildren.push(leftBody("📧 " + d.email));
  leftChildren.push(leftBody("📍 " + d.location));

  // 个人信息
  leftChildren.push(leftTitle("个人信息"));
  leftChildren.push(leftBody("姓名：" + d.name));
  leftChildren.push(leftBody("性别：" + d.gender + " / " + d.ethnicity));
  leftChildren.push(leftBody("政治面貌：" + d.political));
  leftChildren.push(leftBody("出生：" + d.birthYear));
  leftChildren.push(leftBody("可到岗：" + d.available));

  // 教育背景
  leftChildren.push(leftTitle("教育背景"));
  d.education.forEach(edu => {
    leftChildren.push(new Paragraph({
      spacing: { after: 10 },
      children: [new TextRun({
        text: edu.period, size: 15, color: C.lightText,
        font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont }
      })]
    }));
    leftChildren.push(new Paragraph({
      spacing: { after: 10 },
      children: [new TextRun({
        text: edu.school, bold: true, size: 17, color: C.darkText,
        font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont }
      })]
    }));
    leftChildren.push(leftBody(edu.major, 15));
    if (edu.honors && edu.honors.length > 0) {
      edu.honors.forEach(h => leftChildren.push(leftBody(h, 15)));
    }
  });

  // 专业技能
  leftChildren.push(leftTitle("专业技能"));
  d.skills.forEach(s => leftChildren.push(leftBullet(s)));

  // 证书资质
  leftChildren.push(leftTitle("证书资质"));
  d.certificates.forEach(c => leftChildren.push(leftBullet(c)));

  // 构建右栏内容
  const rightChildren = [];

  // 装饰英文
  rightChildren.push(new Paragraph({
    spacing: { after: 20 },
    children: [new TextRun({
      text: "PERSONAL RESUME",
      size: 32,
      color: "#ebebeb",
      bold: true,
      font: { ascii: THEME.fonts.decorative, hAnsi: THEME.fonts.decorative, eastAsia: cjkFont }
    })]
  }));

  // 姓名
  rightChildren.push(new Paragraph({
    spacing: { after: 10 },
    children: [new TextRun({
      text: d.name, bold: true, size: 42, color: C.darkText,
      font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont }
    })]
  }));

  // 基本信息
  rightChildren.push(new Paragraph({
    spacing: { after: 40 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 1, color: C.lineGray, space: 6 }
    },
    children: [new TextRun({
      text: `${d.gender} · ${d.ethnicity} · ${d.political} · 2027届本科 · 会计学`,
      size: 17, color: C.midText,
      font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont }
    })]
  }));

  // 求职意向 + 简介
  rightChildren.push(new Paragraph({
    spacing: { before: 40, after: 20 },
    children: [new TextRun({
      text: "求职意向：" + d.target, bold: true, size: 19, color: C.gold,
      font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont }
    })]
  }));
  rightChildren.push(new Paragraph({
    spacing: { after: 40 },
    indent: { firstLine: 340 },
    children: [new TextRun({
      text: d.intro, size: 17, color: C.darkText,
      font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont }
    })]
  }));

  // 实习经历
  rightChildren.push(rightTitle("实习经历"));
  d.internships.forEach(intern => {
    rightChildren.push(rightSub(intern.company, intern.position, intern.period));
    intern.bullets.forEach(b => rightChildren.push(rightBullet(b)));
  });

  // 在校经历
  rightChildren.push(rightTitle("在校经历"));
  d.campus.forEach(item => {
    rightChildren.push(rightSub(item.org, item.position, item.period));
    item.bullets.forEach(b => rightChildren.push(rightBullet(b)));
  });

  // 项目与竞赛
  rightChildren.push(rightTitle("项目与竞赛"));
  d.projects.forEach(proj => {
    rightChildren.push(rightSub(proj.name, proj.role, proj.year));
    proj.bullets.forEach(b => rightChildren.push(rightBullet(b)));
  });

  // 荣誉奖项
  rightChildren.push(rightTitle("荣誉奖项"));
  rightChildren.push(rightBullet(d.honors));

  // 组装文档
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: { ascii: asciiFont, hAnsi: asciiFont, eastAsia: cjkFont },
            size: 17
          }
        }
      }
    },
    sections: [{
      properties: {
        page: {
          size: { width: L.pageWidth, height: L.pageHeight },
          margin: { top: 0, right: 0, bottom: 0, left: 0 }
        }
      },
      children: [
        new Table({
          width: { size: L.pageWidth, type: WidthType.DXA },
          columnWidths: [L.leftWidth, L.rightWidth],
          rows: [
            new TableRow({
              children: [
                new TableCell({
                  width: { size: L.leftWidth, type: WidthType.DXA },
                  shading: { fill: C.leftBg, type: ShadingType.CLEAR },
                  borders: noBorder,
                  verticalAlign: VerticalAlign.TOP,
                  margins: { top: 280, bottom: 280, left: 240, right: 240 },
                  children: leftChildren
                }),
                new TableCell({
                  width: { size: L.rightWidth, type: WidthType.DXA },
                  shading: { fill: C.rightBg, type: ShadingType.CLEAR },
                  borders: noBorder,
                  verticalAlign: VerticalAlign.TOP,
                  margins: { top: 260, bottom: 260, left: 320, right: 320 },
                  children: rightChildren
                }),
              ]
            })
          ]
        })
      ]
    }]
  });

  return Packer.toBuffer(doc).then(buffer => {
    fs.writeFileSync(outputPath, buffer);
    return outputPath;
  });
}

// 直接运行生成
if (require.main === module) {
  const outputFile = process.argv[2] || "resume_gold_minimal.docx";
  generateResume(data, outputFile).then(path => {
    console.log("✅ 简历生成成功：" + path);
  }).catch(err => {
    console.error("❌ 生成失败：", err.message);
  });
}

module.exports = { generateResume, THEME, data };
