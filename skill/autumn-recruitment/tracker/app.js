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

function storeChanges(records) {
  if (!CAN_EDIT) return false;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    state.records = records;
    return true;
  } catch {
    const message = "未保存，请允许浏览器存储或释放空间后重试";
    setSyncStatus(message, "error");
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
      <td class="company-cell" title="${escapeHtml(record.company)}">${escapeHtml(record.company)}</td>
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
  if (!storeChanges(next)) return;
  elements.dialog.close();
  await finishChange(existingIndex >= 0 ? "记录已更新" : "记录已添加");
}

function requestDelete(id) {
  state.pendingDeleteId = id;
  elements.deleteDialog.showModal();
}

async function confirmDelete() {
  if (!storeChanges(state.records.filter((record) => record.id !== state.pendingDeleteId))) return;
  state.pendingDeleteId = null;
  elements.deleteDialog.close();
  await finishChange("记录已删除");
}

function exportCsv() {
  const headers = ["公司", "岗位", "类型", "状态", "投递日期", "面试进展", "地点", "投递入口", "备注"];
  const keys = ["company", "role", "type", "status", "date", "progress", "location", "website", "notes"];
  const rows = filteredRecords().map((record) => keys.map((key) => `"${String(record[key] || "").replaceAll('"', '""')}"`).join(","));
  const blob = new Blob(["\ufeff" + [headers.join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `秋招投递记录-${localDate()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
  showToast(`已导出 ${rows.length} 条记录`);
}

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
