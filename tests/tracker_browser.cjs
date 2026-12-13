// With Node.js, Playwright and Chrome installed: node tests/tracker_browser.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../skill/autumn-recruitment/tracker");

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
  const download = page.waitForEvent("download");
  await page.click("#export-button");
  assert.equal((await download).suggestedFilename(), "秋招投递记录-2026-09-02.csv");
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new Error("No space"); };
  });
  await page.click('[data-action="delete"]');
  await page.click("#confirm-delete");
  assert.match(await page.locator("#sync-status").textContent(), /未保存/);
  await page.reload();
  assert.equal(await count.innerText(), "1");
  await page.click('[data-action="delete"]');
  await page.click("#confirm-delete");
  await page.reload();
  assert.equal(await count.innerText(), "0");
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
  await page.locator('[data-action="edit"]').first().click();
  await page.fill("#notes", "local test");
  await page.click('#record-form [type="submit"]');
  await page.locator('#sync-status[data-status="synced"]').waitFor();
  assert.equal(posted.filter(record => record.notes === "local test").length, 1);
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    await check(browser);
    console.log("Offline editing, CSV, storage failure and read-only view passed");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
