const IS_OFFLINE = window.location.protocol === "file:";
const STORAGE_KEY = IS_OFFLINE ? "autumn-recruitment-offline-v1" : "autumn-recruitment-tracker-v8";
const RECORDS_URL = "records.json";
const IS_LOCAL_ADMIN = !IS_OFFLINE && ["127.0.0.1", "localhost"].includes(window.location.hostname);
const CAN_EDIT = IS_OFFLINE || IS_LOCAL_ADMIN;
const PUBLIC_REFRESH_INTERVAL = 30_000;

const state = {
  records: [],
  query: "",
  status: "all",
  type: "all",
  sortKey: "date",
  sortDirection: "desc",
  pendingDeleteId: null
};

const elements = {
  body: document.querySelector("#records-body"),
  empty: document.querySelector("#empty-state"),
  count: document.querySelector("#record-count"),
  search: document.querySelector("#search-input"),
  statusFilter: document.querySelector("#status-filter"),
  typeFilter: document.querySelector("#type-filter"),
  dialog: document.querySelector("#record-dialog"),
  form: document.querySelector("#record-form"),
  deleteDialog: document.querySelector("#delete-dialog"),
  journey: document.querySelector("#journey-dialog"),
  review: document.querySelector("#review-form"),
  journeyError: document.querySelector("#journey-error"),
  toast: document.querySelector("#toast"),
  syncStatus: document.querySelector("#sync-status")
};

async function loadRecords() {
  if (IS_OFFLINE) {
    // File URLs cannot reliably fetch sibling files. Keep private entries in this browser only.
    const records = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(records)) throw new Error("记录数据格式错误");
    return records;
  }
  try {
    const response = await fetch(`${RECORDS_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`读取记录失败：${response.status}`);
    const records = await response.json();
    if (!Array.isArray(records)) throw new Error("记录数据格式错误");
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // A disabled browser cache should not hide a successfully loaded list.
      setSyncStatus("已读取记录 · 浏览器本地缓存不可用", "error");
    }
    return records;
  } catch {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(stored) ? stored : [];
    } catch {
      return [];
    }
  }
}

// Keep interview notes out of both state.records and the published records.json schema.
function journeyKey(id) {
  return `${STORAGE_KEY}:journey:${id}`;
}

function readJourney(id) {
  const entries = JSON.parse(localStorage.getItem(journeyKey(id)) ?? "[]");
  if (!Array.isArray(entries) || entries.some(entry =>
    typeof entry?.date !== "string" || !["status", "review"].includes(entry.kind))) {
    throw new Error("时间线格式错误");
  }
  return entries;
}

function storeChanges(records, record = null) {
  if (!CAN_EDIT) return false;
  let undo;
  try {
    const old = record && state.records.find(item => item.id === record.id);
    if (record && (!old || old.status !== record.status || old.progress !== record.progress)) {
      const key = journeyKey(record.id);
      const previous = localStorage.getItem(key);
      const entries = readJourney(record.id);
      const last = entries.find(entry => entry.kind === "status");
      // An imported snapshot has no known change date. Don't reconstruct intermediate stages.
      if (old && (last?.status !== old.status || last?.progress !== old.progress)) {
        entries.unshift({ kind: "status", date: "", status: old.status, progress: old.progress });
      }
      entries.unshift({ kind: "status", date: localDate(), status: record.status, progress: record.progress });
      localStorage.setItem(key, JSON.stringify(entries));
      undo = () => previous === null ? localStorage.removeItem(key) : localStorage.setItem(key, previous);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    state.records = records;
    return true;
  } catch {
    let message = "未保存，请检查本地记录、浏览器存储权限和剩余空间";
    try {
      if (undo) undo();
    } catch {
      message = "申请未保存，时间线回退失败，请检查浏览器存储权限并核对最近一条记录";
    }
    setSyncStatus(message, "error");
    const error = document.querySelector("#record-error");
    error.textContent = message;
    error.hidden = false;
    showToast(message);
    return false;
  }
}

async function finishChange(message) {
  render();
  if (IS_OFFLINE) {
    setSyncStatus("离线模式 · 仅保存在当前浏览器，请定期导出 CSV", "synced");
    showToast(message + "，仅保存在当前浏览器");
    return;
  }

  setSyncStatus("正在同步到 GitHub…", "syncing");
  try {
    const response = await fetch("/api/records", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state.records)
    });
    const result = await response.json();
    if (!response.ok || !result.pushed) throw new Error(result.error || "同步失败");
    setSyncStatus(result.changed ? `已同步 · ${result.commit}` : "已同步 · 无变更", "synced");
    showToast(message + "并同步");
  } catch (error) {
    setSyncStatus("本地已保存 · GitHub 同步失败", "error");
    showToast(`已保存到本地，未同步：${error.message}`);
  }
}

function setSyncStatus(message, status = "") {
  elements.syncStatus.textContent = message;
  elements.syncStatus.dataset.status = status;
}

function configureAccessMode() {
  document.body.classList.toggle("read-only", !CAN_EDIT);
  document.querySelector("#record-notice").textContent = IS_OFFLINE
    ? "保存后，可在公司名称下方打开「进度与复盘」。"
    : "此表单全部内容将同步至 GitHub。私人面试笔记请写入「进度与复盘」。";
  if (IS_OFFLINE) {
    document.querySelector(".subtitle").textContent = "离线模式 · 记录只保存在此浏览器，请定期导出 CSV。";
  }
  document.querySelectorAll('[data-action="add"]').forEach((button) => {
    button.hidden = !CAN_EDIT;
  });
  if (IS_OFFLINE) setSyncStatus("离线模式 · 仅保存在当前浏览器，请定期导出 CSV");
  else setSyncStatus(IS_LOCAL_ADMIN ? "本地管理模式 · 保存后自动同步 GitHub" : "公开只读视图 · 每 30 秒检查更新");
}

function escapeHtml(value = "") {
  const node = document.createElement("div");
  node.textContent = value;
  return node.innerHTML.replaceAll('"', "&quot;");
}

function safeWebsiteUrl(value = "") {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function filteredRecords() {
  const query = state.query.trim().toLocaleLowerCase("zh-CN");
  return state.records
    .filter((record) => !query || `${record.company} ${record.role}`.toLocaleLowerCase("zh-CN").includes(query))
    .filter((record) => state.status === "all" || record.status === state.status)
    .filter((record) => state.type === "all" || record.type === state.type)
    .sort((a, b) => {
      const left = a[state.sortKey] || "";
      const right = b[state.sortKey] || "";
      const result = left.localeCompare(right, "zh-CN");
      return state.sortDirection === "asc" ? result : -result;
    });
}

function render() {
  const records = filteredRecords();
  elements.body.innerHTML = records.map((record) => {
    const website = safeWebsiteUrl(record.website);
    const actions = CAN_EDIT
      ? `<div class="row-actions">
          <button class="text-button" type="button" data-action="edit" data-id="${escapeHtml(record.id)}">编辑</button>
          <button class="text-button delete" type="button" data-action="delete" data-id="${escapeHtml(record.id)}">删除</button>
        </div>`
      : `<span class="read-only-label">只读</span>`;
    return `
    <tr>
      <td class="company-cell" title="${escapeHtml(record.company)}">
        <span class="company-name">${escapeHtml(record.company)}</span>
        ${CAN_EDIT ? `<button type="button" class="journey-link" data-action="journey" data-id="${escapeHtml(record.id)}">进度与复盘 ›</button>` : ""}
      </td>
      <td class="role-cell" title="${escapeHtml(record.role)}">${escapeHtml(record.role)}</td>
      <td>${escapeHtml(record.type)}</td>
      <td><span class="status-pill status-${escapeHtml(record.status)}">${escapeHtml(record.status)}</span></td>
      <td>${escapeHtml(record.date || "—")}</td>
      <td title="${escapeHtml(record.progress)}">${escapeHtml(record.progress || "—")}</td>
      <td title="${escapeHtml(record.location)}">${escapeHtml(record.location || "—")}</td>
      <td>${website ? `<a class="website-link" href="${escapeHtml(website)}" target="_blank" rel="noopener noreferrer">打开官网 ↗</a>` : escapeHtml(record.website || "—")}</td>
      <td title="${escapeHtml(record.notes)}">${escapeHtml(record.notes || "—")}</td>
      <td>${actions}</td>
    </tr>`;
  }).join("");

  elements.empty.hidden = records.length > 0;
  document.querySelector("table").hidden = records.length === 0;
  elements.count.textContent = `显示 ${records.length} 条，共 ${state.records.length} 条记录`;
  renderStats();
}

function renderStats() {
  const inProgress = ["笔试中", "面试中", "综合评估中"];
  document.querySelector("#stat-total").textContent = state.records.length;
  document.querySelector("#stat-applied").textContent = state.records.filter((r) => r.status === "已投递").length;
  document.querySelector("#stat-progress").textContent = state.records.filter((r) => inProgress.includes(r.status)).length;
  document.querySelector("#stat-offer").textContent = state.records.filter((r) => r.status === "Offer").length;
}

function localDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function openForm(record = null) {
  elements.form.reset();
  document.querySelector("#record-error").hidden = true;
  document.querySelector("#record-id").value = record?.id || "";
  document.querySelector("#dialog-title").textContent = record ? "编辑投递记录" : "添加投递记录";
  if (record) {
    ["company", "role", "type", "status", "date", "location", "website", "progress", "notes"].forEach((key) => {
      document.querySelector(`#${key}`).value = record[key] || "";
    });
  } else {
    document.querySelector("#date").value = localDate();
    document.querySelector("#status").value = "已投递";
  }
  elements.dialog.showModal();
  setTimeout(() => document.querySelector("#company").focus(), 50);
}

async function handleSubmit(event) {
  event.preventDefault();
  const id = document.querySelector("#record-id").value;
  const record = { id: id || crypto.randomUUID() };
  ["company", "role", "type", "status", "date", "location", "website", "progress", "notes"].forEach((key) => {
    record[key] = document.querySelector(`#${key}`).value.trim();
  });
  const existingIndex = state.records.findIndex((item) => item.id === id);
  const next = state.records.slice();
  if (existingIndex >= 0) next[existingIndex] = record;
  else next.unshift(record);
  if (!storeChanges(next, record)) return;
  elements.dialog.close();
  await finishChange(existingIndex >= 0 ? "记录已更新" : "记录已添加");
}

function requestDelete(id) {
  state.pendingDeleteId = id;
  elements.deleteDialog.showModal();
}

async function confirmDelete() {
  if (!storeChanges(state.records.filter((record) => record.id !== state.pendingDeleteId))) return;
  localStorage.removeItem(journeyKey(state.pendingDeleteId));
  state.pendingDeleteId = null;
  elements.deleteDialog.close();
  await finishChange("记录已删除");
}

function downloadFile(blob, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

function exportCsv() {
  const headers = ["公司", "岗位", "类型", "状态", "投递日期", "面试进展", "地点", "投递入口", "备注"];
  const keys = ["company", "role", "type", "status", "date", "progress", "location", "website", "notes"];
  const rows = filteredRecords().map((record) => keys.map((key) => `"${String(record[key] || "").replaceAll('"', '""')}"`).join(","));
  const blob = new Blob(["\ufeff" + [headers.join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
  downloadFile(blob, `秋招投递记录-${localDate()}.csv`);
  showToast(`已导出 ${rows.length} 条记录`);
}

let journey;

function showJourneyError(message) {
  elements.journeyError.textContent = message;
  elements.journeyError.hidden = false;
  elements.journeyError.scrollIntoView({ block: "nearest" });
}

function renderJourney() {
  elements.review.hidden = true;
  elements.journeyError.hidden = true;
  const list = document.querySelector("#journey-list");
  // New entries are prepended, so equal dates remain in reverse creation order.
  list.innerHTML = journey.entries.slice().sort((a, b) => b.date.localeCompare(a.date)).map(entry => {
    const review = entry.kind === "review";
    const detail = review ? entry.notes : entry.progress;
    return `<li class="${review ? "review-entry" : ""}">
      <div class="entry-heading">
        <time>${escapeHtml(entry.date || "此前记录 · 日期未知")}</time>
        ${review ? `<div class="row-actions">
          <button type="button" class="text-button" data-action="edit-review" data-id="${escapeHtml(entry.id)}">编辑</button>
          <button type="button" class="text-button delete" data-action="delete-review" data-id="${escapeHtml(entry.id)}">删除</button>
        </div>` : ""}
      </div>
      <strong>${review ? "面试复盘 · " + escapeHtml(entry.round) : escapeHtml(entry.status)}</strong>
      ${detail ? `<p>${escapeHtml(detail)}</p>` : ""}
      ${review && entry.next ? `<p class="next-step">下次准备 · ${escapeHtml(entry.next)}</p>` : ""}
    </li>`;
  }).join("");
  if (!journey.entries.length) list.textContent = "暂无历史记录。保存状态变更或面试复盘后会显示在这里。";
}

function openJourney(record) {
  if (!CAN_EDIT || !record) return;
  document.querySelector("#journey-title").textContent = `${record.company} · ${record.role}`;
  const dateLabel = record.status === "待投递" ? "计划日期" : "投递日期";
  document.querySelector("#journey-status").textContent =
    `当前 · ${record.status}${record.date ? `　${dateLabel} ${record.date}` : ""}`;
  document.querySelector("#journey-progress").textContent = record.progress || "";
  elements.journey.showModal();
  try {
    journey = { record, entries: readJourney(record.id) };
    renderJourney();
  } catch {
    elements.journey.close();
    showToast("无法读取本地时间线，已保留原数据");
  }
}

function openReview(entry) {
  elements.review.reset();
  elements.review.hidden = false;
  elements.review.dataset.id = entry?.id || "";
  const date = document.querySelector("#review-date");
  date.max = localDate();
  date.value = entry?.date || date.max;
  for (const key of ["round", "notes", "next"]) {
    document.querySelector(`#review-${key}`).value = entry?.[key] || "";
  }
  document.querySelector("#review-round").focus();
}

function saveJourney(entries) {
  if (!CAN_EDIT) return;
  try {
    const id = journey.record.id;
    if (JSON.stringify(readJourney(id)) !== JSON.stringify(journey.entries)) {
      showJourneyError("时间线已在其他页面更新。请先复制正在填写的文字，重新打开后再保存。");
      return;
    }
    localStorage.setItem(journeyKey(id), JSON.stringify(entries));
  } catch {
    showJourneyError("复盘未保存，请检查浏览器存储权限和剩余空间。");
    return;
  }
  journey.entries = entries;
  renderJourney();
}

elements.review.addEventListener("submit", event => {
  event.preventDefault();
  const id = elements.review.dataset.id;
  const entry = { id: id || crypto.randomUUID(), kind: "review" };
  for (const key of ["date", "round", "notes", "next"]) {
    entry[key] = document.querySelector(`#review-${key}`).value.trim();
  }
  if (!entry.round || !entry.notes) {
    showJourneyError("请填写面试轮次和复盘内容。");
    return;
  }
  saveJourney(id
    ? journey.entries.map(item => item.id === id ? entry : item)
    : [entry, ...journey.entries]);
});

function canCloseJourney() {
  return elements.review.hidden || confirm("放弃当前未保存的复盘？");
}

elements.journey.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!CAN_EDIT || !button) return;
  const { action, id } = button.dataset;
  if (action === "close-journey" && canCloseJourney()) elements.journey.close();
  if (action === "cancel-review") renderJourney();
  if (action === "add-review") openReview();
  if (action === "edit-review") openReview(journey.entries.find(item => item.id === id));
  if (action === "delete-review" && confirm("删除这条面试复盘？该操作无法撤销。")) {
    saveJourney(journey.entries.filter(item => item.id !== id));
  }
  if (action === "export-journey") {
    downloadFile(new Blob([JSON.stringify(journey, null, 2)], { type: "application/json" }),
      `私密复盘-${journey.record.company}-${localDate()}.json`);
  }
});

elements.journey.addEventListener("cancel", event => {
  if (!canCloseJourney()) event.preventDefault();
});

let toastTimer;
function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.remove("show"), 2200);
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const { action, id } = target.dataset;
  if (action === "add") openForm();
  if (action === "journey") openJourney(state.records.find(record => record.id === id));
  if (action === "edit") openForm(state.records.find((record) => record.id === id));
  if (action === "delete") requestDelete(id);
  if (action === "close") elements.dialog.close();
  if (action === "cancel-delete") elements.deleteDialog.close();
});

elements.search.addEventListener("input", (event) => { state.query = event.target.value; render(); });
elements.statusFilter.addEventListener("change", (event) => { state.status = event.target.value; render(); });
elements.typeFilter.addEventListener("change", (event) => { state.type = event.target.value; render(); });
elements.form.addEventListener("submit", handleSubmit);
document.querySelector("#confirm-delete").addEventListener("click", confirmDelete);
document.querySelector("#export-button").addEventListener("click", exportCsv);
document.querySelectorAll(".sort-button").forEach((button) => button.addEventListener("click", () => {
  const nextKey = button.dataset.sort;
  state.sortDirection = state.sortKey === nextKey && state.sortDirection === "asc" ? "desc" : "asc";
  state.sortKey = nextKey;
  render();
}));

async function refreshPublicRecords() {
  const previous = JSON.stringify(state.records);
  const latest = await loadRecords();
  if (JSON.stringify(latest) !== previous) {
    state.records = latest;
    render();
    showToast("投递记录已自动更新");
  }
}

async function initialize() {
  configureAccessMode();
  try {
    state.records = await loadRecords();
    render();
  } catch {
    document.querySelectorAll('[data-action="add"]').forEach((button) => { button.hidden = true; });
    setSyncStatus("无法读取记录，已暂停编辑", "error");
    elements.empty.hidden = false;
    elements.empty.textContent = "记录读取失败。请检查浏览器存储权限，保留现有数据后重新打开。";
    return;
  }
  if (!CAN_EDIT) setInterval(refreshPublicRecords, PUBLIC_REFRESH_INTERVAL);
}

initialize();
