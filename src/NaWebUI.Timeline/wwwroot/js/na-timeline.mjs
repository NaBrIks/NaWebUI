// NaWebUI.Timeline — Zero-dependency multi-lane Canvas event timeline
// Pure exports are node:test compatible (no DOM required).

import { createNaId, observeResize, t } from "../../NaWebUI.Core/js/na-core.mjs";

const DAY_MS = 86_400_000;
const RULER_HEIGHT = 36;
const SUB_LANE_HEIGHT = 20;
const SUB_LANE_GAP = 3;
const LANE_PAD_Y = 5;
const TICK_STEPS = [
  10, 20, 50, 100, 200, 500,
  1_000, 2_000, 5_000, 10_000, 15_000, 30_000,
  60_000, 120_000, 300_000, 600_000, 900_000,
  1_800_000, 3_600_000, 7_200_000, 14_400_000, 28_800_000,
  DAY_MS, 2 * DAY_MS, 7 * DAY_MS, 14 * DAY_MS, 30 * DAY_MS,
];

function lowerBound(arr, target, keyFn) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (keyFn(arr[mid]) < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function upperBound(arr, target, keyFn) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (keyFn(arr[mid]) <= target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function normalizeEvent(raw, index) {
  const start = Number(raw.startMs ?? raw.start ?? NaN);
  const rawEnd = raw.endMs ?? raw.end;
  const end = rawEnd == null ? start : Number(rawEnd);
  return {
    ...raw,
    id: String(raw.id ?? index),
    laneId: String(raw.laneId ?? raw.lane ?? "default"),
    startMs: start,
    endMs: end,
    start,
    end,
    label: raw.label == null ? "" : String(raw.label),
    kind: raw.kind || (end > start ? "interval" : "point"),
    status: raw.status || "info",
    shape: raw.shape || "circle",
    detail: raw.detail == null ? null : String(raw.detail),
  };
}

function clampRange(startMs, endMs) {
  const a = Number(startMs);
  const b = Number(endMs);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) {
    const now = Date.now();
    return [now - 3_600_000, now];
  }
  return [a, b];
}

/**
 * Segment-tree / sorted interval index for fast overlapping queries in [startMs, endMs].
 */
export class EventIndex {
  constructor(items = []) {
    const normalized = [];
    for (let i = 0; i < items.length; i++) {
      const ev = normalizeEvent(items[i], i);
      if (Number.isFinite(ev.startMs) && Number.isFinite(ev.endMs) && ev.endMs >= ev.startMs) {
        normalized.push(ev);
      }
    }
    normalized.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
    this.items = normalized;
    this.byId = new Map();
    this.prefixMax = new Float64Array(normalized.length);
    let maxEnd = -Infinity;
    for (let i = 0; i < normalized.length; i++) {
      const ev = normalized[i];
      this.byId.set(ev.id, ev);
      if (ev.endMs > maxEnd) maxEnd = ev.endMs;
      this.prefixMax[i] = maxEnd;
    }

    let size = 1;
    while (size < normalized.length) size <<= 1;
    this.treeSize = size;
    this.tree = new Float64Array(size * 2);
    this.tree.fill(-Infinity);
    for (let i = 0; i < normalized.length; i++) {
      this.tree[size + i] = normalized[i].endMs;
    }
    for (let i = size - 1; i > 0; i--) {
      const l = this.tree[i << 1];
      const r = this.tree[(i << 1) | 1];
      this.tree[i] = l > r ? l : r;
    }
  }

  /**
   * Returns all events overlapping [startMs, endMs], optionally filtered to laneIds.
   */
  query(startMs, endMs, laneIds = null) {
    if (this.items.length === 0 || endMs < startMs) return [];
    const laneFilter =
      laneIds == null
        ? null
        : laneIds instanceof Set
          ? laneIds
          : new Set(laneIds);
    const limit = upperBound(this.items, endMs, (ev) => ev.startMs);
    if (limit === 0) return [];
    const result = [];
    const tree = this.tree;
    const items = this.items;
    const visit = (node, lo, hi) => {
      if (lo >= limit || tree[node] < startMs) return;
      if (hi - lo === 1) {
        const ev = items[lo];
        if (ev && (!laneFilter || laneFilter.has(ev.laneId))) {
          result.push(ev);
        }
        return;
      }
      const mid = (lo + hi) >>> 1;
      visit(node << 1, lo, mid);
      visit((node << 1) | 1, mid, hi);
    };
    visit(1, 0, this.treeSize);
    return result;
  }

  extent(fallbackNow = Date.now()) {
    if (this.items.length === 0) return [fallbackNow - 3_600_000, fallbackNow];
    const minS = this.items[0].startMs;
    const maxE = this.prefixMax[this.prefixMax.length - 1];
    if (maxE <= minS) return [minS - 30_000, minS + 30_000];
    return [minS, maxE];
  }

  histogram(startMs, endMs, bins = 256) {
    const count = Math.max(1, Math.floor(bins));
    const counts = new Uint32Array(count);
    const span = endMs - startMs;
    if (!(span > 0) || this.items.length === 0) return counts;
    const inv = count / span;
    for (let i = 0; i < this.items.length; i++) {
      const ev = this.items[i];
      if (ev.endMs < startMs || ev.startMs > endMs) continue;
      const idx = Math.max(0, Math.min(count - 1, Math.floor((ev.startMs - startMs) * inv)));
      counts[idx] += 1;
    }
    return counts;
  }
}

/**
 * Greedy non-overlapping sub-lane packer using `ends.findIndex(e => e < ev.start)`.
 */
export function packSubLanes(events = []) {
  const sorted = events
    .map((ev, i) => normalizeEvent(ev, i))
    .filter((ev) => Number.isFinite(ev.startMs) && Number.isFinite(ev.endMs))
    .sort((a, b) => a.startMs - b.startMs || b.endMs - a.endMs);

  const ends = [];
  const packed = [];
  for (let i = 0; i < sorted.length; i++) {
    const ev = sorted[i];
    let subLane = ends.findIndex((e) => e < ev.startMs);
    if (subLane === -1) {
      subLane = ends.length;
      ends.push(ev.endMs);
    } else {
      ends[subLane] = ev.endMs;
    }
    packed.push({ ...ev, subLane });
  }
  return {
    items: packed,
    subLaneCount: Math.max(1, ends.length),
  };
}

/**
 * Binary-search closest event snap against event start/end timestamps.
 * Returns `{ event, deltaMs, snappedMs }` or `null`.
 */
export function snapToNearestEvent(events = [], targetMs, maxDeltaMs = Infinity) {
  const target = Number(targetMs);
  if (!Number.isFinite(target) || !Array.isArray(events) || events.length === 0) {
    return null;
  }
  const limit = Number.isFinite(maxDeltaMs) && maxDeltaMs >= 0 ? maxDeltaMs : Infinity;
  const pts = [];
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (!ev || ev.snap === false || ev.snapEnabled === false) continue;
    const s = Number(ev.startMs ?? ev.start ?? NaN);
    const e = Number(ev.endMs ?? ev.end ?? s);
    if (Number.isFinite(s)) pts.push({ t: s, event: ev });
    if (Number.isFinite(e) && e > s) pts.push({ t: e, event: ev });
  }
  if (pts.length === 0) return null;
  pts.sort((a, b) => a.t - b.t);

  const idx = lowerBound(pts, target, (p) => p.t);
  let best = null;
  const consider = (p) => {
    if (!p) return;
    const d = Math.abs(p.t - target);
    if (!best || d < Math.abs(best.deltaMs) || (d === Math.abs(best.deltaMs) && p.t < best.snappedMs)) {
      best = { event: p.event, deltaMs: p.t - target, snappedMs: p.t };
    }
  };
  consider(pts[idx]);
  consider(pts[idx - 1]);

  if (!best || Math.abs(best.deltaMs) > limit) return null;
  return best;
}

/**
 * Computes readable tick spacing and timestamps for a time window and pixel width.
 */
export function computeNiceTicks(startMs, endMs, plotWidthPx = 600) {
  const span = Math.max(1, endMs - startMs);
  const targetTicks = Math.max(2, Math.floor(Math.max(80, plotWidthPx) / 96));
  const rawStep = span / targetTicks;
  let step = TICK_STEPS[TICK_STEPS.length - 1];
  for (let i = 0; i < TICK_STEPS.length; i++) {
    if (TICK_STEPS[i] >= rawStep) {
      step = TICK_STEPS[i];
      break;
    }
  }
  const first = Math.ceil(startMs / step) * step;
  const values = [];
  for (let t = first; t <= endMs + step * 0.001 && values.length < 256; t += step) {
    values.push(t);
  }
  return { step, values };
}

function readThemePalette(el) {
  const fallback = {
    bgCanvas: "#fdfbf7",
    bgSurface: "#f5f2eb",
    bgSurfaceAlt: "#efeadd",
    bgHover: "rgba(225,143,47,0.22)",
    fg: "#4a3b2c",
    fgMuted: "#7c6b5b",
    fgSubtle: "#a69886",
    border: "#ddd2b9",
    borderLight: "#e8e2d2",
    borderSubtle: "#f0ebe0",
    accentSolid: "#d9821f",
    accentSubtle: "#fff2dc",
    accentOnSolid: "#ffffff",
    infoSolid: "#2563eb",
    infoSubtle: "#eff6ff",
    infoFg: "#1d4ed8",
    successSolid: "#2e9e5b",
    successSubtle: "#eaf6ee",
    successFg: "#1f7a44",
    warningSolid: "#c8841f",
    warningSubtle: "#fdf4e7",
    warningFg: "#9a5b08",
    dangerSolid: "#c0392b",
    dangerSubtle: "#fae9e8",
    dangerFg: "#a93226",
    neutralSolid: "#7c6b5b",
    neutralSubtle: "#efeadd",
    neutralFg: "#5c4a37",
    font: 'system-ui, "Segoe UI", sans-serif',
    mono: 'ui-monospace, Consolas, monospace',
  };
  if (typeof globalThis.getComputedStyle !== "function" || !el) return fallback;
  const s = globalThis.getComputedStyle(el);
  const v = (name, fb) => s.getPropertyValue(name).trim() || fb;
  return {
    bgCanvas: v("--na-bg-canvas", fallback.bgCanvas),
    bgSurface: v("--na-bg-surface", fallback.bgSurface),
    bgSurfaceAlt: v("--na-bg-surface-alt", fallback.bgSurfaceAlt),
    bgHover: v("--na-bg-row-hover", fallback.bgHover),
    fg: v("--na-fg", fallback.fg),
    fgMuted: v("--na-fg-muted", fallback.fgMuted),
    fgSubtle: v("--na-fg-subtle", fallback.fgSubtle),
    border: v("--na-border", fallback.border),
    borderLight: v("--na-border-light", fallback.borderLight),
    borderSubtle: v("--na-border-subtle", fallback.borderSubtle),
    accentSolid: v("--na-accent-solid", fallback.accentSolid),
    accentSubtle: v("--na-accent-bg-subtle", fallback.accentSubtle),
    accentOnSolid: v("--na-accent-on-solid", fallback.accentOnSolid),
    infoSolid: v("--na-info-solid", fallback.infoSolid),
    infoSubtle: v("--na-info-bg-subtle", fallback.infoSubtle),
    infoFg: v("--na-info-fg", fallback.infoFg),
    successSolid: v("--na-success-solid", fallback.successSolid),
    successSubtle: v("--na-success-bg-subtle", fallback.successSubtle),
    successFg: v("--na-success-fg", fallback.successFg),
    warningSolid: v("--na-warning-solid", fallback.warningSolid),
    warningSubtle: v("--na-warning-bg-subtle", fallback.warningSubtle),
    warningFg: v("--na-warning-fg", fallback.warningFg),
    dangerSolid: v("--na-danger-solid", fallback.dangerSolid),
    dangerSubtle: v("--na-danger-bg-subtle", fallback.dangerSubtle),
    dangerFg: v("--na-danger-fg", fallback.dangerFg),
    neutralSolid: v("--na-neutral-solid", fallback.neutralSolid),
    neutralSubtle: v("--na-neutral-bg-subtle", fallback.neutralSubtle),
    neutralFg: v("--na-neutral-fg", fallback.neutralFg),
    font: v("--na-active-font", fallback.font),
    mono: v("--na-font-mono", fallback.mono),
  };
}

function tokenColors(palette, token) {
  switch (String(token || "accent").toLowerCase()) {
    case "info":
    case "primary":
      return { solid: palette.infoSolid, subtle: palette.infoSubtle, fg: palette.infoFg };
    case "success":
    case "ok":
      return { solid: palette.successSolid, subtle: palette.successSubtle, fg: palette.successFg };
    case "warning":
    case "warn":
      return { solid: palette.warningSolid, subtle: palette.warningSubtle, fg: palette.warningFg };
    case "danger":
    case "error":
      return { solid: palette.dangerSolid, subtle: palette.dangerSubtle, fg: palette.dangerFg };
    case "neutral":
    case "muted":
      return { solid: palette.neutralSolid, subtle: palette.neutralSubtle, fg: palette.neutralFg };
    default:
      return { solid: palette.accentSolid, subtle: palette.accentSubtle, fg: palette.fg };
  }
}

function drawMarkerShape(ctx, shape, x, y, r) {
  ctx.beginPath();
  switch (shape) {
    case "square":
      ctx.rect(x - r, y - r, r * 2, r * 2);
      break;
    case "diamond":
      ctx.moveTo(x, y - r * 1.25);
      ctx.lineTo(x + r * 1.15, y);
      ctx.lineTo(x, y + r * 1.25);
      ctx.lineTo(x - r * 1.15, y);
      ctx.closePath();
      break;
    case "triangle":
      ctx.moveTo(x, y - r * 1.25);
      ctx.lineTo(x + r * 1.25, y + r);
      ctx.lineTo(x - r * 1.25, y + r);
      ctx.closePath();
      break;
    default:
      ctx.arc(x, y, r, 0, Math.PI * 2);
      break;
  }
}

function formatIsoClock(ms, locale, timeZone, withMs = false) {
  try {
    const opts = {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZone,
    };
    if (withMs) opts.fractionalSecondDigits = 3;
    return new Intl.DateTimeFormat(locale, opts).format(ms);
  } catch {
    return new Date(ms).toISOString().slice(11, withMs ? 23 : 19);
  }
}

function formatShortDate(ms, locale, timeZone) {
  try {
    return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", timeZone }).format(ms);
  } catch {
    return new Date(ms).toISOString().slice(5, 10);
  }
}

function raf(fn) {
  if (typeof globalThis.requestAnimationFrame === "function") {
    return globalThis.requestAnimationFrame(fn);
  }
  return setTimeout(fn, 16);
}

function cancelRaf(id) {
  if (!id) return;
  if (typeof globalThis.cancelAnimationFrame === "function") {
    globalThis.cancelAnimationFrame(id);
  } else {
    clearTimeout(id);
  }
}

/**
 * Mounts an interactive DPR-aware Canvas timeline inside `container`.
 * Returns `{ setData, setRange, setInspectionTime, fitAll, zoomBy, dispose }`.
 */
export function mountTimeline(container, options = {}) {
  const doc = container?.ownerDocument ?? globalThis.document;
  if (!container || !doc || (typeof container.isConnected === "boolean" && !container.isConnected)) {
    return {
      setData() {},
      setRange() {},
      setInspectionTime() {},
      fitAll() {},
      zoomBy() {},
      dispose() {},
    };
  }

  const locale = options.locale === "en" ? "en-GB" : "ru-RU";
  const timeZone = options.timeZone || "UTC";
  const labelWidth = Math.max(72, Math.min(240, Number(options.labelWidth) || 128));
  const navHeight = Math.max(44, Math.min(110, Number(options.navigatorHeight) || 56));
  const showToolbar = options.showToolbar !== false;
  const showNavigator = options.showNavigator !== false;
  const snapMaxDeltaMs = Number.isFinite(Number(options.snapMaxDeltaMs))
    ? Number(options.snapMaxDeltaMs)
    : Infinity;

  const state = {
    lanes: [],
    events: [],
    links: [],
    annotations: [],
    index: new EventIndex(),
    annIndex: new EventIndex(),
    extent: clampRange(Date.now() - 3_600_000, Date.now()),
    range: clampRange(Date.now() - 3_600_000, Date.now()),
    counts: new Uint32Array(256),
    inspectionMs: null,
    inspectionEventId: null,
    selectedEventId: null,
    hoverPoint: null,
    scrollY: 0,
    maxScrollY: 0,
    hits: [],
    palette: readThemePalette(container),
    disposed: false,
    frameId: 0,
    navFrameId: 0,
    lastInspectEmit: 0,
    pendingInspectTimer: null,
    pendingInspectPayload: null,
  };

  // Build DOM
  const root = doc.createElement("div");
  root.className = "na-tl";
  root.id = createNaId("na-tl");

  let readoutEl = null;
  if (showToolbar) {
    const toolbar = doc.createElement("div");
    toolbar.className = "na-tl-toolbar";

    const left = doc.createElement("div");
    left.className = "na-tl-toolbar-left";

    if (options.title) {
      const titleEl = doc.createElement("span");
      titleEl.className = "na-tl-title";
      titleEl.textContent = String(options.title);
      left.appendChild(titleEl);
    }

    readoutEl = doc.createElement("span");
    readoutEl.className = "na-tl-readout";
    readoutEl.textContent = "—";
    left.appendChild(readoutEl);

    const actions = doc.createElement("div");
    actions.className = "na-tl-actions";

    const makeBtn = (iconClass, label, onClick) => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "na-tl-btn";
      btn.setAttribute("aria-label", label);
      btn.setAttribute("data-tooltip", label);
      const icon = doc.createElement("i");
      icon.className = `ti ${iconClass}`;
      icon.setAttribute("aria-hidden", "true");
      btn.appendChild(icon);
      btn.addEventListener("click", onClick);
      return btn;
    };

    actions.appendChild(makeBtn("ti-zoom-in", "Увеличить масштаб", () => zoomBy(0.65)));
    actions.appendChild(makeBtn("ti-zoom-out", "Уменьшить масштаб", () => zoomBy(1.5)));
    actions.appendChild(makeBtn("ti-maximize", "Показать весь диапазон", () => fitAll()));
    actions.appendChild(makeBtn("ti-clock", "Перейти к курсору", () => {
      const target = state.inspectionMs ?? (state.extent[0] + state.extent[1]) / 2;
      const half = (state.range[1] - state.range[0]) / 2;
      setRange(target - half, target + half, true);
    }));

    toolbar.appendChild(left);
    toolbar.appendChild(actions);
    root.appendChild(toolbar);
  }

  const stage = doc.createElement("div");
  stage.className = "na-tl-stage";
  if (options.height) {
    stage.style.height = `${Math.max(120, Number(options.height))}px`;
  }

  const canvas = doc.createElement("canvas");
  canvas.className = "na-tl-canvas";
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", options.title ? String(options.title) : "Event timeline");
  stage.appendChild(canvas);
  root.appendChild(stage);

  let navCanvas = null;
  if (showNavigator) {
    const navWrap = doc.createElement("div");
    navWrap.className = "na-tl-nav-wrap";
    navCanvas = doc.createElement("canvas");
    navCanvas.className = "na-tl-nav-canvas";
    navCanvas.style.height = `${navHeight}px`;
    navCanvas.tabIndex = 0;
    navCanvas.setAttribute("role", "slider");
    navCanvas.setAttribute("aria-label", "Диапазон времени");
    navWrap.appendChild(navCanvas);
    root.appendChild(navWrap);
  }

  container.innerHTML = "";
  container.appendChild(root);

  const onInspectCb = typeof options.onInspect === "function" ? options.onInspect : null;
  const onRangeCb = typeof options.onRangeChange === "function" ? options.onRangeChange : null;
  const onEventSelectCb = typeof options.onEventSelect === "function" ? options.onEventSelect : null;

  function updateReadout() {
    if (!readoutEl) return;
    if (state.inspectionMs == null) {
      const spanSec = (state.range[1] - state.range[0]) / 1000;
      readoutEl.textContent = `${formatIsoClock(state.range[0], locale, timeZone)} — ${formatIsoClock(state.range[1], locale, timeZone)} (${spanSec >= 60 ? `${(spanSec / 60).toFixed(1)}m` : `${spanSec.toFixed(1)}s`})`;
      return;
    }
    const clock = formatIsoClock(state.inspectionMs, locale, timeZone, true);
    const ev = state.inspectionEventId ? state.index.byId.get(state.inspectionEventId) : null;
    readoutEl.textContent = ev && ev.label ? `${clock} · ${ev.label}` : clock;
  }

  function emitInspect(payload, immediate = false) {
    if (!onInspectCb) return;
    const now = Date.now();
    if (immediate || now - state.lastInspectEmit >= 45) {
      if (state.pendingInspectTimer) {
        clearTimeout(state.pendingInspectTimer);
        state.pendingInspectTimer = null;
      }
      state.pendingInspectPayload = null;
      state.lastInspectEmit = now;
      onInspectCb(payload);
      return;
    }
    state.pendingInspectPayload = payload;
    if (!state.pendingInspectTimer) {
      state.pendingInspectTimer = setTimeout(() => {
        state.pendingInspectTimer = null;
        if (state.pendingInspectPayload && !state.disposed) {
          const p = state.pendingInspectPayload;
          state.pendingInspectPayload = null;
          state.lastInspectEmit = Date.now();
          onInspectCb(p);
        }
      }, 45);
    }
  }

  function plotWidth() {
    return Math.max(1, (canvas.clientWidth || 640) - labelWidth - 8);
  }

  function xOf(ms) {
    const span = Math.max(1, state.range[1] - state.range[0]);
    return labelWidth + ((ms - state.range[0]) / span) * plotWidth();
  }

  function msOf(x) {
    const span = Math.max(1, state.range[1] - state.range[0]);
    return state.range[0] + ((x - labelWidth) / plotWidth()) * span;
  }

  function computeLaneGeometry() {
    const lanes = state.lanes.length
      ? state.lanes
      : [...new Set(state.index.items.map((e) => e.laneId))].map((id) => ({
          id,
          label: id,
          height: 36,
          colorToken: "accent",
          snapEnabled: true,
        }));

    const byLane = new Map();
    for (const lane of lanes) byLane.set(lane.id, []);
    for (const ev of state.index.items) {
      if (byLane.has(ev.laneId)) byLane.get(ev.laneId).push(ev);
    }

    const packedByLane = new Map();
    const rows = [];
    let offset = 0;
    for (const lane of lanes) {
      const packed = packSubLanes(byLane.get(lane.id) || []);
      packedByLane.set(lane.id, packed);
      const baseH = Math.max(24, Number(lane.height) || 36);
      const neededH = packed.subLaneCount * SUB_LANE_HEIGHT + Math.max(0, packed.subLaneCount - 1) * SUB_LANE_GAP + LANE_PAD_Y * 2;
      const height = Math.max(baseH, neededH);
      rows.push({
        lane,
        top: offset,
        height,
        subLaneCount: packed.subLaneCount,
      });
      offset += height;
    }
    return { rows, totalHeight: offset, packedByLane };
  }

  function scheduleDraw() {
    if (state.disposed || state.frameId) return;
    state.frameId = raf(() => {
      state.frameId = 0;
      drawMain();
    });
  }

  function scheduleNavDraw() {
    if (state.disposed || !navCanvas || state.navFrameId) return;
    state.navFrameId = raf(() => {
      state.navFrameId = 0;
      drawNavigator();
    });
  }

  function setRange(startMs, endMs, notify = false) {
    const [a, b] = clampRange(startMs, endMs);
    state.range = [a, b];
    updateReadout();
    scheduleDraw();
    scheduleNavDraw();
    if (notify && onRangeCb) {
      onRangeCb({ startMs: a, endMs: b });
    }
  }

  function fitAll() {
    const ext = state.extent;
    const pad = Math.max(500, (ext[1] - ext[0]) * 0.03);
    setRange(ext[0] - pad, ext[1] + pad, true);
  }

  function zoomBy(factor, anchorX = labelWidth + plotWidth() / 2) {
    const ratio = (anchorX - labelWidth) / plotWidth();
    const anchorMs = msOf(anchorX);
    const oldSpan = state.range[1] - state.range[0];
    const maxSpan = Math.max(DAY_MS * 365, (state.extent[1] - state.extent[0]) * 4);
    const newSpan = Math.max(200, Math.min(maxSpan, oldSpan * factor));
    setRange(anchorMs - ratio * newSpan, anchorMs + (1 - ratio) * newSpan, true);
  }

  function panByMs(deltaMs) {
    setRange(state.range[0] + deltaMs, state.range[1] + deltaMs, true);
  }

  function setInspectionTime(timestampMs, emit = false, immediate = false) {
    if (timestampMs == null || !Number.isFinite(Number(timestampMs))) {
      state.inspectionMs = null;
      state.inspectionEventId = null;
      updateReadout();
      scheduleDraw();
      if (emit) emitInspect({ timestampMs: null, eventId: null, event: null, deltaMs: null }, immediate);
      return;
    }
    const rawMs = Number(timestampMs);
    const snapDisabledLanes = new Set(
      state.lanes.filter((l) => l.snapEnabled === false).map((l) => l.id),
    );
    const candidates = snapDisabledLanes.size
      ? state.index.items.filter((e) => !snapDisabledLanes.has(e.laneId))
      : state.index.items;
    const snap = snapToNearestEvent(candidates, rawMs, snapMaxDeltaMs);
    if (snap) {
      state.inspectionMs = snap.snappedMs;
      state.inspectionEventId = snap.event.id;
      updateReadout();
      scheduleDraw();
      if (emit) {
        emitInspect(
          {
            timestampMs: snap.snappedMs,
            eventId: snap.event.id,
            event: snap.event,
            deltaMs: snap.deltaMs,
          },
          immediate,
        );
      }
    } else {
      state.inspectionMs = rawMs;
      state.inspectionEventId = null;
      updateReadout();
      scheduleDraw();
      if (emit) {
        emitInspect({ timestampMs: rawMs, eventId: null, event: null, deltaMs: null }, immediate);
      }
    }
  }

  function setData(payload = {}) {
    state.lanes = Array.isArray(payload.lanes)
      ? payload.lanes.map((l, i) => ({
          id: String(l.id ?? i),
          label: String(l.label ?? l.id ?? i),
          height: Number(l.height) || 36,
          colorToken: l.colorToken || "accent",
          snapEnabled: l.snapEnabled !== false,
        }))
      : [];
    state.events = Array.isArray(payload.events) ? payload.events.slice() : [];
    state.links = Array.isArray(payload.links) ? payload.links.slice() : [];
    state.annotations = Array.isArray(payload.annotations)
      ? payload.annotations.map((a, i) => ({
          ...a,
          id: String(a.id ?? i),
          startMs: Number(a.startMs ?? a.start ?? NaN),
          endMs: Number(a.endMs ?? a.end ?? a.startMs ?? a.start ?? NaN),
          label: a.label == null ? "" : String(a.label),
          layer: a.layer === "over-events" ? "over-events" : "under-events",
          colorToken: a.colorToken || "warning",
        }))
      : [];

    state.index = new EventIndex(state.events);
    state.annIndex = new EventIndex(
      state.annotations.filter((a) => Number.isFinite(a.startMs) && Number.isFinite(a.endMs)),
    );
    state.extent = Array.isArray(payload.extent) && payload.extent.length === 2
      ? clampRange(payload.extent[0], payload.extent[1])
      : state.index.extent();
    state.counts = state.index.histogram(state.extent[0], state.extent[1], 256);

    if (Array.isArray(payload.range) && payload.range.length === 2) {
      state.range = clampRange(payload.range[0], payload.range[1]);
    } else if (!payload.preserveRange) {
      const pad = Math.max(500, (state.extent[1] - state.extent[0]) * 0.03);
      state.range = [state.extent[0] - pad, state.extent[1] + pad];
    }

    updateReadout();
    scheduleDraw();
    scheduleNavDraw();
  }

  function drawAnnotations(ctx, layer, plotRight, plotTop, plotBottom) {
    const p = state.palette;
    const list = state.annIndex.query(state.range[0], state.range[1]);
    for (let i = 0; i < list.length; i++) {
      const ann = list[i];
      if (ann.layer !== layer) continue;
      const tc = tokenColors(p, ann.colorToken);
      const x1 = Math.max(labelWidth, xOf(ann.startMs));
      const x2 = Math.min(plotRight, xOf(ann.endMs));
      ctx.save();
      if (ann.endMs > ann.startMs && x2 > x1) {
        ctx.fillStyle = tc.subtle;
        ctx.globalAlpha = layer === "over-events" ? 0.25 : 0.65;
        ctx.fillRect(x1, plotTop, x2 - x1, plotBottom - plotTop);
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = tc.solid;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(Math.round(x1) + 0.5, plotTop);
        ctx.lineTo(Math.round(x1) + 0.5, plotBottom);
        ctx.moveTo(Math.round(x2) + 0.5, plotTop);
        ctx.lineTo(Math.round(x2) + 0.5, plotBottom);
        ctx.stroke();
      } else {
        ctx.strokeStyle = tc.solid;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(Math.round(x1) + 0.5, plotTop);
        ctx.lineTo(Math.round(x1) + 0.5, plotBottom);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if (ann.label) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = tc.fg;
        ctx.font = `600 10px ${p.font}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(ann.label, x1 + 4, plotTop + 4);
      }
      ctx.restore();
    }
  }

  function drawMain() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight || stage.clientHeight || 220;
    if (w < 10 || h < 40) return;

    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = state.palette;
    const plotRight = w - 8;
    const plotTop = RULER_HEIGHT;
    const plotBottom = h;
    const viewH = Math.max(1, plotBottom - plotTop);

    ctx.fillStyle = p.bgCanvas;
    ctx.fillRect(0, 0, w, h);

    const { rows, totalHeight, packedByLane } = computeLaneGeometry();
    state.maxScrollY = Math.max(0, totalHeight - viewH);
    state.scrollY = Math.max(0, Math.min(state.maxScrollY, state.scrollY));

    const { step, values: tickValues } = computeNiceTicks(state.range[0], state.range[1], plotWidth());

    // Clip lanes plot area
    ctx.save();
    ctx.beginPath();
    ctx.rect(labelWidth, plotTop, Math.max(1, plotRight - labelWidth), viewH);
    ctx.clip();

    // Alternating lane stripes and horizontal dividers
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const ry = plotTop + row.top - state.scrollY;
      if (ry + row.height < plotTop || ry > plotBottom) continue;
      if (i % 2 === 1) {
        ctx.fillStyle = p.bgSurface;
        ctx.fillRect(labelWidth, ry, plotRight - labelWidth, row.height);
      }
      ctx.strokeStyle = p.borderLight;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(labelWidth, Math.round(ry + row.height) + 0.5);
      ctx.lineTo(plotRight, Math.round(ry + row.height) + 0.5);
      ctx.stroke();
    }

    // Vertical gridlines
    ctx.strokeStyle = p.borderSubtle;
    ctx.lineWidth = 1;
    for (let i = 0; i < tickValues.length; i++) {
      const x = Math.round(xOf(tickValues[i])) + 0.5;
      if (x < labelWidth || x > plotRight) continue;
      ctx.beginPath();
      ctx.moveTo(x, plotTop);
      ctx.lineTo(x, plotBottom);
      ctx.stroke();
    }

    // Under-events annotations
    drawAnnotations(ctx, "under-events", plotRight, plotTop, plotBottom);

    // Build event screen positions for links and hits
    const visibleLaneSet = new Set();
    const rowById = new Map();
    for (const row of rows) {
      rowById.set(row.lane.id, row);
      const ry = plotTop + row.top - state.scrollY;
      if (ry + row.height >= plotTop - 40 && ry <= plotBottom + 40) {
        visibleLaneSet.add(row.lane.id);
      }
    }

    const posByEventId = new Map();
    state.hits = [];

    for (const row of rows) {
      if (!visibleLaneSet.has(row.lane.id)) continue;
      const packed = packedByLane.get(row.lane.id);
      if (!packed) continue;
      const laneTop = plotTop + row.top - state.scrollY;
      const innerH = row.height - LANE_PAD_Y * 2;
      const subH = Math.min(SUB_LANE_HEIGHT, (innerH - Math.max(0, row.subLaneCount - 1) * SUB_LANE_GAP) / row.subLaneCount);

      for (let i = 0; i < packed.items.length; i++) {
        const ev = packed.items[i];
        const x1Raw = xOf(ev.startMs);
        const x2Raw = xOf(ev.endMs);
        const isPoint = ev.kind === "point" || ev.endMs <= ev.startMs;
        const yCenter = laneTop + LANE_PAD_Y + ev.subLane * (subH + SUB_LANE_GAP) + subH / 2;

        posByEventId.set(ev.id, { x1: x1Raw, x2: x2Raw, y: yCenter });

        if (x2Raw < labelWidth - 16 || x1Raw > plotRight + 16) continue;

        const tc = tokenColors(p, ev.status === "info" ? (row.lane.colorToken || "info") : ev.status);
        const isSelected = ev.id === state.selectedEventId || ev.id === state.inspectionEventId;

        if (!isPoint) {
          const bx = Math.max(labelWidth, x1Raw);
          const bx2 = Math.min(plotRight, Math.max(x1Raw + 4, x2Raw));
          const bw = Math.max(3, bx2 - bx);
          const bh = Math.max(10, subH - 2);
          const by = yCenter - bh / 2;

          ctx.fillStyle = tc.subtle;
          ctx.strokeStyle = isSelected ? p.accentSolid : tc.solid;
          ctx.lineWidth = isSelected ? 2 : 1;
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") {
            ctx.roundRect(bx, by, bw, bh, 3);
          } else {
            ctx.rect(bx, by, bw, bh);
          }
          ctx.fill();
          ctx.stroke();

          // Left accent bar
          ctx.fillStyle = tc.solid;
          ctx.fillRect(bx, by, Math.min(3, bw), bh);

          if (ev.label && bw > 34) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(bx + 5, by, Math.max(0, bw - 8), bh);
            ctx.clip();
            ctx.fillStyle = tc.fg;
            ctx.font = `500 11px ${p.font}`;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(ev.label, bx + 6, yCenter);
            ctx.restore();
          }

          state.hits.push({ x1: bx, x2: bx + bw, y1: by, y2: by + bh, event: ev });
        } else {
          const r = isSelected ? 6 : 4.5;
          ctx.fillStyle = tc.solid;
          ctx.strokeStyle = isSelected ? p.fg : p.bgCanvas;
          ctx.lineWidth = isSelected ? 2 : 1.25;
          drawMarkerShape(ctx, ev.shape || "circle", x1Raw, yCenter, r);
          ctx.fill();
          ctx.stroke();

          if (ev.label && (state.range[1] - state.range[0]) / Math.max(1, plotWidth()) < 150) {
            ctx.fillStyle = p.fg;
            ctx.font = `500 10px ${p.font}`;
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(ev.label, x1Raw + r + 4, yCenter);
          }

          state.hits.push({ x1: x1Raw - r - 4, x2: x1Raw + r + 4, y1: yCenter - r - 4, y2: yCenter + r + 4, event: ev });
        }
      }
    }

    // Inter-lane links
    for (let i = 0; i < state.links.length; i++) {
      const link = state.links[i];
      const fromId = String(link.fromEventId ?? link.from ?? "");
      const toId = String(link.toEventId ?? link.to ?? "");
      const a = posByEventId.get(fromId);
      const b = posByEventId.get(toId);
      if (!a || !b) continue;
      if (Math.max(a.x2, b.x1) < labelWidth - 20 || Math.min(a.x2, b.x1) > plotRight + 20) continue;

      const x1 = a.x2;
      const y1 = a.y;
      const x2 = b.x1;
      const y2 = b.y;
      const style = String(link.style || "bezier").toLowerCase();

      ctx.save();
      ctx.strokeStyle = p.accentSolid;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      if (style === "orthogonal") {
        const mx = (x1 + x2) / 2;
        ctx.lineTo(mx, y1);
        ctx.lineTo(mx, y2);
        ctx.lineTo(x2, y2);
      } else {
        const dx = Math.max(24, Math.abs(x2 - x1) * 0.45);
        ctx.bezierCurveTo(x1 + dx, y1, x2 - dx, y2, x2, y2);
      }
      ctx.stroke();

      // Tiny arrowhead at target
      ctx.fillStyle = p.accentSolid;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - 5, y2 - 3);
      ctx.lineTo(x2 - 5, y2 + 3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Over-events annotations
    drawAnnotations(ctx, "over-events", plotRight, plotTop, plotBottom);

    // Subtle hover hairline
    if (state.hoverPoint && state.hoverPoint.x >= labelWidth && state.hoverPoint.x <= plotRight) {
      const hx = Math.round(state.hoverPoint.x) + 0.5;
      ctx.save();
      ctx.strokeStyle = p.fgMuted;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, plotTop);
      ctx.lineTo(hx, plotBottom);
      ctx.stroke();
      ctx.restore();
    }

    // Active inspection line
    if (state.inspectionMs != null) {
      const ix = xOf(state.inspectionMs);
      if (ix >= labelWidth && ix <= plotRight) {
        ctx.save();
        ctx.strokeStyle = p.accentSolid;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ix, plotTop);
        ctx.lineTo(ix, plotBottom);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore(); // End plot clip

    // Top 2-tier ruler
    ctx.fillStyle = p.bgSurface;
    ctx.fillRect(labelWidth, 0, w - labelWidth, RULER_HEIGHT);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, RULER_HEIGHT - 0.5);
    ctx.lineTo(w, RULER_HEIGHT - 0.5);
    ctx.stroke();

    // Subtle horizontal split between date tier and time tier
    ctx.strokeStyle = p.borderLight;
    ctx.beginPath();
    ctx.moveTo(labelWidth, 17.5);
    ctx.lineTo(w, 17.5);
    ctx.stroke();

    let lastDateStr = "";
    ctx.font = `500 10px ${p.mono}`;
    ctx.textBaseline = "middle";
    for (let i = 0; i < tickValues.length; i++) {
      const t = tickValues[i];
      const x = xOf(t);
      if (x < labelWidth - 10 || x > plotRight + 10) continue;

      const dateStr = formatShortDate(t, locale, timeZone);
      if (i === 0 || dateStr !== lastDateStr) {
        lastDateStr = dateStr;
        ctx.fillStyle = p.fg;
        ctx.textAlign = "left";
        ctx.fillText(dateStr, Math.max(labelWidth + 4, x + 3), 9);
      }

      const timeStr = formatIsoClock(t, locale, timeZone, step < 1000);
      ctx.fillStyle = p.fgMuted;
      ctx.textAlign = "center";
      if (x > labelWidth + 24 && x < plotRight - 24) {
        ctx.fillText(timeStr, x, 26);
      }
      ctx.strokeStyle = p.border;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, RULER_HEIGHT - 5);
      ctx.lineTo(Math.round(x) + 0.5, RULER_HEIGHT);
      ctx.stroke();
    }

    // Inspection triangle marker on ruler
    if (state.inspectionMs != null) {
      const ix = xOf(state.inspectionMs);
      if (ix >= labelWidth && ix <= plotRight) {
        ctx.fillStyle = p.accentSolid;
        ctx.beginPath();
        ctx.moveTo(ix - 5, RULER_HEIGHT - 9);
        ctx.lineTo(ix + 5, RULER_HEIGHT - 9);
        ctx.lineTo(ix, RULER_HEIGHT);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Left lane labels column
    ctx.fillStyle = p.bgSurface;
    ctx.fillRect(0, 0, labelWidth, h);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(labelWidth - 0.5, 0);
    ctx.lineTo(labelWidth - 0.5, h);
    ctx.moveTo(0, RULER_HEIGHT - 0.5);
    ctx.lineTo(labelWidth, RULER_HEIGHT - 0.5);
    ctx.stroke();

    ctx.fillStyle = p.fgMuted;
    ctx.font = `600 10px ${p.font}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(t("na.timeline.lanes", locale === "en-GB" ? "LANES" : "ДОРОЖКИ"), 8, RULER_HEIGHT / 2);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, plotTop, labelWidth - 1, viewH);
    ctx.clip();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const ry = plotTop + row.top - state.scrollY;
      if (ry + row.height < plotTop || ry > plotBottom) continue;
      if (i % 2 === 1) {
        ctx.fillStyle = p.bgSurfaceAlt;
        ctx.fillRect(0, ry, labelWidth - 1, row.height);
      }
      const tc = tokenColors(p, row.lane.colorToken);
      ctx.fillStyle = tc.solid;
      ctx.fillRect(0, ry, 3, row.height);

      ctx.fillStyle = p.fg;
      ctx.font = `500 12px ${p.font}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(row.lane.label, 9, ry + row.height / 2, labelWidth - 16);

      ctx.strokeStyle = p.borderLight;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(ry + row.height) + 0.5);
      ctx.lineTo(labelWidth - 1, Math.round(ry + row.height) + 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function navXOf(ms) {
    const w = navCanvas ? navCanvas.clientWidth : 1;
    const span = Math.max(1, state.extent[1] - state.extent[0]);
    return 6 + ((ms - state.extent[0]) / span) * Math.max(1, w - 12);
  }

  function navMsOf(x) {
    const w = navCanvas ? navCanvas.clientWidth : 1;
    const span = Math.max(1, state.extent[1] - state.extent[0]);
    return state.extent[0] + ((x - 6) / Math.max(1, w - 12)) * span;
  }

  function drawNavigator() {
    if (!navCanvas) return;
    const w = navCanvas.clientWidth;
    const h = navHeight;
    if (w < 10) return;

    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (navCanvas.width !== pw || navCanvas.height !== ph) {
      navCanvas.width = pw;
      navCanvas.height = ph;
    }

    const ctx = navCanvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = state.palette;

    ctx.fillStyle = p.bgSurfaceAlt;
    ctx.fillRect(0, 0, w, h);

    // 256-bin logarithmic histogram
    let maxCount = 1;
    for (let i = 0; i < state.counts.length; i++) {
      if (state.counts[i] > maxCount) maxCount = state.counts[i];
    }
    const barAreaH = h - 20;
    const barW = (w - 12) / state.counts.length;
    const logMax = Math.log1p(maxCount);
    ctx.fillStyle = p.fgSubtle;
    for (let i = 0; i < state.counts.length; i++) {
      const n = state.counts[i];
      if (!n) continue;
      const bh = (Math.log1p(n) / logMax) * (barAreaH - 4);
      ctx.fillRect(6 + i * barW, h - 16 - bh, Math.max(1, barW - 0.5), bh);
    }

    // Active viewport window
    const rx1 = Math.max(6, Math.min(w - 6, navXOf(state.range[0])));
    const rx2 = Math.max(rx1 + 4, Math.min(w - 6, navXOf(state.range[1])));

    ctx.save();
    ctx.fillStyle = p.accentSubtle;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(rx1, 2, rx2 - rx1, h - 18);
    ctx.restore();

    ctx.strokeStyle = p.accentSolid;
    ctx.lineWidth = 2;
    ctx.strokeRect(rx1, 2, rx2 - rx1, h - 18);

    // Left / right resize handles
    ctx.fillStyle = p.accentSolid;
    ctx.fillRect(rx1 - 3, 6, 6, h - 26);
    ctx.fillRect(rx2 - 3, 6, 6, h - 26);

    // Extent axis labels
    ctx.fillStyle = p.fgMuted;
    ctx.font = `500 10px ${p.mono}`;
    ctx.textBaseline = "bottom";
    for (let i = 0; i <= 4; i++) {
      const t = state.extent[0] + ((state.extent[1] - state.extent[0]) * i) / 4;
      const x = 6 + ((w - 12) * i) / 4;
      ctx.textAlign = i === 0 ? "left" : i === 4 ? "right" : "center";
      ctx.fillText(formatShortDate(t, locale, timeZone) + " " + formatIsoClock(t, locale, timeZone), x, h - 2);
    }

    navCanvas.setAttribute("aria-valuemin", String(state.extent[0]));
    navCanvas.setAttribute("aria-valuemax", String(state.extent[1]));
    navCanvas.setAttribute("aria-valuenow", String((state.range[0] + state.range[1]) / 2));
  }

  // Main canvas pointer & wheel handling
  let dragState = null;

  function pointOf(ev, el) {
    const r = el.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top };
  }

  function hitTestEvent(pt) {
    for (let i = state.hits.length - 1; i >= 0; i--) {
      const h = state.hits[i];
      if (pt.x >= h.x1 && pt.x <= h.x2 && pt.y >= h.y1 && pt.y <= h.y2) {
        return h.event;
      }
    }
    return null;
  }

  const onMainPointerDown = (ev) => {
    if (ev.button !== 0) return;
    const pt = pointOf(ev, canvas);
    if (pt.x < labelWidth) return;
    canvas.setPointerCapture?.(ev.pointerId);
    if (pt.y <= RULER_HEIGHT) {
      dragState = { mode: "scrub", pointerId: ev.pointerId, startX: pt.x };
      setInspectionTime(msOf(pt.x), true, true);
    } else {
      dragState = {
        mode: "pan",
        pointerId: ev.pointerId,
        startX: pt.x,
        startY: pt.y,
        rangeStart: state.range[0],
        rangeEnd: state.range[1],
        scrollStart: state.scrollY,
      };
    }
  };

  const onMainPointerMove = (ev) => {
    const pt = pointOf(ev, canvas);
    state.hoverPoint = pt;
    if (!dragState) {
      const onRuler = pt.y <= RULER_HEIGHT && pt.x >= labelWidth;
      canvas.classList.toggle("is-ruler", onRuler);
      if (pt.x < labelWidth) {
        canvas.style.cursor = "default";
      } else if (onRuler) {
        canvas.style.cursor = "ew-resize";
      } else if (hitTestEvent(pt)) {
        canvas.style.cursor = "pointer";
      } else {
        canvas.style.cursor = "grab";
      }
      scheduleDraw();
      return;
    }
    if (ev.pointerId !== dragState.pointerId) return;
    if (dragState.mode === "scrub") {
      canvas.style.cursor = "ew-resize";
      setInspectionTime(msOf(pt.x), true, false);
    } else if (dragState.mode === "pan") {
      canvas.style.cursor = "grabbing";
      const dx = pt.x - dragState.startX;
      const span = dragState.rangeEnd - dragState.rangeStart;
      const deltaMs = (dx / plotWidth()) * span;
      setRange(dragState.rangeStart - deltaMs, dragState.rangeEnd - deltaMs, false);
      if (state.maxScrollY > 0) {
        const dy = pt.y - dragState.startY;
        state.scrollY = Math.max(0, Math.min(state.maxScrollY, dragState.scrollStart - dy));
      }
    }
  };

  const onMainPointerUp = (ev) => {
    if (!dragState || ev.pointerId !== dragState.pointerId) return;
    const d = dragState;
    dragState = null;
    if (canvas.hasPointerCapture?.(ev.pointerId)) {
      canvas.releasePointerCapture(ev.pointerId);
    }
    const pt = pointOf(ev, canvas);
    if (d.mode === "scrub") {
      setInspectionTime(msOf(pt.x), true, true);
    } else if (d.mode === "pan") {
      if (Math.hypot(pt.x - d.startX, pt.y - d.startY) < 4) {
        const hit = hitTestEvent(pt);
        if (hit) {
          state.selectedEventId = hit.id;
          state.inspectionEventId = hit.id;
          state.inspectionMs = hit.startMs;
          updateReadout();
          scheduleDraw();
          onEventSelectCb?.(hit);
          emitInspect({ timestampMs: hit.startMs, eventId: hit.id, event: hit, deltaMs: 0 }, true);
        } else {
          setInspectionTime(msOf(pt.x), true, true);
        }
      } else if (onRangeCb) {
        onRangeCb({ startMs: state.range[0], endMs: state.range[1] });
      }
    }
  };

  const onMainPointerLeave = () => {
    if (!dragState) {
      state.hoverPoint = null;
      canvas.classList.remove("is-ruler");
      canvas.style.cursor = "";
      scheduleDraw();
    }
  };

  const onMainWheel = (ev) => {
    const pt = pointOf(ev, canvas);
    if (pt.x < labelWidth) {
      if (state.maxScrollY > 0) {
        ev.preventDefault();
        state.scrollY = Math.max(0, Math.min(state.maxScrollY, state.scrollY + ev.deltaY));
        scheduleDraw();
      }
      return;
    }
    ev.preventDefault();
    const span = state.range[1] - state.range[0];
    if (pt.y <= RULER_HEIGHT) {
      // Wheel on top ruler pans horizontally
      const delta = (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY);
      panByMs((delta / plotWidth()) * span * 0.9);
    } else {
      // Wheel on lanes body zooms smoothly around pointer timestamp
      const factor = Math.exp(Math.sign(ev.deltaY || 1) * Math.min(0.35, Math.abs(ev.deltaY) * 0.002 + 0.12));
      zoomBy(factor, pt.x);
    }
  };

  const onMainKeyDown = (ev) => {
    const span = state.range[1] - state.range[0];
    if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      panByMs(-span * 0.15);
    } else if (ev.key === "ArrowRight") {
      ev.preventDefault();
      panByMs(span * 0.15);
    } else if (ev.key === "+" || ev.key === "=") {
      ev.preventDefault();
      zoomBy(0.7);
    } else if (ev.key === "-") {
      ev.preventDefault();
      zoomBy(1.4);
    } else if (ev.key === "Home") {
      ev.preventDefault();
      fitAll();
    }
  };

  canvas.addEventListener("pointerdown", onMainPointerDown);
  canvas.addEventListener("pointermove", onMainPointerMove);
  canvas.addEventListener("pointerup", onMainPointerUp);
  canvas.addEventListener("pointercancel", onMainPointerUp);
  canvas.addEventListener("pointerleave", onMainPointerLeave);
  canvas.addEventListener("wheel", onMainWheel, { passive: false });
  canvas.addEventListener("keydown", onMainKeyDown);

  // Navigator interactions with dynamic resize/grab/crosshair cursors
  let navDrag = null;
  const updateNavCursor = (ev) => {
    if (!navCanvas) return;
    if (navDrag) {
      navCanvas.style.cursor =
        navDrag.kind === "left" || navDrag.kind === "right"
          ? "ew-resize"
          : navDrag.kind === "pan"
            ? "grabbing"
            : "crosshair";
      return;
    }
    const x = pointOf(ev, navCanvas).x;
    const left = navXOf(state.range[0]);
    const right = navXOf(state.range[1]);
    if (Math.abs(x - left) < 9 || Math.abs(x - right) < 9) {
      navCanvas.style.cursor = "ew-resize";
    } else if (x > left && x < right) {
      navCanvas.style.cursor = "grab";
    } else {
      navCanvas.style.cursor = "pointer";
    }
  };

  const onNavPointerDown = (ev) => {
    if (!navCanvas || ev.button !== 0) return;
    const x = pointOf(ev, navCanvas).x;
    const left = navXOf(state.range[0]);
    const right = navXOf(state.range[1]);
    const kind =
      Math.abs(x - left) < 9 ? "left"
      : Math.abs(x - right) < 9 ? "right"
      : x > left && x < right ? "pan"
      : "new";
    navCanvas.setPointerCapture?.(ev.pointerId);
    navDrag = { pointerId: ev.pointerId, startX: x, range: [...state.range], kind };
    updateNavCursor(ev);
  };

  const onNavPointerMove = (ev) => {
    if (!navCanvas) return;
    updateNavCursor(ev);
    if (!navDrag || ev.pointerId !== navDrag.pointerId) return;
    const x = pointOf(ev, navCanvas).x;
    const [lo, hi] = state.extent;
    let a = navDrag.range[0];
    let b = navDrag.range[1];
    if (navDrag.kind === "pan") {
      const dt = navMsOf(x) - navMsOf(navDrag.startX);
      a += dt;
      b += dt;
    } else if (navDrag.kind === "left") {
      a = Math.min(b - 200, navMsOf(x));
    } else if (navDrag.kind === "right") {
      b = Math.max(a + 200, navMsOf(x));
    } else {
      a = Math.min(navMsOf(navDrag.startX), navMsOf(x));
      b = Math.max(navMsOf(navDrag.startX), navMsOf(x));
    }
    const span = Math.max(200, b - a);
    if (navDrag.kind === "pan") {
      if (a < lo) { a = lo; b = lo + span; }
      if (b > hi) { b = hi; a = hi - span; }
    } else {
      a = Math.max(lo, a);
      b = Math.min(hi, b);
    }
    if (b - a >= 200) setRange(a, b, false);
  };

  const onNavPointerUp = (ev) => {
    if (!navCanvas || !navDrag || ev.pointerId !== navDrag.pointerId) return;
    const d = navDrag;
    navDrag = null;
    if (navCanvas.hasPointerCapture?.(ev.pointerId)) {
      navCanvas.releasePointerCapture(ev.pointerId);
    }
    const x = pointOf(ev, navCanvas).x;
    if (d.kind === "new" && Math.abs(x - d.startX) < 4) {
      const center = navMsOf(x);
      const half = (d.range[1] - d.range[0]) / 2;
      const [lo, hi] = state.extent;
      let a = center - half;
      let b = center + half;
      if (a < lo) { a = lo; b = Math.min(hi, lo + half * 2); }
      if (b > hi) { b = hi; a = Math.max(lo, hi - half * 2); }
      setRange(a, b, true);
    } else if (onRangeCb) {
      onRangeCb({ startMs: state.range[0], endMs: state.range[1] });
    }
    updateNavCursor(ev);
  };

  const onNavPointerLeave = () => {
    if (!navCanvas || navDrag) return;
    navCanvas.style.cursor = "";
  };

  const onNavKeyDown = (ev) => {
    const [a, b] = state.range;
    const step = (b - a) * 0.1;
    if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      setRange(a - step, b - step, true);
    } else if (ev.key === "ArrowRight") {
      ev.preventDefault();
      setRange(a + step, b + step, true);
    } else if (ev.key === "Home") {
      ev.preventDefault();
      setRange(state.extent[0], state.extent[0] + (b - a), true);
    } else if (ev.key === "End") {
      ev.preventDefault();
      setRange(state.extent[1] - (b - a), state.extent[1], true);
    }
  };

  if (navCanvas) {
    navCanvas.addEventListener("pointerdown", onNavPointerDown);
    navCanvas.addEventListener("pointermove", onNavPointerMove);
    navCanvas.addEventListener("pointerup", onNavPointerUp);
    navCanvas.addEventListener("pointercancel", onNavPointerUp);
    navCanvas.addEventListener("pointerleave", onNavPointerLeave);
    navCanvas.addEventListener("keydown", onNavKeyDown);
  }

  // Observe container resize
  const stopResize = observeResize(stage, () => {
    scheduleDraw();
    scheduleNavDraw();
  });

  // React to theme / density changes via MutationObserver (guarded for Node).
  // Observe both documentElement (standalone) and nearest themed ancestor (.na-shell in Blazor).
  let themeObserver = null;
  if (typeof globalThis.MutationObserver === "function" && doc.documentElement) {
    themeObserver = new globalThis.MutationObserver(() => {
      state.palette = readThemePalette(root);
      scheduleDraw();
      scheduleNavDraw();
    });
    const observerOpts = {
      attributes: true,
      attributeFilter: ["data-na-theme", "data-na-density", "data-na-panel-scheme", "data-na-font-scale"],
    };
    themeObserver.observe(doc.documentElement, observerOpts);
    const themeHost = container.closest?.("[data-na-theme], .na-shell");
    if (themeHost && themeHost !== doc.documentElement) {
      themeObserver.observe(themeHost, observerOpts);
    }
  }

  // Initial data load
  setData(options);

  function dispose() {
    state.disposed = true;
    cancelRaf(state.frameId);
    cancelRaf(state.navFrameId);
    if (state.pendingInspectTimer) {
      clearTimeout(state.pendingInspectTimer);
      state.pendingInspectTimer = null;
    }
    stopResize();
    themeObserver?.disconnect();
    canvas.removeEventListener("pointerdown", onMainPointerDown);
    canvas.removeEventListener("pointermove", onMainPointerMove);
    canvas.removeEventListener("pointerup", onMainPointerUp);
    canvas.removeEventListener("pointercancel", onMainPointerUp);
    canvas.removeEventListener("pointerleave", onMainPointerLeave);
    canvas.removeEventListener("wheel", onMainWheel);
    canvas.removeEventListener("keydown", onMainKeyDown);
    if (navCanvas) {
      navCanvas.removeEventListener("pointerdown", onNavPointerDown);
      navCanvas.removeEventListener("pointermove", onNavPointerMove);
      navCanvas.removeEventListener("pointerup", onNavPointerUp);
      navCanvas.removeEventListener("pointercancel", onNavPointerUp);
      navCanvas.removeEventListener("pointerleave", onNavPointerLeave);
      navCanvas.removeEventListener("keydown", onNavKeyDown);
    }
    root.remove();
  }

  return {
    setData,
    setRange: (startMs, endMs) => setRange(startMs, endMs, false),
    setInspectionTime: (ts) => setInspectionTime(ts, false, false),
    fitAll,
    zoomBy,
    dispose,
  };
}

/**
 * Blazor interop helper that bridges JS timeline callbacks to a DotNetObjectReference.
 */
export function mountTimelineForBlazor(container, options = {}, dotNetRef = null) {
  return mountTimeline(container, {
    ...options,
    onInspect: dotNetRef
      ? (p) => {
          if (p.timestampMs != null) {
            void dotNetRef.invokeMethodAsync("HandleInspectAsync", p.timestampMs, p.eventId ?? null, p.deltaMs ?? null);
          }
        }
      : null,
    onEventSelect: dotNetRef
      ? (ev) => {
          if (ev?.id != null) {
            void dotNetRef.invokeMethodAsync("HandleEventSelectAsync", String(ev.id));
          }
        }
      : null,
    onRangeChange: dotNetRef
      ? (r) => {
          void dotNetRef.invokeMethodAsync("HandleRangeChangeAsync", r.startMs, r.endMs);
        }
      : null,
  });
}
