import {
  NA_DENSITIES,
  NA_FONT_SCALES,
  NA_LOCALES,
  NA_PANEL_SCHEMES,
  NA_THEMES,
  attachPointerDrag,
  copyTextToClipboard,
  createAppearanceController,
  createLiveCommand,
  createNaId,
  loadI18nJson,
  t,
} from "/na/js/na-core.mjs";
import { initTooltips } from "/na/js/na-tooltip.mjs";
import { initShell } from "/na/js/na-shell.mjs";
import { mountStandaloneRibbon } from "/na/js/na-ribbon.mjs";
import { attachTable } from "/na/js/na-table.mjs";
import { mountTimeline } from "/na/js/na-timeline.mjs";
import { mountGraph } from "/na/js/na-graph.mjs";
import { mountImageViewer } from "/na/js/na-image-viewer.mjs";

const STORAGE_PREFIX = "na.controllerdemo";
const DOCK_MIN = 260;
const DOCK_MAX = 680;
const MAX_LOGS = 32;
const PAGE_ID = createNaId("cd");

const appearance = createAppearanceController({
  storagePrefix: STORAGE_PREFIX,
  defaults: { theme: "cream", density: "nano", fontScale: "md", panelScheme: "compact", tooltips: true, language: "ru" },
});

const $ = (id) => document.getElementById(id);

const state = {
  activeView: "info",
  wsEnabled: true,
  httpEnabled: false,
  sseEnabled: true,
  wsConnected: false,
  wsSocket: null,
  wsReconnectTimer: null,
  httpTimer: null,
  sseSource: null,
  sseRxCount: 0,
  lastDataAt: 0,
  lastSource: "none",
  lastWsAt: 0,
  lastHttpAt: 0,
  httpEchoMethod: "GET",
  stripDriver: "RMT",
  stripEffect: "rainbow",
  expMode: "pulse",
  snapshot: null,
  info: null,
  keys: [],
  logs: [],
  captures: [],
  activePair: "exact",
  pendingRevokeSlot: null,
  tasksTableApi: null,
  graphApi: null,
  graphHasData: false,
  timelineApi: null,
  viewerApi: null,
  simPaused: false,
  isUserAdjustingStrip: false,
};

const shellApi = initShell($("appShell"), { storagePrefix: STORAGE_PREFIX });
initTooltips({ document, gap: 32, hoverDelayMs: 180 });

// ---------- Helpers ----------
const loadedLocales = new Set();
const loadingLocales = new Map();
let isBooted = false;

function fmtText(key, vars = {}, fallback = "") {
  let text = t(key, fallback);
  for (const [name, value] of Object.entries(vars)) {
    text = text.replaceAll(`{${name}}`, String(value ?? ""));
  }
  return text;
}

async function ensureLocaleLoaded(lang) {
  const code = String(lang || "ru").trim().toLowerCase() || "ru";
  if (loadedLocales.has(code)) return true;
  if (loadingLocales.has(code)) return loadingLocales.get(code);
  const task = (async () => {
    try {
      await loadI18nJson(code, `/na/i18n/${code}.json`);
      const ok = await loadI18nJson(code, `/i18n/${code}.json`);
      if (ok) {
        loadedLocales.add(code);
        return true;
      }
      pushLog("warning", `i18n fetch failed for '${code}' (/i18n/${code}.json)`);
      return false;
    } catch (err) {
      pushLog("warning", `i18n load error for '${code}': ${err?.message || err}`);
      return false;
    } finally {
      loadingLocales.delete(code);
    }
  })();
  loadingLocales.set(code, task);
  return task;
}

function fmtBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b >= 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${Math.round(b)} B`;
}

function fmtUptime(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const sec = String(s % 60).padStart(2, "0");
  return `${h}:${m}:${sec}`;
}

function nowStamp() {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function pushLog(level, message) {
  state.logs.unshift({ time: nowStamp(), level, message: String(message) });
  if (state.logs.length > MAX_LOGS) state.logs.length = MAX_LOGS;
  renderNotifySlot();
}

function openDialog(id) {
  const dlg = $(id);
  if (dlg && !dlg.open) {
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
  }
}

function closeDialog(id) {
  const dlg = $(id);
  if (dlg && dlg.open) {
    if (typeof dlg.close === "function") dlg.close();
    else dlg.removeAttribute("open");
  }
}

function renderNotifySlot() {
  const slot = $("btnNotifySlot");
  const count = $("notifyCount");
  const text = $("notifyLastText");
  const icon = $("notifyIcon");
  if (!slot || !count || !text || !icon) return;
  count.textContent = String(state.logs.length);
  if (state.logs.length === 0) {
    slot.dataset.severity = "info";
    text.textContent = t("common.ready", "Ready");
    icon.className = "ti ti-bell";
    return;
  }
  const latest = state.logs[0];
  slot.dataset.severity = latest.level;
  text.textContent = latest.message;
  icon.className = latest.level === "danger"
    ? "ti ti-alert-circle"
    : latest.level === "warning"
      ? "ti ti-alert-triangle"
      : latest.level === "success"
        ? "ti ti-circle-check"
        : "ti ti-info-circle";
  const body = $("notifyTableBody");
  if (body) {
    body.replaceChildren(...state.logs.map((entry) => {
      const tr = document.createElement("tr");
      const tdT = document.createElement("td");
      tdT.className = "na-mono";
      tdT.textContent = entry.time;
      const tdL = document.createElement("td");
      tdL.className = `na-status-${entry.level}`;
      tdL.textContent = entry.level;
      const tdM = document.createElement("td");
      tdM.textContent = entry.message;
      tr.append(tdT, tdL, tdM);
      return tr;
    }));
  }
}

// ---------- Appearance Menu ----------
function renderAppearanceMenu() {
  const host = $("appearancePopover");
  if (!host) return;
  const st = appearance.getState();

  const makeItem = (label, active, onClick, iconHtml, dataAttrs = {}) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "na-appearance-item";
    btn.setAttribute("aria-checked", String(active));
    for (const [k, v] of Object.entries(dataAttrs)) {
      btn.setAttribute(k, v);
    }
    const iconSpan = document.createElement("span");
    iconSpan.innerHTML = iconHtml;
    const textSpan = document.createElement("span");
    textSpan.textContent = label;
    const checkSpan = document.createElement("span");
    checkSpan.className = "na-appearance-check";
    if (active) checkSpan.innerHTML = '<i class="ti ti-check" aria-hidden="true"></i>';
    btn.append(iconSpan, textSpan, checkSpan);
    btn.addEventListener("click", onClick);
    return btn;
  };

  host.replaceChildren();

  const secThemes = document.createElement("div");
  const titleThemes = document.createElement("div");
  titleThemes.className = "na-appearance-section-title";
  titleThemes.textContent = t("appearanceThemesTitle", "Themes (14)");
  const grid = document.createElement("div");
  grid.className = "na-appearance-grid";
  for (const th of NA_THEMES) {
    const iconHtml = th.svg
      ? `<img class="na-theme-svg" src="/na/assets/icons/svg/${th.svg}" alt="" />`
      : `<i class="${th.icon}" aria-hidden="true"></i>`;
    grid.appendChild(makeItem(t(`theme.${th.id}`, th.en), st.theme === th.id, () => appearance.setTheme(th.id), iconHtml, { "data-na-theme-choice": th.id }));
  }
  secThemes.append(titleThemes, grid);

  const secDensity = document.createElement("div");
  const titleDensity = document.createElement("div");
  titleDensity.className = "na-appearance-section-title";
  titleDensity.textContent = t("appearanceDensityTitle", "Density");
  const dList = document.createElement("div");
  dList.className = "na-appearance-list";
  for (const d of NA_DENSITIES) {
    dList.appendChild(makeItem(t(`density.${d.id}`, d.en), st.density === d.id, () => appearance.setDensity(d.id), `<i class="${d.icon}" aria-hidden="true"></i>`, { "data-na-density-choice": d.id }));
  }
  secDensity.append(titleDensity, dList);

  const secFont = document.createElement("div");
  const titleFont = document.createElement("div");
  titleFont.className = "na-appearance-section-title";
  titleFont.textContent = t("appearanceFontTitle", "Font Size");
  const fGrid = document.createElement("div");
  fGrid.className = "na-appearance-grid";
  for (const fs of NA_FONT_SCALES) {
    fGrid.appendChild(makeItem(t(`font.${fs.id}`, fs.en), st.fontScale === fs.id, () => appearance.setFontScale(fs.id), '<i class="ti ti-text-size" aria-hidden="true"></i>', { "data-na-font-choice": fs.id }));
  }
  secFont.append(titleFont, fGrid);

  const secScheme = document.createElement("div");
  const titleScheme = document.createElement("div");
  titleScheme.className = "na-appearance-section-title";
  titleScheme.textContent = t("appearanceSchemeTitle", "Panel Scheme");
  const sList = document.createElement("div");
  sList.className = "na-appearance-list";
  for (const sc of NA_PANEL_SCHEMES) {
    const sample = `<span class="na-panel-scheme-sample" data-sample="${sc.id}"><i></i><i></i></span>`;
    sList.appendChild(makeItem(t(`scheme.${sc.id}`, sc.en), st.panelScheme === sc.id, () => appearance.setPanelScheme(sc.id), sample, { "data-na-scheme-choice": sc.id }));
  }
  secScheme.append(titleScheme, sList);

  const secTips = document.createElement("div");
  const titleTips = document.createElement("div");
  titleTips.className = "na-appearance-section-title";
  titleTips.textContent = t("appearanceTooltipsTitle", "Tooltips");
  const tipsItem = makeItem(
    st.tooltips ? t("appearanceTooltipsEnabled", "Enabled") : t("appearanceTooltipsDisabled", "Disabled"),
    st.tooltips,
    () => appearance.setTooltips(!st.tooltips),
    '<i class="ti ti-help-circle" aria-hidden="true"></i>',
  );
  secTips.append(titleTips, tipsItem);

  const secLang = document.createElement("div");
  const titleLang = document.createElement("div");
  titleLang.className = "na-appearance-section-title";
  titleLang.textContent = t("appearanceLanguageTitle", "Language");
  const lGrid = document.createElement("div");
  lGrid.className = "na-appearance-grid";
  for (const loc of NA_LOCALES) {
    lGrid.appendChild(
      makeItem(`${loc.label} · ${loc.name}`, st.language === loc.id, () => appearance.setLanguage(loc.id), '<i class="ti ti-world" aria-hidden="true"></i>', { "data-na-lang-choice": loc.id }),
    );
  }
  secLang.append(titleLang, lGrid);

  host.append(secThemes, secDensity, secFont, secScheme, secLang, secTips);
}

let lastAppliedLang = appearance.getState().language;

function applyLanguage(options = {}) {
  const { rebuildRibbon = false } = options;
  const lang = appearance.getState().language;
  document.documentElement.lang = lang;
  $("btnLang").textContent = lang.toUpperCase();
  for (const el of document.querySelectorAll("[data-i18n]")) {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key, el.textContent);
  }
  for (const el of document.querySelectorAll("[data-i18n-aria-label]")) {
    const key = el.getAttribute("data-i18n-aria-label");
    if (key) el.setAttribute("aria-label", t(key, el.getAttribute("aria-label") || ""));
  }
  const pauseSpan = $("btnSimPause")?.querySelector("span");
  if (pauseSpan) {
    pauseSpan.textContent = state.snapshot?.paused ? t("resume", "Resume") : t("pause", "Pause");
  }
  renderAppearanceMenu();
  renderNotifySlot();
  updateLinkBadge();
  if (state.keys.length) renderKeys();
  if (state.info) renderPassport();
  if (state.snapshot) {
    renderCpuChart(state.snapshot);
    const expBadge = $("expStatusBadge");
    if (expBadge) expBadge.textContent = state.snapshot.experiment.running ? t("status.running", "running") : t("status.idle", "idle");
    const faultBadge = $("simFaultBadge");
    if (faultBadge && !state.snapshot.force503Active && state.snapshot.paused) {
      faultBadge.textContent = t("status.paused", "PAUSED");
    }
  }
  if (state.graphApi && state.snapshot) updateGraph(state.snapshot);
  if (state.timelineApi && state.snapshot) updateTimeline(state.snapshot);
  if (rebuildRibbon && isBooted && shellMode !== "classic") applyShellMode(shellMode, false);
}

appearance.onChange((next) => {
  const langChanged = next.language !== lastAppliedLang;
  lastAppliedLang = next.language;
  applyLanguage({ rebuildRibbon: langChanged });
  if (!loadedLocales.has(next.language)) {
    void ensureLocaleLoaded(next.language).then((ok) => {
      if (ok && appearance.getState().language === next.language) {
        applyLanguage({ rebuildRibbon: true });
      }
    });
  }
});

// ---------- Navigation ----------
function setActiveView(viewId) {
  const allowed = ["info", "transport", "experiments", "events", "keys", "settings"];
  const next = allowed.includes(viewId) ? viewId : "info";
  state.activeView = next;
  for (const sec of document.querySelectorAll(".cd-view")) {
    sec.classList.toggle("is-active", sec.id === `view-${next}`);
  }
  for (const link of document.querySelectorAll(".na-nav-link[data-view]")) {
    link.classList.toggle("active", link.dataset.view === next);
  }
  if (next === "transport") ensureGraphMounted();
  if (next === "events") {
    ensureTimelineMounted();
    ensureViewerMounted();
  }
  if (next === "keys") void fetchKeys();
}

// ---------- Link Status & Channels (NO silent HTTP fallback!) ----------
function updateLinkBadge() {
  const badge = $("linkStateBadge");
  const now = Date.now();
  const wsLive = state.wsEnabled && state.wsConnected;
  const httpFresh = state.httpEnabled && (now - state.lastHttpAt < 3500);

  let code = "nodata";
  let label = t("status.noData", "No data");
  if (wsLive && httpFresh) {
    code = "ws-http";
    label = "WS + HTTP";
  } else if (wsLive) {
    code = "ws";
    label = "WS LIVE";
  } else if (httpFresh) {
    code = "http";
    label = "HTTP LIVE";
  } else if (state.lastDataAt > 0 && now - state.lastDataAt > 4000) {
    code = "stale";
    label = t("status.stale", "Stale");
  } else if (state.lastSource === "snapshot" && state.lastDataAt > 0) {
    code = "snapshot";
    label = t("status.snapshot", "Snapshot");
  } else if (state.lastDataAt > 0) {
    code = "stale";
    label = t("status.stale", "Stale");
  }

  badge.dataset.state = code;
  badge.textContent = label;
  $("wsEchoStatus").textContent = wsLive ? t("status.wsConnected", "connected") : t("status.wsClosed", "closed");
  $("wsEchoStatus").className = `na-chip ${wsLive ? "na-chip-success" : "na-chip-danger"}`;
}

function syncChannelButtons() {
  $("btnChWs").setAttribute("aria-pressed", String(state.wsEnabled));
  $("btnChHttp").setAttribute("aria-pressed", String(state.httpEnabled));
  $("btnChSse").setAttribute("aria-pressed", String(state.sseEnabled));
}

function connectWs() {
  disconnectWs(false);
  if (!state.wsEnabled) return;
  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${proto}//${location.host}/ws?page_id=${encodeURIComponent(PAGE_ID)}`);
  ws.binaryType = "arraybuffer";
  state.wsSocket = ws;

  ws.addEventListener("open", () => {
    state.wsConnected = true;
    pushLog("success", "WebSocket connected (/ws)");
    updateLinkBadge();
  });

  ws.addEventListener("message", (ev) => {
    if (ev.data instanceof ArrayBuffer) {
      const bytes = new Uint8Array(ev.data);
      const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join(" ");
      $("wsEchoOut").textContent = `Binary echo (${bytes.length} B): ${hex}`;
      pushLog("info", `WS binary echo ${bytes.length} B`);
      return;
    }
    try {
      const msg = JSON.parse(String(ev.data));
      if (msg.type === "summary" && msg.data) {
        state.lastWsAt = Date.now();
        state.lastDataAt = state.lastWsAt;
        state.lastSource = "ws";
        applySnapshot(msg.data);
      } else if (msg.type === "echo.response") {
        $("wsEchoOut").textContent = JSON.stringify(msg, null, 2);
      }
    } catch (err) {
      $("wsEchoOut").textContent = `Parse error: ${err.message}`;
    }
  });

  ws.addEventListener("close", () => {
    if (state.wsSocket === ws) {
      state.wsSocket = null;
      state.wsConnected = false;
      updateLinkBadge();
      if (state.wsEnabled) {
        pushLog("warning", "WS closed (no silent HTTP fallback); retrying in 2.5s");
        clearTimeout(state.wsReconnectTimer);
        state.wsReconnectTimer = setTimeout(connectWs, 2500);
      }
    }
  });

  ws.addEventListener("error", () => {
    state.wsConnected = false;
    updateLinkBadge();
  });
}

function disconnectWs(clearTimer = true) {
  if (clearTimer) {
    clearTimeout(state.wsReconnectTimer);
    state.wsReconnectTimer = null;
  }
  const ws = state.wsSocket;
  state.wsSocket = null;
  state.wsConnected = false;
  if (ws) {
    ws.close();
  }
  updateLinkBadge();
}

async function fetchSummarySnapshot(sourceTag = "http") {
  try {
    const res = await fetch("/api/v1/summary", { cache: "no-store" });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({ message: res.statusText }));
      pushLog("danger", `GET /api/v1/summary HTTP ${res.status}: ${errBody.message || res.statusText}`);
      updateLinkBadge();
      return;
    }
    const snap = await res.json();
    const now = Date.now();
    state.lastDataAt = now;
    if (sourceTag === "http") state.lastHttpAt = now;
    state.lastSource = sourceTag;
    applySnapshot(snap);
  } catch (err) {
    pushLog("danger", `HTTP fetch error: ${err.message}`);
    updateLinkBadge();
  }
}

function syncHttpPoller() {
  if (state.httpTimer) {
    clearInterval(state.httpTimer);
    state.httpTimer = null;
  }
  if (state.httpEnabled) {
    void fetchSummarySnapshot("http");
    state.httpTimer = setInterval(() => void fetchSummarySnapshot("http"), 1000);
  }
  updateLinkBadge();
}

function connectSse() {
  disconnectSse();
  if (!state.sseEnabled) return;
  const es = new EventSource(`/api/v1/events?page_id=${encodeURIComponent(PAGE_ID)}`);
  state.sseSource = es;
  es.addEventListener("diagnostic", () => {
    state.sseRxCount += 1;
    $("mSseVal").textContent = String(state.sseRxCount);
  });
  es.addEventListener("error", () => {
    if (state.sseEnabled) {
      pushLog("warning", "SSE stream interrupted; browser EventSource will retry");
    }
  });
}

function disconnectSse() {
  if (state.sseSource) {
    state.sseSource.close();
    state.sseSource = null;
  }
}

// ---------- Rendering ----------
function renderSparkline(svgEl, values, colorVar, minV = 0, maxV = 100) {
  if (!svgEl || !Array.isArray(values) || values.length < 2) return;
  const w = Number(svgEl.viewBox.baseVal.width) || 64;
  const h = Number(svgEl.viewBox.baseVal.height) || 18;
  const span = Math.max(1, maxV - minV);
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - 2 - (Math.max(minV, Math.min(maxV, v)) - minV) / span * (h - 4);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  svgEl.innerHTML = `<polyline fill="none" stroke="var(${colorVar})" stroke-width="1.5" points="${pts}" />`;
}

function renderCpuChart(snap) {
  const svg = $("cpuHistoryChart");
  const legend = $("cpuLegend");
  if (!svg || !snap) return;
  const w = 640;
  const h = 165;
  const padL = 32;
  const padR = 8;
  const padT = 8;
  const padB = 18;
  const pw = w - padL - padR;
  const ph = h - padT - padB;

  let out = "";
  for (let p = 0; p <= 100; p += 25) {
    const y = padT + ph - (p / 100) * ph;
    out += `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="var(--na-border-light)" stroke-width="1" />`;
    out += `<text x="${padL - 4}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--na-fg-muted)">${p}</text>`;
  }

  const colors = ["var(--na-accent-solid)", "var(--na-info-solid)"];
  const coresHist = snap.cpuHistoryCores || [];
  let legendHtml = "";
  coresHist.forEach((arr, idx) => {
    if (!arr || arr.length < 2) return;
    const pts = arr.map((v, i) => {
      const x = padL + (i / (arr.length - 1)) * pw;
      const y = padT + ph - (Math.max(0, Math.min(100, v)) / 100) * ph;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
    out += `<polyline fill="none" stroke="${colors[idx % colors.length]}" stroke-width="2" points="${pts}" />`;
    legendHtml += `<span><i class="cd-legend-dot" style="background:${colors[idx % colors.length]}"></i>CPU${idx}: ${(snap.cpuCorePercents[idx] ?? 0).toFixed(1)}%</span>`;
  });

  svg.innerHTML = out;
  legend.innerHTML = legendHtml;
}

function renderTasksDock(tasks) {
  const body = $("tasksTableBody");
  if (!body || !Array.isArray(tasks)) return;
  const query = ($("tasksSearch").value || "").trim().toLowerCase();
  const filtered = tasks.filter((row) => !query || row.name.toLowerCase().includes(query) || row.state.toLowerCase().includes(query));
  // Pinned IDLE* tasks first
  filtered.sort((a, b) => Number(b.isPinned) - Number(a.isPinned) || a.name.localeCompare(b.name));
  $("dockCount").textContent = String(filtered.length);

  body.replaceChildren(...filtered.map((task) => {
    const tr = document.createElement("tr");
    if (task.isPinned) tr.classList.add("cd-row-pinned");
    if (task.stackFreeBytes < 512) tr.classList.add("cd-row-low-stack");

    const tdName = document.createElement("td");
    tdName.textContent = task.name;
    tdName.setAttribute("data-na-value", task.name);
    const tdState = document.createElement("td");
    tdState.textContent = task.state;
    const tdCore = document.createElement("td");
    tdCore.textContent = String(task.core);
    tdCore.setAttribute("data-na-value", String(task.core));
    const tdCpu = document.createElement("td");
    tdCpu.textContent = `${task.cpuPercent.toFixed(1)}%`;
    tdCpu.setAttribute("data-na-value", String(task.cpuPercent));
    const tdStack = document.createElement("td");
    tdStack.className = "cd-col-stack";
    tdStack.textContent = `${task.stackFreeBytes} B`;
    tdStack.setAttribute("data-na-value", String(task.stackFreeBytes));

    tr.append(tdName, tdState, tdCore, tdCpu, tdStack);
    return tr;
  }));

  state.tasksTableApi?.refresh();
}

function renderPassport() {
  const body = $("passportTableBody");
  if (!body || !state.info) return;
  const inf = state.info;
  const rows = [
    ["Chip", inf.chip],
    ["Profile", inf.displayName],
    ["Cores / Clock", `${inf.cores} × ${inf.cpuMhz} MHz`],
    ["Internal RAM", fmtBytes(inf.internalRamBytes)],
    ["PSRAM", inf.psramBytes > 0 ? fmtBytes(inf.psramBytes) : "None"],
    ["Flash", fmtBytes(inf.flashBytes)],
    ["MAC", inf.mac],
    ["IP", inf.ip],
    ["Firmware", `${inf.firmware} (${inf.build})`],
    ["Strip Drivers", inf.stripDrivers],
  ];
  body.replaceChildren(...rows.map(([k, v]) => {
    const tr = document.createElement("tr");
    const tdK = document.createElement("td");
    tdK.textContent = k;
    const tdV = document.createElement("td");
    tdV.className = "na-mono";
    tdV.textContent = String(v);
    tr.append(tdK, tdV);
    return tr;
  }));
}

function renderStripPixels(pixels) {
  const host = $("stripPixels");
  if (!host || !Array.isArray(pixels)) return;
  if (host.children.length !== pixels.length) {
    host.replaceChildren(...pixels.map(() => {
      const d = document.createElement("div");
      d.className = "cd-strip-px";
      return d;
    }));
  }
  pixels.forEach((hex, idx) => {
    host.children[idx].style.background = hex;
  });
}

function applySnapshot(snap) {
  const prevProfile = state.snapshot?.profileId;
  state.snapshot = snap;
  state.simPaused = !!snap.paused;

  $("chipBadge").textContent = snap.chip;
  $("footerSeq").textContent = `seq #${snap.sequence}`;
  $("mCpuVal").textContent = `${snap.cpuTotalPercent.toFixed(1)}%`;
  $("mRamVal").textContent = fmtBytes(snap.ramFreeBytes);
  $("mUpVal").textContent = fmtUptime(snap.uptimeSeconds);
  $("mTasksVal").textContent = String(snap.tasks.length);
  $("mWsVal").textContent = `${snap.wsMessagesTx}/${snap.wsMessagesRx}`;
  $("mRssiVal").textContent = `${snap.rssiDbm} dBm`;

  const bars = snap.rssiDbm > -58 ? 5 : snap.rssiDbm > -68 ? 4 : snap.rssiDbm > -76 ? 3 : snap.rssiDbm > -84 ? 2 : 1;
  $("mRssiIcon").className = `ti ti-antenna-bars-${bars}`;

  renderSparkline($("mCpuSpark"), snap.cpuHistoryTotal, "--na-accent-solid", 0, 100);
  renderSparkline($("mRamSpark"), snap.ramFreeHistoryBytes, "--na-info-solid", 0, snap.ramTotalBytes);

  const kPct = (snap.ramUsedKernelBytes / snap.ramTotalBytes) * 100;
  const bPct = (snap.ramUsedBuffersBytes / snap.ramTotalBytes) * 100;
  const tPct = (snap.ramUsedTasksBytes / snap.ramTotalBytes) * 100;
  $("mRamSegKernel").style.width = $("infoRamKernel").style.width = `${kPct.toFixed(1)}%`;
  $("mRamSegBuffers").style.width = $("infoRamBuffers").style.width = `${bPct.toFixed(1)}%`;
  $("mRamSegTasks").style.width = $("infoRamTasks").style.width = `${tPct.toFixed(1)}%`;

  renderCpuChart(snap);

  const memRows = [
    ["Total Internal", fmtBytes(snap.ramTotalBytes)],
    ["Free Internal", fmtBytes(snap.ramFreeBytes)],
    ["Kernel", fmtBytes(snap.ramUsedKernelBytes)],
    ["Buffers", fmtBytes(snap.ramUsedBuffersBytes)],
    ["Tasks / Heap", fmtBytes(snap.ramUsedTasksBytes)],
    ["PSRAM Free / Total", snap.psramTotalBytes > 0 ? `${fmtBytes(snap.psramFreeBytes)} / ${fmtBytes(snap.psramTotalBytes)}` : "N/A"],
  ];
  $("memTableBody").replaceChildren(...memRows.map(([k, v]) => {
    const tr = document.createElement("tr");
    const tdK = document.createElement("td");
    tdK.textContent = k;
    const tdV = document.createElement("td");
    tdV.className = "na-mono";
    tdV.textContent = v;
    tr.append(tdK, tdV);
    return tr;
  }));

  $("qFilling").textContent = String(snap.queueFilling);
  $("qQueued").textContent = String(snap.queueQueued);
  $("qActive").textContent = String(snap.queueActive);
  $("qPeak").textContent = String(snap.queuePeak);
  $("qDropped").textContent = String(snap.queueDropped);
  $("transportCounters").textContent = `HTTP ${snap.httpRequests} · WS conn ${snap.wsConnections} · WS tx/rx ${snap.wsMessagesTx}/${snap.wsMessagesRx} · SSE ${snap.sseClients} (${snap.sseEventsTx})`;

  $("txDiagTableBody").replaceChildren(...[
    ["filling", snap.queueFilling],
    ["queued", snap.queueQueued],
    ["active", snap.queueActive],
    ["peak", snap.queuePeak],
    ["dropped", snap.queueDropped],
    ["force503", snap.force503Active ? fmtText("status.activeForce503", { ms: snap.force503RemainingMs }, `ACTIVE (${snap.force503RemainingMs} ms)`) : t("status.inactive", "inactive")],
  ].map(([k, v]) => {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.textContent = k;
    const td = document.createElement("td");
    td.className = "na-mono";
    td.textContent = String(v);
    tr.append(th, td);
    return tr;
  }));

  const simChip = $("simStatusChip");
  simChip.textContent = snap.force503Active ? `HTTP 503 (${Math.ceil(snap.force503RemainingMs / 1000)}s)` : snap.scenario;
  simChip.className = `na-chip ${snap.force503Active ? "na-chip-danger" : snap.scenario === "normal" ? "na-chip-success" : "na-chip-warning"}`;

  const faultBadge = $("simFaultBadge");
  faultBadge.textContent = snap.force503Active ? `503 · ${Math.ceil(snap.force503RemainingMs / 1000)}s` : (snap.paused ? t("status.paused", "PAUSED") : "OK");
  faultBadge.className = `na-chip ${snap.force503Active ? "na-chip-danger" : snap.paused ? "na-chip-warning" : "na-chip-success"}`;

  $("btnSimPause").querySelector("span").textContent = snap.paused ? t("resume", "Resume") : t("pause", "Pause");

  for (const btn of document.querySelectorAll("[data-sim-profile]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.simProfile === snap.profileId));
  }
  for (const btn of document.querySelectorAll("[data-sim-scenario]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.simScenario === snap.scenario));
  }

  // LED & Strip live preview
  $("ledFreqLabel").textContent = `${snap.led.frequencyHz} Hz`;
  $("ledPreviewDot").style.opacity = snap.led.enabled ? String(Math.max(0.12, snap.led.dutyPercent / 100)) : "0.08";
  $("stripDriverBadge").textContent = snap.strip.driver;
  renderStripPixels(snap.strip.pixels);

  // Experiment status
  $("expStatusBadge").textContent = snap.experiment.running ? t("status.running", "running") : t("status.idle", "idle");
  $("expStatusBadge").className = `na-chip ${snap.experiment.running ? "na-chip-warning" : "na-chip-info"}`;
  $("expStats").textContent = `${snap.experiment.elapsedSeconds} / ${snap.experiment.durationSeconds}s · pi=${snap.experiment.lastPiEstimate}`;

  renderTasksDock(snap.tasks);
  if (state.graphApi) updateGraph(snap);
  if (state.timelineApi) updateTimeline(snap);
  updateLinkBadge();

  if (prevProfile && prevProfile !== snap.profileId) {
    void fetchInfo();
  }
}

// ---------- Graph (Transport & Lab) ----------
function ensureGraphMounted() {
  if (state.graphApi) return;
  state.graphApi = mountGraph($("transportGraphHost"), {
    layout: "layered",
    strokeScale: "soft",
    showToolbar: true,
    onNodeSelect: (id) => {
      if (id) pushLog("info", `Graph focus node: ${id}`);
    },
  });
  if (state.snapshot) updateGraph(state.snapshot);
}

function updateGraph(snap) {
  if (!state.graphApi) return;
  const wsStatus = state.wsConnected ? "success" : "danger";
  const httpStatus = snap.force503Active ? "danger" : (state.httpEnabled ? "info" : "neutral");
  const sseStatus = state.sseEnabled ? "success" : "neutral";
  const qStatus = snap.queueDropped > 0 || snap.queueQueued > 8 ? "warning" : "info";
  const nodes = [
    { id: "browser", label: "Browser UI", subtitle: `HTTP/ESM · :5190`, status: "accent", group: "client" },
    { id: "ws", label: "WebSocket", subtitle: `${snap.wsMessagesTx}/${snap.wsMessagesRx}`, status: wsStatus, group: "transport" },
    { id: "http", label: "HTTP API", subtitle: `${snap.httpRequests} req`, status: httpStatus, group: "transport" },
    { id: "sse", label: "SSE Stream", subtitle: `${state.sseRxCount} rx`, status: sseStatus, group: "transport" },
    { id: "queue", label: "TX Queue", subtitle: `f:${snap.queueFilling} q:${snap.queueQueued} a:${snap.queueActive}`, status: qStatus, group: "mcu" },
    { id: "core0", label: "CPU Core 0", subtitle: `${(snap.cpuCorePercents[0] ?? 0).toFixed(1)}%`, status: (snap.cpuCorePercents[0] ?? 0) > 80 ? "danger" : "success", group: "mcu" },
  ];
  if (snap.cores > 1) {
    nodes.push({ id: "core1", label: "CPU Core 1", subtitle: `${(snap.cpuCorePercents[1] ?? 0).toFixed(1)}%`, status: (snap.cpuCorePercents[1] ?? 0) > 80 ? "danger" : "success", group: "mcu" });
  }
  const edges = [
    { id: "e1", from: "browser", to: "ws", label: "1 Hz", status: wsStatus },
    { id: "e2", from: "browser", to: "http", label: snap.force503Active ? "503" : "REST", status: httpStatus },
    { id: "e3", from: "browser", to: "sse", label: "diag", status: sseStatus },
    { id: "e4", from: "ws", to: "queue", label: "push", status: wsStatus },
    { id: "e5", from: "http", to: "queue", label: "poll", status: httpStatus },
    { id: "e6", from: "sse", to: "queue", label: "tap", status: sseStatus },
    { id: "e7", from: "queue", to: "core0", label: "sched", status: qStatus },
  ];
  if (snap.cores > 1) {
    edges.push({ id: "e8", from: "queue", to: "core1", label: "sched", status: qStatus });
  }
  const regions = [
    { id: "r-tx", label: "Transports", nodeIds: ["ws", "http", "sse"], tone: "info" },
    { id: "r-mcu", label: snap.chip, nodeIds: snap.cores > 1 ? ["queue", "core0", "core1"] : ["queue", "core0"], tone: "accent" },
  ];
  state.graphApi.setData({ nodes, edges, regions, preserveView: state.graphHasData });
  state.graphHasData = true;
}

// ---------- Timeline & ImageViewer (Events & Camera) ----------
function ensureTimelineMounted() {
  if (state.timelineApi) return;
  state.timelineApi = mountTimeline($("timelineHost"), {
    title: t("timeline.title", "Controller Events"),
    locale: appearance.getState().language,
    timeZone: "UTC",
    height: 150,
    showToolbar: true,
    showNavigator: true,
    onEventSelect: (ev) => {
      if (ev?.label) pushLog("info", `Timeline: ${ev.label} — ${ev.detail || ""}`);
    },
  });
  if (state.snapshot) updateTimeline(state.snapshot);
}

function updateTimeline(snap) {
  if (!state.timelineApi) return;
  const lanes = [
    { id: "system", label: "System", colorToken: "accent" },
    { id: "ws", label: "WebSocket", colorToken: "success" },
    { id: "http", label: "HTTP", colorToken: "danger" },
    { id: "sse", label: "SSE", colorToken: "info" },
    { id: "tx", label: "TX Queue", colorToken: "warning" },
    { id: "rtos", label: "RTOS", colorToken: "danger" },
    { id: "security", label: "Security", colorToken: "neutral" },
  ];
  $("tlCountBadge").textContent = String(snap.events.length);
  state.timelineApi.setData({ lanes, events: snap.events });
}

async function ensureViewerMounted() {
  if (state.viewerApi) return;
  if (state.captures.length === 0) {
    const res = await fetch("/api/v1/captures", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      state.captures = data.captures || [];
    }
  }
  const items = state.captures.map((c) => ({
    id: c.id,
    title: c.title,
    label: c.label,
    url: c.url,
    groupKey: c.group,
    groupLabel: c.group,
  }));
  state.viewerApi = mountImageViewer($("imageViewerHost"), {
    language: appearance.getState().language,
    items,
    compareMode: "split-wipe",
    syncMode: "exact",
    selectedAId: "sensor-raw",
    selectedBId: "sensor-isp",
    showStrip: true,
    stripWidth: 158,
  });
}

function selectCameraPair(kind) {
  state.activePair = kind;
  $("btnPairExact").setAttribute("aria-pressed", String(kind === "exact"));
  $("btnPairTrim").setAttribute("aria-pressed", String(kind === "trim"));
  if (!state.viewerApi) return;
  if (kind === "trim") {
    state.viewerApi.setSyncMode("coupled-trim");
    state.viewerApi.setSelection("lens-ref", "lens-shifted");
    state.viewerApi.setCompareMode("overlay");
  } else {
    state.viewerApi.setSyncMode("exact");
    state.viewerApi.setSelection("sensor-raw", "sensor-isp");
    state.viewerApi.setCompareMode("split-wipe");
  }
}

// ---------- API Keys ----------
async function fetchKeys() {
  const res = await fetch("/api/v1/keys", { cache: "no-store" });
  if (!res.ok) {
    pushLog("danger", `GET /api/v1/keys failed: HTTP ${res.status}`);
    return;
  }
  const data = await res.json();
  state.keys = data.slots || [];
  renderKeys();
}

function renderKeys() {
  const body = $("keysTableBody");
  if (!body) return;
  body.replaceChildren(...state.keys.map((k) => {
    const row = document.createElement("div");
    row.className = "cd-keys-row";
    row.setAttribute("role", "row");

    const chipClass = k.status === "active" ? "na-chip-success" : k.status === "revoked" ? "na-chip-danger" : "";
    const slotEl = document.createElement("span");
    slotEl.className = "na-mono";
    slotEl.textContent = String(k.slot);
    const labelEl = document.createElement("span");
    labelEl.textContent = k.label;
    const statusEl = document.createElement("span");
    const statusKey = k.status === "active" ? "status.keyActive" : k.status === "revoked" ? "status.keyRevoked" : "status.keyEmpty";
    statusEl.innerHTML = `<span class="na-chip ${chipClass}">${t(statusKey, k.status)}</span>`;
    const prefixEl = document.createElement("span");
    prefixEl.className = "na-mono";
    prefixEl.textContent = k.prefix || "—";
    const createdEl = document.createElement("span");
    createdEl.className = "na-mono";
    createdEl.textContent = k.createdAtUtc || "—";
    const usesEl = document.createElement("span");
    usesEl.className = "na-tabular";
    usesEl.textContent = String(k.usageCount);

    const actions = document.createElement("div");
    actions.className = "cd-keys-actions";

    const btnCreate = document.createElement("button");
    btnCreate.type = "button";
    btnCreate.className = "na-btn";
    btnCreate.textContent = t("create", "Create");
    btnCreate.disabled = k.status === "active";
    btnCreate.addEventListener("click", () => void mutateKey(k.slot, "create", k.label));

    const btnRotate = document.createElement("button");
    btnRotate.type = "button";
    btnRotate.className = "na-btn";
    btnRotate.textContent = t("rotate", "Rotate");
    btnRotate.disabled = k.status !== "active";
    btnRotate.addEventListener("click", () => void mutateKey(k.slot, "rotate", k.label));

    const btnRevoke = document.createElement("button");
    btnRevoke.type = "button";
    btnRevoke.className = "na-btn na-btn-danger";
    btnRevoke.textContent = t("revoke", "Revoke");
    btnRevoke.disabled = k.status !== "active";
    btnRevoke.addEventListener("click", () => {
      state.pendingRevokeSlot = k;
      $("revokeConfirmText").textContent = fmtText(
        "revoke.confirmMessage",
        { slot: k.slot, label: k.label, prefix: k.prefix || "—" },
        `Slot #${k.slot} (${k.label}, ${k.prefix || "—"}) will be revoked immediately.`,
      );
      openDialog("dlgRevokeConfirm");
    });

    actions.append(btnCreate, btnRotate, btnRevoke);
    row.append(slotEl, labelEl, statusEl, prefixEl, createdEl, usesEl, actions);
    return row;
  }));
}

async function mutateKey(slot, action, label) {
  const res = await fetch("/api/v1/keys", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slot, action, label }),
  });
  const data = await res.json();
  if (!res.ok) {
    pushLog("danger", `Key #${slot} ${action} failed: ${data.error || res.status}`);
    return;
  }
  state.keys = data.slots || [];
  renderKeys();
  pushLog("success", `Key slot #${slot} -> ${action}`);
  if (data.secret) {
    $("secretRevealInput").value = data.secret;
    $("copySecretStatus").textContent = "";
    openDialog("dlgKeySecret");
  }
}

// ---------- Info & Sim Commands ----------
async function fetchInfo() {
  const res = await fetch("/api/v1/info", { cache: "no-store" });
  if (res.ok) {
    state.info = await res.json();
    renderPassport();
  }
}

async function sendSimCommand(command, value = null, durationMs = null) {
  const res = await fetch("/sim/api/v1/command", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ command, value, durationMs }),
  });
  const data = await res.json();
  if (!res.ok) {
    pushLog("danger", `Sim command '${command}' failed: ${data.error || res.status}`);
    return;
  }
  pushLog("info", `Sim: ${command}${value ? ` = ${value}` : ""}`);
  if (command === "profile" || command === "reset") await fetchInfo();
}

// ---------- Live Coalesced Commands (10 Hz, single in-flight) ----------
const sendStripLive = createLiveCommand(async (payload) => {
  await fetch("/api/v1/strip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}, {
  intervalMs: 100,
  onError: (err) => pushLog("danger", `Strip update error: ${err.message}`),
});

const sendLedLive = createLiveCommand(async (payload) => {
  await fetch("/api/v1/led", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}, {
  intervalMs: 100,
  onError: (err) => pushLog("danger", `LED update error: ${err.message}`),
});

function currentStripPayload() {
  return {
    enabled: $("stripEnabled").checked,
    driver: state.stripDriver,
    effect: state.stripEffect,
    colorHex: $("stripColor").value,
    periodMs: Number($("stripPeriod").value),
    brightnessPercent: Number($("stripBrightness").value),
  };
}

function currentLedPayload() {
  return {
    enabled: $("ledEnabled").checked,
    periodUs: Number($("ledPeriod").value),
    dutyPercent: Number($("ledDuty").value),
  };
}

// ---------- Dock Splitter (attachPointerDrag + Keyboard) ----------
function setDockWidth(px, persist = true) {
  const clamped = Math.max(DOCK_MIN, Math.min(DOCK_MAX, Math.round(px)));
  $("workspaceGrid").style.setProperty("--cd-dock-w", `${clamped}px`);
  if (persist) {
    try { localStorage.setItem(`${STORAGE_PREFIX}.dockW`, String(clamped)); } catch { /* ignore */ }
  }
}

function bindDockSplitter() {
  try {
    const saved = Number(localStorage.getItem(`${STORAGE_PREFIX}.dockW`));
    if (Number.isFinite(saved) && saved >= DOCK_MIN) setDockWidth(saved, false);
  } catch { /* ignore */ }

  attachPointerDrag($("dockSplitter"), {
    onStart: () => {
      const w = $("tasksDock").getBoundingClientRect().width;
      return { startW: w };
    },
    onMove: ({ totalDx, context }) => {
      if (!context) return;
      setDockWidth(context.startW - totalDx, false);
    },
    onEnd: () => {
      setDockWidth($("tasksDock").getBoundingClientRect().width, true);
    },
    onKeyStep: ({ key, shiftKey }) => {
      const step = shiftKey ? 32 : 12;
      const cur = $("tasksDock").getBoundingClientRect().width;
      if (key === "ArrowLeft") setDockWidth(cur + step, true);
      if (key === "ArrowRight") setDockWidth(cur - step, true);
      if (key === "Home") setDockWidth(DOCK_MIN, true);
      if (key === "End") setDockWidth(DOCK_MAX, true);
    },
  });
}

const GRAPH_MIN_H = 220;
const GRAPH_MAX_H = 820;

function setGraphHeight(px, persist = true) {
  const clamped = Math.max(GRAPH_MIN_H, Math.min(GRAPH_MAX_H, Math.round(px)));
  $("view-transport")?.style.setProperty("--cd-graph-h", `${clamped}px`);
  if (persist) {
    try { localStorage.setItem(`${STORAGE_PREFIX}.graphH`, String(clamped)); } catch { /* ignore */ }
  }
}

function bindGraphSplitter() {
  const splitter = $("graphSplitter");
  const host = $("transportGraphHost");
  if (!splitter || !host) return;
  try {
    const saved = Number(localStorage.getItem(`${STORAGE_PREFIX}.graphH`));
    if (Number.isFinite(saved) && saved >= GRAPH_MIN_H) setGraphHeight(saved, false);
  } catch { /* ignore */ }

  attachPointerDrag(splitter, {
    onStart: () => ({ startH: host.getBoundingClientRect().height }),
    onMove: ({ totalDy, context }) => {
      if (!context) return;
      setGraphHeight(context.startH + totalDy, false);
    },
    onEnd: () => {
      setGraphHeight(host.getBoundingClientRect().height, true);
    },
    onKeyStep: ({ key, shiftKey }) => {
      const step = shiftKey ? 40 : 16;
      const cur = host.getBoundingClientRect().height;
      if (key === "ArrowUp") setGraphHeight(cur - step, true);
      if (key === "ArrowDown") setGraphHeight(cur + step, true);
      if (key === "Home") setGraphHeight(GRAPH_MIN_H, true);
      if (key === "End") setGraphHeight(GRAPH_MAX_H, true);
    },
  });
}

// ---------- Wire Events ----------
function bindEvents() {
  for (const link of document.querySelectorAll(".na-nav-link[data-view]")) {
    link.addEventListener("click", (ev) => {
      ev.preventDefault();
      setActiveView(link.dataset.view);
    });
  }

  $("btnLang").addEventListener("click", () => {
    const cur = appearance.getState().language;
    const idx = NA_LOCALES.findIndex((l) => l.id === cur);
    const next = NA_LOCALES[(idx + 1) % NA_LOCALES.length].id;
    appearance.setLanguage(next);
  });

  $("btnChWs").addEventListener("click", () => {
    state.wsEnabled = !state.wsEnabled;
    syncChannelButtons();
    if (state.wsEnabled) connectWs();
    else disconnectWs(true);
  });

  $("btnChHttp").addEventListener("click", () => {
    state.httpEnabled = !state.httpEnabled;
    syncChannelButtons();
    syncHttpPoller();
  });

  $("btnChSse").addEventListener("click", () => {
    state.sseEnabled = !state.sseEnabled;
    syncChannelButtons();
    if (state.sseEnabled) connectSse();
    else disconnectSse();
  });

  $("btnSnapshot").addEventListener("click", () => void fetchSummarySnapshot("snapshot"));
  $("btnNotifySlot").addEventListener("click", () => openDialog("dlgNotifications"));
  $("btnNotifyClear").addEventListener("click", () => {
    state.logs = [];
    renderNotifySlot();
  });
  $("btnTxDiagHelp").addEventListener("click", () => openDialog("dlgTxDiag"));

  for (const btn of document.querySelectorAll("[data-close-dialog]")) {
    btn.addEventListener("click", () => closeDialog(btn.dataset.closeDialog));
  }

  $("btnCopySecret").addEventListener("click", async () => {
    const ok = await copyTextToClipboard($("secretRevealInput").value);
    $("copySecretStatus").textContent = ok
      ? t("secret.copied", "Copied to clipboard (HTTP-safe).")
      : t("secret.copyFailed", "Copy failed.");
  });

  $("btnConfirmRevoke").addEventListener("click", async () => {
    const slot = state.pendingRevokeSlot;
    closeDialog("dlgRevokeConfirm");
    if (slot) await mutateKey(slot.slot, "revoke", slot.label);
    state.pendingRevokeSlot = null;
  });

  $("tasksSearch").addEventListener("input", () => {
    if (state.snapshot) renderTasksDock(state.snapshot.tasks);
  });

  // HTTP Echo Lab
  $("btnHttpMethodGet").addEventListener("click", () => {
    state.httpEchoMethod = "GET";
    $("btnHttpMethodGet").setAttribute("aria-pressed", "true");
    $("btnHttpMethodPost").setAttribute("aria-pressed", "false");
  });
  $("btnHttpMethodPost").addEventListener("click", () => {
    state.httpEchoMethod = "POST";
    $("btnHttpMethodGet").setAttribute("aria-pressed", "false");
    $("btnHttpMethodPost").setAttribute("aria-pressed", "true");
  });
  $("btnHttpEchoSend").addEventListener("click", async () => {
    const payload = $("httpEchoInput").value;
    const t0 = performance.now();
    try {
      const res = state.httpEchoMethod === "GET"
        ? await fetch(`/api/v1/echo?q=${encodeURIComponent(payload)}`, { cache: "no-store" })
        : await fetch("/api/v1/echo", { method: "POST", headers: { "Content-Type": "text/plain" }, body: payload });
      const data = await res.json();
      const rtt = (performance.now() - t0).toFixed(1);
      $("httpEchoOut").textContent = `HTTP ${res.status} (${rtt} ms)\n${JSON.stringify(data, null, 2)}`;
    } catch (err) {
      $("httpEchoOut").textContent = `Error: ${err.message}`;
    }
  });

  // WS Echo Lab
  $("btnWsEchoSend").addEventListener("click", () => {
    if (!state.wsSocket || state.wsSocket.readyState !== WebSocket.OPEN) {
      $("wsEchoOut").textContent = t("ws.notConnected", "WebSocket is not connected (no fallback).");
      return;
    }
    const frame = { type: "echo.request", id: createNaId("echo"), payload: $("wsEchoInput").value };
    state.wsSocket.send(JSON.stringify(frame));
  });
  $("btnWsEchoBin").addEventListener("click", () => {
    if (!state.wsSocket || state.wsSocket.readyState !== WebSocket.OPEN) {
      $("wsEchoOut").textContent = t("ws.notConnected", "WebSocket is not connected (no fallback).");
      return;
    }
    const buf = new Uint8Array(16);
    for (let i = 0; i < buf.length; i++) buf[i] = (i * 17 + 3) & 0xff;
    state.wsSocket.send(buf);
  });

  // LED PWM
  const pushLed = () => {
    $("ledPeriodVal").textContent = $("ledPeriod").value;
    $("ledDutyVal").textContent = `${$("ledDuty").value}%`;
    sendLedLive.send(currentLedPayload());
  };
  $("ledEnabled").addEventListener("change", pushLed);
  $("ledPeriod").addEventListener("input", pushLed);
  $("ledDuty").addEventListener("input", pushLed);

  // WS2812 Strip
  const pushStrip = () => {
    $("stripPeriodVal").textContent = $("stripPeriod").value;
    $("stripBrightnessVal").textContent = `${$("stripBrightness").value}%`;
    sendStripLive.send(currentStripPayload());
  };
  $("stripEnabled").addEventListener("change", pushStrip);
  $("stripColor").addEventListener("input", pushStrip);
  $("stripPeriod").addEventListener("input", pushStrip);
  $("stripBrightness").addEventListener("input", pushStrip);
  for (const btn of document.querySelectorAll("[data-strip-driver]")) {
    btn.addEventListener("click", () => {
      state.stripDriver = btn.dataset.stripDriver;
      for (const b of document.querySelectorAll("[data-strip-driver]")) b.setAttribute("aria-pressed", String(b === btn));
      pushStrip();
    });
  }
  for (const btn of document.querySelectorAll("[data-strip-effect]")) {
    btn.addEventListener("click", () => {
      state.stripEffect = btn.dataset.stripEffect;
      for (const b of document.querySelectorAll("[data-strip-effect]")) b.setAttribute("aria-pressed", String(b === btn));
      pushStrip();
    });
  }

  // CPU Experiment
  for (const btn of document.querySelectorAll("[data-exp-mode]")) {
    btn.addEventListener("click", () => {
      state.expMode = btn.dataset.expMode;
      for (const b of document.querySelectorAll("[data-exp-mode]")) b.setAttribute("aria-pressed", String(b === btn));
    });
  }
  $("expDuty").addEventListener("input", () => {
    $("expDutyVal").textContent = `${$("expDuty").value}%`;
  });
  $("btnExpStart").addEventListener("click", async () => {
    await fetch("/api/v1/experiments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "start",
        mode: state.expMode,
        targetCore: Number($("expCore").value),
        dutyPercent: Number($("expDuty").value),
        durationSeconds: Number($("expDuration").value),
      }),
    });
  });
  $("btnExpStop").addEventListener("click", async () => {
    await fetch("/api/v1/experiments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "stop" }),
    });
  });

  // Simulator Fault Injection
  for (const btn of document.querySelectorAll("[data-sim-profile]")) {
    btn.addEventListener("click", () => void sendSimCommand("profile", btn.dataset.simProfile));
  }
  for (const btn of document.querySelectorAll("[data-sim-scenario]")) {
    btn.addEventListener("click", () => void sendSimCommand("scenario", btn.dataset.simScenario));
  }
  $("btnSimPause").addEventListener("click", () => void sendSimCommand("pause", "toggle"));
  $("btnSimStep").addEventListener("click", () => void sendSimCommand("step"));
  $("btnSimInject503").addEventListener("click", () => void sendSimCommand("inject_503", null, 8000));
  $("btnSimDropWs").addEventListener("click", () => void sendSimCommand("drop_ws"));
  $("btnSimReset").addEventListener("click", () => void sendSimCommand("reset"));

  // Camera Pairs & Keys & Settings
  $("btnPairExact").addEventListener("click", () => selectCameraPair("exact"));
  $("btnPairTrim").addEventListener("click", () => selectCameraPair("trim"));
  $("btnKeysRefresh").addEventListener("click", () => void fetchKeys());
  $("btnSettingsGoSim").addEventListener("click", () => setActiveView("experiments"));
  $("btnResetLayout").addEventListener("click", () => {
    setDockWidth(360, true);
    state.tasksTableApi?.resetLayout();
    shellApi.setCollapsed(false);
    pushLog("info", "Layout reset to defaults");
  });
}

let ribbonApi = null;
let shellMode = (() => {
  try {
    const v = localStorage.getItem(`${STORAGE_PREFIX}.shellMode`);
    return ["classic", "ribbon-slim", "ribbon-full"].includes(v) ? v : "classic";
  } catch {
    return "classic";
  }
})();

let activeRibbonTabId = null;

function buildControllerRibbonConfig(isSlim) {
  const app = appearance.getState();
  const sz = isSlim ? 1 : 3;
  const compactItem = (id, title, icon, kind = "button", checked = false, size = 1, tooltip = "") => ({
    id, title, icon, kind, checked, size: isSlim ? 1 : size, tooltip,
  });
  const densityIcons = {
    nano: "baseline-density-small",
    mini: "baseline-density-medium",
    norm: "baseline-density-large",
  };
  const schemeIcons = {
    compact: "border-none",
    rounded: "border-corners",
    square: "square",
  };
  const currentTabId = activeRibbonTabId ?? `tab-${state.activeView === "settings" ? "info" : state.activeView}`;
  return {
    ariaLabel: t("ribbon.aria", "Controller command ribbon"),
    panelled: app.panelScheme !== "compact",
    activeTabId: currentTabId,
    leading: isSlim
      ? []
      : [{ id: "act.snapshot", title: "ESP32", icon: "bolt", size: 3 }],
    tabs: [
      {
        id: "tab-info",
        title: t("ribbon.tab.system", "System"),
        alignment: "start",
        groups: [
          {
            id: "grp-nav-sys",
            title: t("ribbon.grp.views", "Views"),
            items: [
              compactItem("nav.info", "INFO", "info-circle", "button", state.activeView === "info", sz),
              compactItem("nav.transport", t("ribbon.cmd.transport", "Transport"), "arrows-exchange", "button", state.activeView === "transport", 1),
              compactItem("nav.experiments", "RGB / CPU", "flask", "button", state.activeView === "experiments", 1),
              compactItem("nav.events", t("ribbon.cmd.events", "Events"), "clock", "button", state.activeView === "events", 1),
              compactItem("nav.keys", t("ribbon.cmd.keys", "Keys"), "key", "button", state.activeView === "keys", 1),
            ],
          },
          {
            id: "grp-channels",
            title: t("ribbon.grp.channels", "Channels"),
            items: [
              compactItem("ch.ws", "WS", "plug", "toggle", state.wsEnabled, 1),
              compactItem("ch.http", "HTTP 1 Hz", "reload", "toggle", state.httpEnabled, 1),
              compactItem("ch.sse", "SSE", "broadcast", "toggle", state.sseEnabled, 1),
              compactItem("act.snapshot", t("snapshot", "Snapshot"), "refresh", "button", false, isSlim ? 1 : 2),
            ],
          },
          {
            id: "grp-sim-quick",
            title: t("ribbon.grp.simulator", "Simulator"),
            items: [
              compactItem("sim.pause", t("pause", "Pause"), "player-pause", "button", !!state.snapshot?.paused, 1),
              compactItem("sim.step", "+1 s", "player-track-next", "button", false, 1),
              compactItem("sim.503", "HTTP 503", "alert-triangle", "button", false, 1),
              compactItem("sim.dropws", "Drop WS", "unlink", "button", false, 1),
            ],
          },
        ],
      },
      {
        id: "tab-transport",
        title: t("ribbon.tab.transport", "Transport & Lab"),
        alignment: "start",
        groups: [
          {
            id: "grp-tr-ch",
            title: t("ribbon.grp.streams", "Streams"),
            items: [
              compactItem("nav.transport", t("ribbon.cmd.graph", "Graph"), "topology-star-3", "button", true, sz),
              compactItem("ch.ws", "WS", "plug", "toggle", state.wsEnabled, 1),
              compactItem("ch.http", "HTTP 1 Hz", "reload", "toggle", state.httpEnabled, 1),
              compactItem("ch.sse", "SSE", "broadcast", "toggle", state.sseEnabled, 1),
            ],
          },
        ],
      },
      {
        id: "tab-experiments",
        title: t("ribbon.tab.experiments", "RGB / CPU"),
        alignment: "start",
        groups: [
          {
            id: "grp-rgb-p",
            title: t("ribbon.grp.profile", "Profile"),
            items: [
              compactItem("sim.p.s3", "ESP32-S3", "device-desktop", "button", state.snapshot?.profileId === "esp32s3", sz),
              compactItem("sim.p.c3", "ESP32-C3", "device-mobile", "button", state.snapshot?.profileId === "esp32c3", isSlim ? 1 : 2),
            ],
          },
          {
            id: "grp-rgb-s",
            title: t("ribbon.grp.scenarios", "Scenarios"),
            items: [
              compactItem("sim.sc.normal", "normal", "circle-check", "button", state.snapshot?.scenario === "normal", 1),
              compactItem("sim.sc.cpu_spike", "cpu_spike", "bolt", "button", state.snapshot?.scenario === "cpu_spike", 1),
              compactItem("sim.sc.mem_leak", "mem_leak", "database", "button", state.snapshot?.scenario === "mem_leak", 1),
              compactItem("sim.sc.low_stack", "low_stack", "alert-triangle", "button", state.snapshot?.scenario === "low_stack", 1),
              compactItem("sim.sc.weak_wifi", "weak_wifi", "antenna-bars-2", "button", state.snapshot?.scenario === "weak_wifi", 1),
              compactItem("sim.sc.tx_burst", "tx_burst", "messages", "button", state.snapshot?.scenario === "tx_burst", 1),
            ],
          },
        ],
      },
      {
        id: "tab-events",
        title: t("ribbon.tab.events", "Events & Camera"),
        alignment: "start",
        groups: [
          {
            id: "grp-cam",
            title: t("ribbon.grp.cameraPairs", "Frame pairs"),
            items: [
              compactItem("cam.exact", "RAW | ISP (1:1)", "checks", "button", false, sz),
              compactItem("cam.trim", "Ref | Shifted", "adjustments", "button", false, sz),
            ],
          },
        ],
      },
      {
        id: "tab-keys",
        title: t("ribbon.tab.access", "Access"),
        alignment: "start",
        groups: [
          {
            id: "grp-keys",
            title: t("ribbon.grp.apiKeys", "API Keys"),
            items: [
              compactItem("keys.refresh", t("ribbon.cmd.refresh", "Refresh"), "refresh", "button", false, sz),
            ],
          },
        ],
      },
      {
        id: "tab-appearance",
        title: t("ribbon.tab.appearance", "Appearance"),
        alignment: "end",
        groups: [
          {
            id: "grp-app-themes",
            title: t("ribbon.grp.theme", "Theme"),
            items: (() => {
              const mapTheme = (th) =>
                compactItem(
                  `theme.${th.id}`,
                  t(`theme.${th.id}`, th.en),
                  (th.family === "dark" || th.id === "autumn") ? "moon" : "sun",
                  "toggle",
                  app.theme === th.id,
                  1,
                  `${t(`theme.${th.id}`, th.en)} (${th.en})`,
                );
              return [
                ...NA_THEMES.filter((th) => th.family === "light").map(mapTheme),
                { id: "sep-theme-dark", kind: "separator", size: 3, startNewColumn: true },
                ...NA_THEMES.filter((th) => th.family === "dark").map(mapTheme),
                { id: "sep-theme-seasonal", kind: "separator", size: 3, startNewColumn: true },
                ...NA_THEMES.filter((th) => th.family === "seasonal").map(mapTheme),
              ];
            })(),
          },
          {
            id: "grp-app-density",
            title: t("ribbon.grp.density", "Density"),
            items: NA_DENSITIES.map((d) =>
              compactItem(
                `density.${d.id}`,
                d.id === "nano" ? "Nano" : d.id === "mini" ? "Mini" : "Norm",
                densityIcons[d.id] || "baseline-density-medium",
                "toggle",
                app.density === d.id,
                1,
                t(`density.${d.id}`, d.en),
              ),
            ),
          },
          {
            id: "grp-app-font",
            title: t("ribbon.grp.font", "Font"),
            items: NA_FONT_SCALES.map((fs) =>
              compactItem(
                `font.${fs.id}`,
                fs.id === "xs" ? "12px" : fs.id === "sm" ? "13px" : fs.id === "md" ? "14px" : fs.id === "lg" ? "16px" : fs.id === "xl" ? "24px" : "32px",
                "typography",
                "toggle",
                app.fontScale === fs.id,
                1,
                t(`font.${fs.id}`, fs.en),
              ),
            ),
          },
          {
            id: "grp-app-panels",
            title: t("ribbon.grp.panels", "Panels"),
            items: [
              ...NA_PANEL_SCHEMES.map((sc) =>
                compactItem(
                  `scheme.${sc.id}`,
                  t(`scheme.short.${sc.id}`, sc.en),
                  schemeIcons[sc.id] || "square",
                  "toggle",
                  app.panelScheme === sc.id,
                  1,
                  t(`scheme.${sc.id}`, sc.en),
                ),
              ),
              compactItem(
                "tooltips.toggle",
                t("ribbon.cmd.tooltips", "Tooltips"),
                app.tooltips ? "eye" : "eye-off",
                "toggle",
                !!app.tooltips,
                1,
                t("ribbon.cmd.tooltipsHint", "Toggle tooltips"),
              ),
            ],
          },
        ],
      },
      {
        id: "tab-sim",
        title: t("ribbon.tab.simulator", "Simulator"),
        alignment: "end",
        groups: [
          {
            id: "grp-sim-end",
            title: t("ribbon.grp.faults", "Faults & Reset"),
            items: [
              compactItem("sim.pause", t("pause", "Pause"), "player-pause", "button", !!state.snapshot?.paused, sz),
              compactItem("sim.step", "+1 s", "player-track-next", "button", false, 1),
              compactItem("sim.503", "Inject 503", "alert-triangle", "button", false, 1),
              compactItem("sim.dropws", "Drop WS", "unlink", "button", false, 1),
              compactItem("sim.reset", t("ribbon.cmd.reset", "Reset"), "reload", "button", false, 1),
            ],
          },
        ],
      },
    ],
    headerContent(slot) {
      slot.classList.add("cd-rk-header-wrap");
      slot.append($("chipBadge"), $("linkStateBadge"), $("cdShellSwitch"), $("appearanceDetails"), $("btnLang"));
    },
    onTabChange(tabId) {
      activeRibbonTabId = tabId;
      const map = {
        "tab-info": "info",
        "tab-transport": "transport",
        "tab-experiments": "experiments",
        "tab-events": "events",
        "tab-keys": "keys",
      };
      if (map[tabId]) setActiveView(map[tabId]);
    },
    onCommand(cmdId) {
      switch (cmdId) {
        case "nav.info": activeRibbonTabId = "tab-info"; setActiveView("info"); break;
        case "nav.transport": activeRibbonTabId = "tab-transport"; setActiveView("transport"); break;
        case "nav.experiments": activeRibbonTabId = "tab-experiments"; setActiveView("experiments"); break;
        case "nav.events": activeRibbonTabId = "tab-events"; setActiveView("events"); break;
        case "nav.keys": activeRibbonTabId = "tab-keys"; setActiveView("keys"); break;
        case "ch.ws": $("btnChWs").click(); break;
        case "ch.http": $("btnChHttp").click(); break;
        case "ch.sse": $("btnChSse").click(); break;
        case "act.snapshot": $("btnSnapshot").click(); break;
        case "sim.pause": void sendSimCommand("pause", "toggle"); break;
        case "sim.step": void sendSimCommand("step"); break;
        case "sim.503": void sendSimCommand("inject_503", null, 8000); break;
        case "sim.dropws": void sendSimCommand("drop_ws"); break;
        case "sim.reset": void sendSimCommand("reset"); break;
        case "sim.p.s3": void sendSimCommand("profile", "esp32s3"); break;
        case "sim.p.c3": void sendSimCommand("profile", "esp32c3"); break;
        case "keys.refresh": void fetchKeys(); break;
        case "cam.exact": activeRibbonTabId = "tab-events"; setActiveView("events"); selectCameraPair("exact"); break;
        case "cam.trim": activeRibbonTabId = "tab-events"; setActiveView("events"); selectCameraPair("trim"); break;
        case "tooltips.toggle": appearance.setTooltips(!appearance.getState().tooltips); break;
        default:
          if (cmdId.startsWith("theme.")) {
            appearance.setTheme(cmdId.slice("theme.".length));
          } else if (cmdId.startsWith("density.")) {
            appearance.setDensity(cmdId.slice("density.".length));
          } else if (cmdId.startsWith("font.")) {
            appearance.setFontScale(cmdId.slice("font.".length));
          } else if (cmdId.startsWith("scheme.")) {
            appearance.setPanelScheme(cmdId.slice("scheme.".length));
          } else if (cmdId.startsWith("sim.sc.")) {
            void sendSimCommand("scenario", cmdId.slice("sim.sc.".length));
          }
          break;
      }
      if (shellMode !== "classic") applyShellMode(shellMode, false);
    },
  };
}

function restoreHeaderControlsToTopbar() {
  const topbar = $("cdTopbar");
  const spacer = topbar?.querySelector(".cd-topbar-spacer");
  const actions = $("cdTopbarActions");
  if (spacer && topbar) {
    topbar.insertBefore($("chipBadge"), spacer);
    topbar.insertBefore($("linkStateBadge"), spacer);
    topbar.insertBefore($("cdShellSwitch"), spacer.nextSibling);
  }
  if (actions) {
    actions.prepend($("appearanceDetails"));
    actions.append($("btnLang"));
  }
}

function applyShellMode(mode, persist = true) {
  const valid = ["classic", "ribbon-slim", "ribbon-full"].includes(mode) ? mode : "classic";
  shellMode = valid;
  if (persist) {
    try { localStorage.setItem(`${STORAGE_PREFIX}.shellMode`, valid); } catch { /* ignore */ }
  }
  const appShell = $("appShell");
  const ribbonHost = $("cdRibbonHost");
  appShell.dataset.cdShell = valid;

  for (const btn of document.querySelectorAll("[data-cd-mode]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.cdMode === valid));
  }

  if (valid === "classic") {
    restoreHeaderControlsToTopbar();
    if (ribbonApi) { ribbonApi.dispose(); ribbonApi = null; }
    ribbonHost.hidden = true;
    ribbonHost.innerHTML = "";
    return;
  }

  restoreHeaderControlsToTopbar();
  if (ribbonApi) { ribbonApi.dispose(); ribbonApi = null; }
  ribbonHost.hidden = false;
  const isSlim = valid === "ribbon-slim";
  ribbonApi = mountStandaloneRibbon(ribbonHost, buildControllerRibbonConfig(isSlim));
  const hdr = ribbonHost.querySelector(".na-rk-ribbon");
  if (hdr) {
    hdr.classList.toggle("na-rk-slim", isSlim);
  }
}

// ---------- Boot ----------
applyLanguage();
bindDockSplitter();
bindGraphSplitter();
bindEvents();
for (const btn of document.querySelectorAll("[data-cd-mode]")) {
  btn.addEventListener("click", () => applyShellMode(btn.dataset.cdMode, true));
}
appearance.onChange(() => {
  if (shellMode !== "classic") {
    const hdr = $("cdRibbonHost").querySelector(".na-rk-ribbon");
    if (hdr) {
      hdr.classList.toggle("na-rk-panelled", appearance.getState().panelScheme !== "compact");
    }
  }
});
applyShellMode(shellMode, false);
isBooted = true;
const initialLang = appearance.getState().language;
void ensureLocaleLoaded(initialLang).then((ok) => {
  if (ok && appearance.getState().language === initialLang) {
    applyLanguage({ rebuildRibbon: true });
  }
});
state.tasksTableApi = attachTable($("tasksTable"), {
  mode: "standalone",
  storageKey: "controller-demo.tasks.v1",
  minWidth: 48,
});
renderNotifySlot();
syncChannelButtons();
void fetchInfo();
void fetchKeys();
connectWs();
connectSse();
setInterval(updateLinkBadge, 1000);
