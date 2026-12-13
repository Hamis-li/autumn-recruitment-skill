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
  await page.locator('[data-action="edit"]').first().click();
  await page.fill("#notes", "local test");
  await page.fill("#progress", "收到反馈");
  await page.click('#record-form [type="submit"]');
  await page.locator('#sync-status[data-status="synced"]').waitFor();
  assert.equal(posted.filter(record => record.notes === "local test").length, 1);
  assert.ok(!JSON.stringify(posted).includes("私密复盘"));
  await page.reload();
  await page.locator(journey).first().click();
  assert.ok((await list.textContent()).includes(privateText));
  assert.ok((await list.textContent()).includes("此前记录 · 日期未知"));
  assert.ok((await list.textContent()).includes("收到反馈"));
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    await check(browser);
    console.log("Offline editing, mobile timeline, private reviews, CSV, storage failure and sync isolation passed");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
