// With Node.js, Playwright and Chrome installed: node tests/tracker_browser.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../skill/autumn-recruitment/tracker");

async function downloadText(page, selector) {
  const pending = page.waitForEvent("download");
  await page.click(selector);
  const download = await pending;
  return fs.readFile(await download.path(), "utf8");
}

async function addReview(page, notes) {
  await page.click('[data-action="add-review"]');
  await page.fill("#review-round", "技术一面");
  await page.fill("#review-notes", notes);
  await page.fill("#review-next", "补一个真实例子");
  await page.click('#review-form [type="submit"]');
}

async function check(browser) {
  const page = await browser.newPage({ timezoneId: "Asia/Shanghai" });
  page.setDefaultTimeout(5000);
  const requests = [];
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", r => { if (!r.url().startsWith("file:")) requests.push(r.url()); });
  await page.clock.setFixedTime(new Date("2026-09-01T17:30:00Z"));
  await page.goto(pathToFileURL(path.join(root, "index.html")).href);
  const count = page.locator("#stat-total");
  assert.equal(await count.innerText(), "0");
  await page.locator('[data-action="add"]:visible').click();
  assert.equal(await page.locator("#date").inputValue(), "2026-09-02");
  await page.fill("#company", '甲"乙');
  await page.fill("#role", "研发");
  await page.click('#record-form [type="submit"]');
  await page.reload();
  assert.equal(await count.innerText(), "1");
  assert.equal(await page.locator(".company-cell").getAttribute("title"), '甲"乙');
  await page.click('[data-action="edit"]');
  await page.selectOption("#status", "Offer");
  await page.click('#record-form [type="submit"]');
  await page.reload();
  assert.equal(await page.locator("#stat-offer").innerText(), "1");
  const privateText = '私密复盘 "<题目>"\n第二行';
  const journey = '[data-action="journey"]';
  const closeJourney = '[data-action="close-journey"]';
  await page.setViewportSize({ width: 360, height: 760 });
  assert.equal(await page.locator(".table-wrap").evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await page.click(journey);
  assert.deepEqual(await page.locator("#journey-list strong").allTextContents(), ["Offer", "已投递"]);
  await addReview(page, privateText);
  await page.reload();
  await page.click(journey);
  const list = page.locator("#journey-list");
  assert.ok((await list.textContent()).includes(privateText));
  assert.equal(await page.locator("#journey-dialog").evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await page.click('[data-action="edit-review"]');
  assert.equal(await page.locator("#review-date").inputValue(), "2026-09-02");
  await page.fill("#review-date", "2026-09-01");
  await page.fill("#review-next", "补充量化指标");
  await page.click('#review-form [type="submit"]');
  assert.deepEqual(await list.locator("time").allTextContents(), ["2026-09-02", "2026-09-02", "2026-09-01"]);
  const copy = JSON.parse(await downloadText(page, '[data-action="export-journey"]'));
  assert.equal(copy.entries.length, 3);
  assert.equal(copy.entries[0].next, "补充量化指标");
  assert.equal(copy.entries[0].notes, privateText);
  await page.click(closeJourney);
  assert.ok(!(await downloadText(page, "#export-button")).includes("私密复盘"));
  await page.setViewportSize({ width: 1280, height: 720 });
  const download = page.waitForEvent("download");
  await page.click("#export-button");
  assert.equal((await download).suggestedFilename(), "秋招投递记录-2026-09-02.csv");
  // Simulate quota exhaustion between writing a status change and saving the application.
  const before = await page.evaluate(() => ({ ...localStorage }));
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      if (!key.includes(":journey:")) throw new Error("No space for records");
      return set.call(this, key, value);
    };
  });
  await page.click('[data-action="edit"]');
  await page.selectOption("#status", "已结束");
  await page.click('#record-form [type="submit"]');
  assert.match(await page.locator("#record-error").innerText(), /未保存/);
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), before);
  await page.reload();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new Error("No space"); };
  });
  await page.click(journey);
  await addReview(page, "保存失败后仍可复制");
  assert.match(await page.locator("#journey-error").textContent(), /未保存/);
  assert.equal(await page.locator("#review-notes").inputValue(), "保存失败后仍可复制");
  await page.click('[data-action="cancel-review"]');
  await page.click(closeJourney);
  await page.click('[data-action="delete"]');
  await page.click("#confirm-delete");
  assert.match(await page.locator("#sync-status").textContent(), /未保存/);
  await page.reload();
  assert.equal(await count.innerText(), "1");
  await page.click(journey);
  assert.equal(await list.locator(".review-entry").count(), 1);
  page.once("dialog", dialog => dialog.accept());
  await page.click('[data-action="delete-review"]');
  assert.equal(await list.locator(".review-entry").count(), 0);
  await page.click(closeJourney);
  await page.click('[data-action="delete"]');
  await page.click("#confirm-delete");
  await page.reload();
  assert.equal(await count.innerText(), "0");
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => k.includes(":journey:"))), false);
  assert.deepEqual(requests, []);

  // Exercise the published page without a network request or a real sync server.
  await page.route("https://tracker.example/**", route => {
    const filename = path.basename(new URL(route.request().url()).pathname);
    assert.equal(route.request().method(), "GET");
    return route.fulfill({ path: path.join(root, filename) });
  });
  await page.addInitScript(() => {
    if (location.hostname === "tracker.example") {
      Storage.prototype.setItem = () => { throw new Error("No cache"); };
    }
  });
  await page.goto("https://tracker.example/index.html");
  await page.locator("#records-body tr").first().waitFor();
  assert.equal(await page.locator('[data-action="add"]:visible').count(), 0);
  assert.equal(await page.locator('[data-action="edit"], [data-action="delete"]').count(), 0);
  assert.equal(await page.locator(journey).count(), 0);
  assert.ok(!await page.isVisible("#private-tools"));

  // This localhost URL is intercepted too, so no real GitHub update is possible.
  let posted;
  await page.route("http://localhost:12345/**", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === "/api/records") {
      posted = request.postDataJSON();
      return route.fulfill({ json: { pushed: true, changed: false } });
    }
    return route.fulfill({ path: path.join(root, path.basename(url.pathname)) });
  });
  await page.goto("http://localhost:12345/index.html");
  await page.locator(journey).first().click();
  assert.equal(await list.locator("li").count(), 0);
  await addReview(page, privateText);
  assert.equal(posted, undefined);
  await page.click(closeJourney);
  await page.click('[data-panel="reviews"]');
  assert.match(await page.innerText("#review-summary"), /1 条复盘/);
  await page.click("#close-insights");
  await page.click('[data-panel="jd"]');
  await page.fill("#jd-text", "必备技能 Python");
  await page.fill("#resume-text", "私密简历 Python");
  await page.click('#jd-form [type="submit"]');
  await page.click("#close-insights");
  assert.equal(posted, undefined);
  await page.locator('[data-action="edit"]').first().click();
  await page.fill("#notes", "local test");
  await page.fill("#progress", "收到反馈");
  await page.click('#record-form [type="submit"]');
  await page.locator('#sync-status[data-status="synced"]').waitFor();
  assert.equal(posted.filter(record => record.notes === "local test").length, 1);
  assert.ok(!JSON.stringify(posted).includes("私密复盘"));
  assert.ok(!JSON.stringify(posted).includes("私密简历"));
  await page.reload();
  await page.locator(journey).first().click();
  assert.ok((await list.textContent()).includes(privateText));
  assert.ok((await list.textContent()).includes("此前记录 · 日期未知"));
  assert.ok((await list.textContent()).includes("收到反馈"));
  assert.deepEqual(errors, []);
}

async function checkDemo(browser) {
  const page = await browser.newPage({ timezoneId: "Asia/Shanghai", viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date("2026-12-31T17:30:00Z"));
  const unexpected = [];
  const allowedAssets = new Set(["index.html", "demo.html", "app.js", "jd_terms.js", "insights.js", "styles.css"]);
  page.on("pageerror", error => unexpected.push(error.message));
  page.on("request", request => {
    const file = path.basename(new URL(request.url()).pathname);
    if (!allowedAssets.has(file) || request.method() !== "GET") unexpected.push(request.url());
  });
  await page.route(/^https?:/, route => {
    const file = path.basename(new URL(route.request().url()).pathname);
    return allowedAssets.has(file) ? route.fulfill({ path: path.join(root, file) }) : route.abort();
  });
  // Detect even a read that the app catches and ignores.
  await page.addInitScript(() => {
    if (location.search !== "?demo=1") return;
    window.storageReads = 0;
    for (const key of ["localStorage", "sessionStorage"]) {
      Object.defineProperty(window, key, { get() {
        window.storageReads++;
        throw new Error("Storage unavailable in demo");
      } });
    }
  });
  const file = pathToFileURL(path.join(root, "index.html")).href;
  await page.goto(file);
  const before = await page.evaluate(() => {
    const key = "autumn-recruitment-offline-v1";
    localStorage.setItem(key, JSON.stringify([{ id: "demo-4", company: "本机测试记录", role: "个人记录", status: "已投递" }]));
    localStorage.setItem(key + ":journey:demo-4", JSON.stringify([{ kind: "review", date: "2026-01-01", notes: "本机测试复盘" }]));
    return { ...localStorage };
  });
  await page.goto(pathToFileURL(path.join(root, "demo.html")).href);
  await page.waitForURL(/\/index\.html\?demo=1$/);
  const total = page.locator("#stat-total");
  assert.equal(await total.innerText(), "7");
  assert.ok(!await page.getByText("本机测试记录").count());
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.locator(".table-wrap").evaluate(el => el.scrollWidth <= el.clientWidth), true);
    assert.equal(await page.locator(".status-pill").evaluateAll(pills =>
      pills.every(pill => pill.getBoundingClientRect().right <= pill.parentElement.getBoundingClientRect().right)), true);
  }
  assert.match(await page.innerText("#records-body"), /2027-01-01/);
  assert.match(await page.innerText("#records-body"), /2026-12-31/);
  await page.click('[data-panel="funnel"]');
  assert.deepEqual(await page.locator("#conversion-rates strong").allTextContents(), ["50.0%", "66.7%", "16.7%"]);
  await page.click("#close-insights");
  await page.click('[data-panel="reviews"]');
  assert.match(await page.innerText("#review-summary"), /3 条复盘 · 3 项申请 · 2 条有下次准备/);
  await page.click('[data-open-record="demo-4"]');
  assert.ok(!(await page.innerText("#journey-list")).includes("本机测试复盘"));
  await addReview(page, "临时测试复盘");
  assert.match(await page.innerText("#journey-list"), /临时测试复盘/);
  await page.click('[data-action="close-journey"]');
  await page.click('[data-panel="jd"]');
  assert.match(await page.innerText("#jd-summary"), /必备词覆盖率 50\.0%/);
  await page.fill("#resume-text", "用 Python 和 SQL 清洗样本，用 QGIS 制图。");
  await page.click('#jd-form [type="submit"]');
  assert.match(await page.innerText("#jd-summary"), /必备词覆盖率 100\.0%/);
  await page.click("#close-insights");
  const csv = await downloadText(page, "#export-button");
  assert.ok(csv.includes("示例·云桥") && !csv.includes("复盘") && !csv.includes("本机测试记录"));
  await page.click('[data-action="delete"][data-id="demo-4"]');
  await page.click("#confirm-delete");
  assert.equal(await total.innerText(), "6");
  assert.equal(await page.evaluate(() => window.storageReads), 0);
  await Promise.all([page.waitForEvent("load"), page.click("#demo-reset")]);
  assert.equal(await total.innerText(), "7");
  await page.click('[data-action="journey"][data-id="demo-4"]');
  assert.equal(await page.locator(".review-entry").count(), 1);
  await page.click('[data-action="close-journey"]');
  assert.equal(await page.evaluate(() => window.storageReads), 0);
  await page.click("#demo-toggle");
  assert.equal(await total.innerText(), "1");
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), before);
  await page.click("#demo-toggle");
  assert.equal(await total.innerText(), "7");

  // Neither the local sync server nor a public preview should access records.json or POST changes.
  for (const origin of ["http://localhost:12345", "http://tracker.example"]) {
    await page.goto(origin + "/index.html?demo=1");
    await page.click('[data-action="edit"][data-id="demo-4"]');
    await page.selectOption("#status", "Offer");
    await page.click('#record-form [type="submit"]');
    assert.equal(await page.innerText("#stat-offer"), "2");
    await page.locator('[data-action="add"]:visible').click();
    await page.fill("#company", "临时测试公司");
    await page.fill("#role", "研发");
    await page.click('#record-form [type="submit"]');
    assert.equal(await total.innerText(), "8");
    assert.equal(await page.evaluate(() => window.storageReads), 0);
    await page.reload();
    assert.equal(await total.innerText(), "7");
    assert.equal(await page.innerText("#stat-offer"), "1");
  }
  assert.deepEqual(unexpected, []);
  await page.close();
}

async function checkInsights(browser) {
  const page = await browser.newPage({ viewport: { width: 1350, height: 820 } });
  page.setDefaultTimeout(5000);
  const unexpected = [];
  page.on("pageerror", error => unexpected.push(error.message));
  page.on("request", request => { if (!request.url().startsWith("file:")) unexpected.push(request.url()); });
  await page.goto(pathToFileURL(path.join(root, "index.html")).href);
  const before = await page.evaluate(() => {
    const key = "autumn-recruitment-offline-v1";
    const records = ["Offer", "已结束", "Offer", "已投递", "待投递"].map((status, i) => ({
      id: String(i), company: "演示公司" + i, role: "数据分析", status,
      type: i === 1 ? "实习" : "校招", date: "", progress: "", website: "", location: "", notes: ""
    }));
    localStorage.setItem(key, JSON.stringify(records));
    function save(i, entries) {
      localStorage.setItem(key + ":journey:" + i, JSON.stringify(entries.map(entry =>
        typeof entry === "string" ? { kind: "status", status: entry, date: "2026-09-02" } : entry)));
    }
    save(0, [
      { id: "r1", kind: "review", date: "2026-09-01", round: "技术一面", notes: "私密 <题目>", next: "补项目证据" },
      "Offer", "已投递", "已投递"
    ]);
    save(1, [
      { id: "r2", kind: "review", date: "2026-09-03", round: "业务面", notes: "讨论业务目标" },
      "已结束", "面试中", "笔试中", { kind: "status", status: "已投递", date: "" }
    ]);
    // This one started a new application after an interview. Do not count that earlier interview as later.
    save(3, ["已投递", "一面中", "自定义轮次"]);
    localStorage.setItem(key + ":journey:4", "bad data");
    return { ...localStorage };
  });
  await page.reload();
  const open = panel => page.click(`[data-panel="${panel}"]`);
  const close = () => page.click("#close-insights");
  const desktopCount = page.locator("#stage-counts strong");
  const rates = page.locator("#conversion-rates strong");
  await open("funnel");
  assert.deepEqual(await desktopCount.allTextContents(), ["1 条", "3 条", "1 条", "2 条", "0 条", "2 条", "1 条"]);
  assert.deepEqual(await rates.allTextContents(), ["33.3%", "33.3%", "33.3%"]);
  assert.match(await page.innerText("#insights-scope"), /2 条仅有当前状态/);
  assert.match(await page.innerText("#insights-error"), /1 份时间线/);
  assert.match(await page.innerText("#insights-error"), /1 项申请含未识别的状态/);
  await page.click('#stage-counts [data-stage="Offer"] summary');
  const members = await page.locator('#stage-counts [data-stage="Offer"] li').allTextContents();
  assert.deepEqual(members, ["演示公司0 · 数据分析", "演示公司2 · 数据分析"]);
  await close();
  await page.selectOption("#type-filter", "实习");
  await open("funnel");
  assert.deepEqual(await rates.allTextContents(), ["100.0%", "100.0%", "0.0%"]);
  assert.ok(!await page.isVisible("#insights-error"));
  await close();
  await open("reviews");
  assert.match(await page.innerText("#review-summary"), /1 条复盘 · 1 项申请/);
  await close();
  await page.selectOption("#type-filter", "all");
  await page.fill("#search-input", "没有匹配项");
  await open("funnel");
  assert.deepEqual(await rates.allTextContents(), ["—", "—", "—"]);
  await close();
  await page.fill("#search-input", "");

  const summary = page.locator("#jd-summary");
  const noOverflow = async () => {
    assert.equal(await page.locator("#insights-dialog").evaluate(el => el.scrollWidth <= el.clientWidth), true);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  };
  for (const width of [1350, 360]) {
    await page.setViewportSize({ width, height: 750 });
    await open("funnel");
    await noOverflow();
    await close();
    await open("reviews");
    assert.match(await page.innerText("#review-summary"), /2 条复盘 · 2 项申请 · 1 条有下次准备/);
    assert.deepEqual(await page.locator(".review-card time").allTextContents(), ["2026-09-03", "2026-09-01"]);
    await page.selectOption("#round-filter", "业务面");
    await page.check("#only-preparation");
    assert.match(await page.innerText("#review-summary"), /0 条复盘/);
    await page.selectOption("#round-filter", "");
    assert.match(await page.innerText("#review-summary"), /1 条复盘/);
    await page.click(".review-card summary");
    assert.match(await page.innerText("#review-results"), /私密 <题目>/);
    await noOverflow();
    await page.click("[data-open-record]");
    assert.match(await page.innerText("#journey-title"), /演示公司0/);
    await page.click('[data-action="close-journey"]');
    await page.waitForFunction(() => !document.querySelector("#review-results").textContent);

    await open("jd");
    await page.fill("#jd-text", "必备技能：\nＰｙｔｈｏｎ、SQL\n\n加分项：\nK8s、QGIS\nJava 或 Go\n不要求英语");
    await page.fill("#resume-text", "私密经历，使用Python做项目。\n不会SQL。\n部署 Kubernetes、QGIS，使用 MySQL。");
    await page.click('#jd-form [type="submit"]');
    assert.match(await summary.innerText(), /75\.0%（3\/4） · 必备词覆盖率 50\.0%（1\/2）/);
    assert.match(await page.locator(".jd-term").first().innerText(), /SQL[\s\S]+请核对简历第 2 行/);
    await noOverflow();
    await page.fill("#jd-text", "超出词表的新词");
    assert.equal(await summary.textContent(), "");
    await page.click('#jd-form [type="submit"]');
    assert.match(await summary.innerText(), /未识别/);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("#resume-text").value);
    await open("jd");
    assert.equal(await page.inputValue("#jd-text"), "");
    await page.fill("#jd-text", "Go 或 Java");
    await page.fill("#resume-text", "Django、JavaScript");
    await page.click('#jd-form [type="submit"]');
    assert.match(await summary.innerText(), /覆盖率 —/);
    assert.equal(await page.locator(".jd-term .found").count(), 0);
    await page.click('#jd-form [type="reset"]');
    assert.equal(await page.inputValue("#resume-text"), "");
    await close();
  }
  assert.deepEqual(await page.evaluate(() => ({ ...localStorage })), before);
  const csv = await downloadText(page, "#export-button");
  assert.ok(!csv.includes("私密") && !csv.includes("补项目证据"));
  assert.deepEqual(unexpected, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    await check(browser);
    await checkInsights(browser);
    await checkDemo(browser);
    console.log("Tracker, observed funnel, review summary, JD checks, privacy and isolated demo passed");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
