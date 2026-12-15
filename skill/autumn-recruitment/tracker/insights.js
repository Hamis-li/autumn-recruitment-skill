// Local-only views. Neither raw inputs nor derived values belong in state.records.
(() => {
  if (!CAN_EDIT) return;
  const byId = id => document.getElementById(id);
  const tools = byId("private-tools");
  const dialog = byId("insights-dialog");
  const jdForm = byId("jd-form");
  const round = byId("round-filter");
  const preparation = byId("only-preparation");
  const stages = ["待投递", "已投递", "笔试中", "面试中", "综合评估中", "Offer", "已结束"];
  const legacy = new Map([
    ["收藏", "待投递"], ["一面中", "面试中"], ["一面", "面试中"], ["二面", "面试中"],
    ["三面", "面试中"], ["HR面", "面试中"], ["终面", "面试中"],
    ["已接Offer", "Offer"], ["Offer比较中", "Offer"], ["放弃", "已结束"]
  ]);
  let reviews = [];

  function readApplications() {
    let failed = 0;
    let snapshots = 0;
    let unclassified = 0;
    const applications = filteredRecords().map(record => {
      let entries = [];
      try {
        if (!record.id) throw new Error("Missing ID");
        entries = readJourney(record.id);
      } catch {
        failed++;
      }
      // The journey is newest-first. Its insertion order also distinguishes edits on the same day.
      const history = entries.filter(e => e.kind === "status").map(e => e.status).reverse();
      if (!history.length) snapshots++;
      const statuses = [...history, record.status].map(s => legacy.get(s) || s);
      if (statuses.some(s => !stages.includes(s))) unclassified++;
      const start = statuses.indexOf("已投递");
      return {
        record, entries, reached: new Set(statuses),
        later: start < 0 ? new Set() : new Set(statuses.slice(start + 1))
      };
    });
    byId("insights-scope").textContent = `当前筛选 ${applications.length} / ${state.records.length} 条申请 · ${snapshots} 条仅有当前状态`;
    const warnings = [];
    if (failed) warnings.push(`${failed} 份时间线暂时无法读取，仅计当前状态。复盘汇总可能不完整，原数据已保留。`);
    if (unclassified) warnings.push(`${unclassified} 项申请含未识别的状态，这些状态未计入阶段。`);
    byId("insights-error").hidden = !warnings.length;
    byId("insights-error").textContent = warnings.join(" ");
    return applications;
  }

  function rate(n, total) {
    return total ? `${(100 * n / total).toFixed(1)}%` : "—";
  }

  function renderFunnel(applications) {
    const total = applications.length;
    byId("stage-counts").innerHTML = stages.map(stage => {
      const group = applications.filter(a => a.reached.has(stage));
      const members = group.map(({ record }) =>
        `<li>${escapeHtml(record.company)} · ${escapeHtml(record.role)}</li>`).join("");
      return `<details class="stage" data-stage="${stage}">
        <summary><span>${stage}</span>
          <span class="stage-track" aria-hidden="true"><i style="width:${100 * group.length / (total || 1)}%"></i></span>
          <strong>${group.length} 条</strong><span>${rate(group.length, total)}</span>
        </summary>
        ${members ? `<ul>${members}</ul>` : "<p>没有此状态的记录。</p>"}
      </details>`;
    }).join("");
    const applied = applications.filter(a => a.reached.has("已投递"));
    byId("conversion-rates").innerHTML = ["笔试中", "面试中", "Offer"].map(stage => {
      const n = applied.filter(a => a.later.has(stage)).length;
      return `<article data-stage="${stage}"><span>${stage}</span>
        <strong>${rate(n, applied.length)}</strong><span>${n} / ${applied.length}</span></article>`;
    }).join("");
  }

  function renderReviews() {
    const results = reviews.filter(({ entry }) =>
      (!round.value || entry.round === round.value) && (!preparation.checked || entry.next?.trim()));
    const jobs = new Set(results.map(r => r.record.id));
    const actions = results.filter(({ entry }) => entry.next?.trim()).length;
    byId("review-summary").textContent =
      `${results.length} 条复盘 · ${jobs.size} 项申请 · ${actions} 条有下次准备`;
    byId("review-results").innerHTML = results.length ? results.map(({ entry, record }) => `
      <article class="review-card">
        <div><time>${escapeHtml(entry.date || "日期未知")}</time> · ${escapeHtml(entry.round)}</div>
        <h3>${escapeHtml(record.company)} · ${escapeHtml(record.role)}</h3>
        ${entry.next?.trim() ? `<p>下次准备 · ${escapeHtml(entry.next)}</p>` : ""}
        <details><summary>问题与表现</summary><p>${escapeHtml(entry.notes)}</p></details>
        <button type="button" class="journey-link" data-open-record="${escapeHtml(record.id)}">打开该岗位时间线 ›</button>
      </article>`).join("") : "<p>没有符合条件的复盘。可在公司名称下打开「进度与复盘」补录。</p>";
  }

  function prepareReviews(applications) {
    reviews = applications.flatMap(({ record, entries }) => entries
      .filter(e => e.kind === "review" && typeof e.round === "string" && typeof e.notes === "string"
        && (e.next == null || typeof e.next === "string"))
      .map(entry => ({ record, entry })))
      .sort((a, b) => b.entry.date.localeCompare(a.entry.date));
    round.replaceChildren(new Option("全部轮次", ""));
    for (const label of new Set(reviews.map(r => r.entry.round))) round.add(new Option(label, label));
    preparation.checked = false;
    renderReviews();
  }

  // The dictionary, aliases and cue patterns are generated by scripts/jd_match.py.
  // Match full English words next to Chinese text without counting SQL in MySQL.
  const { words, rules, levels } = JD_TERMS;
  const patterns = Object.keys(words).sort((a, b) => b.length - a.length).map(word => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll(" ", "\\s+");
    return /^[\x00-\x7f]+$/.test(word) ? `(?<![a-z0-9_])${escaped}(?![a-z0-9_])` : escaped;
  });
  const token = new RegExp(patterns.join("|"), "gu");

  function classify(text, fallback) {
    if (text.match(rules.conditional)) return "待核对";
    if (text.match(rules.preferred)) return "优先";
    if (text.match(rules.required)) return "必备";
    return fallback;
  }

  function mentions(text, job) {
    let heading = "一般";
    const result = new Map();
    text.normalize("NFKC").toLowerCase().split("\n").forEach((line, index) => {
      if (!line.trim()) heading = "一般";
      if (line.trimEnd().endsWith(":")) heading = classify(line, "一般");
      for (const clause of line.split(/[,;。!?]/)) {
        const level = job ? classify(clause, heading) : (clause.match(rules.negative) ? "待核对" : "已提及");
        for (const match of clause.matchAll(token)) {
          const word = words[match[0].replace(/\s+/g, " ")];
          if (!result.has(word)) result.set(word, []);
          result.get(word).push({ level, line: index + 1 });
        }
      }
    });
    return result;
  }

  function clearMatch() {
    byId("jd-summary").textContent = "";
    byId("jd-results").replaceChildren();
  }

  function renderMatch(event) {
    event.preventDefault();
    clearMatch();
    const summary = byId("jd-summary");
    const job = byId("jd-text").value;
    const resume = byId("resume-text").value;
    if (!job.trim() || !resume.trim()) {
      summary.textContent = "请同时填写岗位描述和简历经历。";
      return;
    }
    const evidence = mentions(resume, false);
    const rows = Array.from(mentions(job, true), ([word, matches]) => {
      const found = evidence.get(word) || [];
      const lines = items => [...new Set(items.map(m => m.line))].join("、");
      return {
        word, level: levels.find(name => matches.some(m => m.level === name)),
        jd: lines(matches), resume: lines(found.filter(m => m.level === "已提及")),
        check: lines(found.filter(m => m.level === "待核对"))
      };
    });
    if (!rows.length) {
      summary.textContent = "未识别到词表中的岗位关键词，请逐条人工核对。";
      return;
    }
    const coverage = entries => {
      const n = entries.filter(e => e.resume).length;
      return entries.length ? `${rate(n, entries.length)}（${n}/${entries.length}）` : "—";
    };
    summary.textContent = `覆盖率 ${coverage(rows.filter(r => r.level !== "待核对"))} · ` +
      `必备词覆盖率 ${coverage(rows.filter(r => r.level === "必备"))}。待核对的岗位要求不计入分母。`;
    rows.sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level) || !!a.resume - !!b.resume);
    byId("jd-results").innerHTML = rows.map(row => {
      const evidence = row.resume ? `简历第 ${row.resume} 行` : row.check ? "" : "未见关键词";
      const check = row.check ? ` 请核对简历第 ${row.check} 行措辞` : "";
      return `<div class="jd-term"><span>${row.level}</span><strong>${escapeHtml(row.word)}</strong>
        <span>JD 第 ${row.jd} 行</span><span class="${row.resume ? "found" : "missing"}">${evidence}${check}</span></div>`;
    }).join("");
  }

  function clearPrivateData() {
    jdForm.reset();
    reviews = [];
    round.replaceChildren();
    byId("review-results").replaceChildren();
    byId("stage-counts").replaceChildren();
    byId("review-summary").textContent = "";
  }

  tools.hidden = false;
  const titles = { funnel: "投递漏斗", reviews: "面试复盘汇总", jd: "JD 与简历核对" };
  tools.addEventListener("click", event => {
    const panel = event.target.closest("[data-panel]")?.dataset.panel;
    if (!panel) return;
    for (const name of Object.keys(titles)) byId(name + "-panel").hidden = name !== panel;
    byId("insights-title").textContent = titles[panel];
    if (panel === "jd") {
      byId("insights-error").hidden = true;
      byId("insights-scope").textContent = "文字仅在此页面比对，不保存或上传。关闭窗口后清空，请勿粘贴身份证号等敏感信息。";
      if (IS_DEMO) {
        byId("insights-scope").textContent = "虚构示例 · 云桥数据分析岗。试着在经历中补充 SQL，再次核对必备词覆盖率。";
        byId("jd-text").value = "必备技能：Python、SQL\n熟悉 QGIS 优先";
        byId("resume-text").value = "使用 Python 清洗模拟订单数据。\n用 QGIS 绘制区域分布图。";
        jdForm.requestSubmit();
      }
    } else if (panel === "reviews") prepareReviews(readApplications());
    else renderFunnel(readApplications());
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  byId("review-results").addEventListener("click", event => {
    const button = event.target.closest("[data-open-record]");
    if (!button) return;
    dialog.close();
    openJourney(state.records.find(r => r.id === button.dataset.openRecord));
  });
  byId("close-insights").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", clearPrivateData);
  window.addEventListener("pagehide", () => {
    if (dialog.open) dialog.close();
    clearPrivateData();
  });
  round.addEventListener("change", renderReviews);
  preparation.addEventListener("change", renderReviews);
  jdForm.addEventListener("input", clearMatch);
  jdForm.addEventListener("submit", renderMatch);
  jdForm.addEventListener("reset", clearMatch);
})();
