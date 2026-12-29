// NaWebUI.ImageViewer — Unified zero-dependency image viewer, always-grouped gallery,
// and synchronous 2-image comparator (ExactLock + CoupledWithTrim).
// Pure math helpers are exported separately for DOM-free `node --test` verification.

import { attachPointerDrag, observeResize, pushDismissLayer } from "../../NaWebUI.Core/js/na-core.mjs";

const MIN_SCALE = 0.02;
const MAX_SCALE = 32;
const MIN_TRIM_SCALE = 0.25;
const MAX_TRIM_SCALE = 4.0;
const MIN_STRIP_WIDTH = 184;
const MAX_STRIP_WIDTH = 420;
const MIN_THUMB_H = 44;
const MAX_THUMB_H = 220;
const DEFAULT_MAX_CACHE_BYTES = 24 * 1024 * 1024;
const DEFAULT_MAX_CACHE_RECENT = 10;
const DEFAULT_MAX_CACHE_REFS = 128;

// ---------------------------------------------------------------------------
// Pure Camera & Grouping Math (DOM-free)
// ---------------------------------------------------------------------------

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeRotation(degrees) {
  const r = Number(degrees) || 0;
  return ((Math.round(r / 90) * 90) % 360 + 360) % 360;
}

/**
 * Creates a fresh unified camera state (`base + per-pane trim delta`).
 */
export function createCameraState(overrides = {}) {
  const base = overrides.base ?? {};
  const trims = overrides.trims ?? {};
  const trimA = trims.A ?? {};
  const trimB = trims.B ?? {};
  return {
    base: {
      fit: base.fit !== undefined ? Boolean(base.fit) : true,
      scale: Number.isFinite(base.scale) && base.scale > 0 ? base.scale : 1,
      panX: Number.isFinite(base.panX) ? base.panX : 0,
      panY: Number.isFinite(base.panY) ? base.panY : 0,
      rotation: normalizeRotation(base.rotation ?? 0),
      pixelated: Boolean(base.pixelated),
    },
    trims: {
      A: {
        dScale: Number.isFinite(trimA.dScale) && trimA.dScale > 0 ? trimA.dScale : 1,
        dx: Number.isFinite(trimA.dx) ? trimA.dx : 0,
        dy: Number.isFinite(trimA.dy) ? trimA.dy : 0,
      },
      B: {
        dScale: Number.isFinite(trimB.dScale) && trimB.dScale > 0 ? trimB.dScale : 1,
        dx: Number.isFinite(trimB.dx) ? trimB.dx : 0,
        dy: Number.isFinite(trimB.dy) ? trimB.dy : 0,
      },
    },
    syncMode: overrides.syncMode === "coupled-trim" ? "coupled-trim" : "exact",
  };
}

function cloneCameraState(state) {
  return createCameraState(state);
}

/**
 * Computes the effective base scale (either fit-to-viewport or explicit manual scale).
 */
export function computeBaseScale(state, naturalSize, viewportSize) {
  const nw = Math.max(1, Number(naturalSize?.width) || 1);
  const nh = Math.max(1, Number(naturalSize?.height) || 1);
  const vw = Math.max(1, Number(viewportSize?.width) || 1);
  const vh = Math.max(1, Number(viewportSize?.height) || 1);
  const rot = normalizeRotation(state?.base?.rotation ?? 0);
  const swapped = rot === 90 || rot === 270;
  const effW = swapped ? nh : nw;
  const effH = swapped ? nw : nh;
  const fitScale = Math.min(vw / effW, vh / effH);
  const baseScale = state?.base?.fit ? fitScale : clamp(state.base.scale, MIN_SCALE, MAX_SCALE);
  return { fitScale, baseScale, effW, effH, nw, nh, vw, vh, rotation: rot };
}

/**
 * Computes the pane transform strictly from `base` + optional `trim` (zero drift in `exact` mode).
 */
export function computePaneTransform(state, pane, naturalSize, viewportSize) {
  const safePane = pane === "B" ? "B" : "A";
  const metrics = computeBaseScale(state, naturalSize, viewportSize);
  const isTrimActive = state?.syncMode === "coupled-trim";
  const rawTrim = isTrimActive ? state?.trims?.[safePane] : null;
  const dScale = rawTrim ? clamp(rawTrim.dScale, MIN_TRIM_SCALE, MAX_TRIM_SCALE) : 1;
  const dx = rawTrim ? rawTrim.dx : 0;
  const dy = rawTrim ? rawTrim.dy : 0;

  const scale = metrics.baseScale * dScale;
  const tx = (state?.base?.panX ?? 0) + dx * metrics.baseScale;
  const ty = (state?.base?.panY ?? 0) + dy * metrics.baseScale;

  return {
    pane: safePane,
    fitScale: metrics.fitScale,
    baseScale: metrics.baseScale,
    scale,
    tx,
    ty,
    dScale,
    dx,
    dy,
    rotation: metrics.rotation,
    width: metrics.nw,
    height: metrics.nh,
    cssTransform: `translate(${tx}px, ${ty}px) rotate(${metrics.rotation}deg) scale(${scale})`,
  };
}

/**
 * Converts a point relative to viewport center into natural model pixel coordinates.
 */
export function clientToModel(pointFromCenter, transform, naturalSize) {
  const nw = Math.max(1, Number(naturalSize?.width) || transform.width || 1);
  const nh = Math.max(1, Number(naturalSize?.height) || transform.height || 1);
  const dx = (pointFromCenter?.x ?? 0) - transform.tx;
  const dy = (pointFromCenter?.y ?? 0) - transform.ty;
  const rad = (-transform.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const rx = (dx * cos - dy * sin) / transform.scale;
  const ry = (dx * sin + dy * cos) / transform.scale;
  return { x: rx + nw / 2, y: ry + nh / 2 };
}

/**
 * Converts a natural model pixel coordinate into a point relative to viewport center.
 */
export function modelToClient(modelPoint, transform, naturalSize) {
  const nw = Math.max(1, Number(naturalSize?.width) || transform.width || 1);
  const nh = Math.max(1, Number(naturalSize?.height) || transform.height || 1);
  const mx = ((modelPoint?.x ?? 0) - nw / 2) * transform.scale;
  const my = ((modelPoint?.y ?? 0) - nh / 2) * transform.scale;
  const rad = (transform.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: mx * cos - my * sin + transform.tx,
    y: mx * sin + my * cos + transform.ty,
  };
}

/**
 * Zooms around `pointerOffset` (measured from viewport center).
 * When `isTrimAdjust` is true and `syncMode === "coupled-trim"`, scales ONLY `trims[targetPane]`.
 */
export function applyZoomAt(
  state,
  factor,
  pointerOffset = { x: 0, y: 0 },
  targetPane = "A",
  isTrimAdjust = false,
  naturalSize = { width: 1000, height: 1000 },
  viewportSize = { width: 1000, height: 1000 },
) {
  const next = cloneCameraState(state);
  const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;
  const px = Number.isFinite(pointerOffset?.x) ? pointerOffset.x : 0;
  const py = Number.isFinite(pointerOffset?.y) ? pointerOffset.y : 0;
  const safePane = targetPane === "B" ? "B" : "A";

  if (isTrimAdjust && next.syncMode === "coupled-trim") {
    const oldT = next.trims[safePane];
    const metrics = computeBaseScale(next, naturalSize, viewportSize);
    const oldScale = metrics.baseScale * oldT.dScale;
    const newDScale = clamp(oldT.dScale * safeFactor, MIN_TRIM_SCALE, MAX_TRIM_SCALE);
    const newScale = metrics.baseScale * newDScale;
    const ratio = newScale / oldScale;

    const curTx = next.base.panX + oldT.dx * metrics.baseScale;
    const curTy = next.base.panY + oldT.dy * metrics.baseScale;
    const nextTx = px - (px - curTx) * ratio;
    const nextTy = py - (py - curTy) * ratio;

    next.trims[safePane] = {
      dScale: newDScale,
      dx: (nextTx - next.base.panX) / metrics.baseScale,
      dy: (nextTy - next.base.panY) / metrics.baseScale,
    };
    return next;
  }

  const metrics = computeBaseScale(next, naturalSize, viewportSize);
  const oldBase = metrics.baseScale;
  const newBase = clamp(oldBase * safeFactor, MIN_SCALE, MAX_SCALE);
  const ratio = newBase / oldBase;

  next.base.fit = false;
  next.base.scale = newBase;
  next.base.panX = px - (px - next.base.panX) * ratio;
  next.base.panY = py - (py - next.base.panY) * ratio;
  return next;
}

/**
 * Applies screen-space pan delta `(dx, dy)`.
 * In `coupled-trim` mode with `isTrimAdjust = true`, adjusts ONLY `trims[targetPane].dx/dy`
 * in natural/model pixels so aligned images zoom & pan together afterwards.
 */
export function applyPan(state, dx, dy, targetPane = "A", isTrimAdjust = false, baseScale = 1) {
  const next = cloneCameraState(state);
  const moveX = Number.isFinite(dx) ? dx : 0;
  const moveY = Number.isFinite(dy) ? dy : 0;
  const safePane = targetPane === "B" ? "B" : "A";
  const safeBase = Number.isFinite(baseScale) && baseScale > 0 ? baseScale : 1;

  if (isTrimAdjust && next.syncMode === "coupled-trim") {
    const t = next.trims[safePane];
    next.trims[safePane] = {
      dScale: t.dScale,
      dx: t.dx + moveX / safeBase,
      dy: t.dy + moveY / safeBase,
    };
    return next;
  }

  next.base.panX += moveX;
  next.base.panY += moveY;
  return next;
}

/**
 * Nudges `trims[targetPane]` by exact natural pixels (used by Shift+Arrow shortcuts).
 */
export function nudgeTrim(state, dxPx, dyPx, targetPane = "B") {
  const next = cloneCameraState(state);
  if (next.syncMode !== "coupled-trim") return next;
  const safePane = targetPane === "B" ? "B" : "A";
  const t = next.trims[safePane];
  next.trims[safePane] = {
    dScale: t.dScale,
    dx: t.dx + (Number.isFinite(dxPx) ? dxPx : 0),
    dy: t.dy + (Number.isFinite(dyPx) ? dyPx : 0),
  };
  return next;
}

/**
 * Resets per-pane trim delta (`"A"`, `"B"`, or both when omitted).
 */
export function resetTrim(state, pane) {
  const next = cloneCameraState(state);
  if (!pane || pane === "A") next.trims.A = { dScale: 1, dx: 0, dy: 0 };
  if (!pane || pane === "B") next.trims.B = { dScale: 1, dx: 0, dy: 0 };
  return next;
}

/**
 * Resets the base camera to fit/center/0° rotation. Preserves trims by default unless `clearTrims` is true.
 */
export function resetCamera(state, clearTrims = false) {
  const next = cloneCameraState(state);
  next.base = {
    fit: true,
    scale: 1,
    panX: 0,
    panY: 0,
    rotation: 0,
    pixelated: next.base.pixelated,
  };
  if (clearTrims) {
    next.trims.A = { dScale: 1, dx: 0, dy: 0 };
    next.trims.B = { dScale: 1, dx: 0, dy: 0 };
  }
  return next;
}

/**
 * Formats a trim delta readout in fixed-structure text suitable for `tabular-nums`.
 */
export function formatTrimDelta(trim) {
  const dScale = Number.isFinite(trim?.dScale) ? trim.dScale : 1;
  const dx = Math.round(Number.isFinite(trim?.dx) ? trim.dx : 0);
  const dy = Math.round(Number.isFinite(trim?.dy) ? trim.dy : 0);
  const sx = dx >= 0 ? `+${dx}` : `${dx}`;
  const sy = dy >= 0 ? `+${dy}` : `${dy}`;
  return `Δ ${(dScale * 100).toFixed(1)}% ${sx} ${sy} px`;
}

/**
 * Groups flat items by an active grouping definition (`null` or `"none"` returns 1 headerless group).
 */
export function groupImages(items, activeDefinition = null, allLabel = "All") {
  const list = Array.isArray(items) ? items : [];
  if (!activeDefinition || activeDefinition.id === "none" || activeDefinition.id === "all") {
    return [
      {
        key: "all",
        label: allLabel,
        items: list.slice(),
        showHeader: false,
        isPinned: false,
        isCollapsed: false,
      },
    ];
  }
  const map = new Map();
  const keyFn =
    typeof activeDefinition.keySelector === "function"
      ? activeDefinition.keySelector
      : (item) => item?.[activeDefinition.field ?? "groupKey"] ?? "";
  const labelFn =
    typeof activeDefinition.labelSelector === "function"
      ? activeDefinition.labelSelector
      : (key) => key || "—";

  for (const item of list) {
    const rawKey = String(keyFn(item) ?? "");
    const key = rawKey || "__empty__";
    let bucket = map.get(key);
    if (!bucket) {
      bucket = {
        key,
        label: String(labelFn(rawKey, item) ?? (rawKey || "—")),
        items: [],
        showHeader: true,
        isPinned: false,
        isCollapsed: false,
      };
      map.set(key, bucket);
    }
    bucket.items.push(item);
  }
  return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
}

// ---------------------------------------------------------------------------
// Bounded FrameCache with AbortController & img.decode()
// ---------------------------------------------------------------------------

export class FrameCache {
  #recent = new Map();
  #refs = new Map();
  #bytes = 0;
  #maxBytes;
  #maxRecent;
  #maxRefs;

  constructor(options = {}) {
    this.#maxBytes = options.maxBytes ?? DEFAULT_MAX_CACHE_BYTES;
    this.#maxRecent = options.maxRecent ?? DEFAULT_MAX_CACHE_RECENT;
    this.#maxRefs = options.maxRefs ?? DEFAULT_MAX_CACHE_REFS;
  }

  async getBlob(url, signal) {
    if (!url) return null;
    if (signal?.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
    let blob = this.#recent.get(url) ?? this.#refs.get(url)?.deref();
    if (!blob) {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      blob = await response.blob();
      if (signal?.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
    }
    this.#remember(url, blob);
    return blob;
  }

  async decodeToImage(url, signal) {
    if (!url) return null;
    if (url.startsWith("data:") || url.startsWith("blob:")) {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      if (signal?.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
      return { img, objectUrl: null, width: img.naturalWidth, height: img.naturalHeight };
    }
    let objectUrl = null;
    try {
      const blob = await this.getBlob(url, signal);
      if (!blob) return null;
      objectUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.decoding = "async";
      img.src = objectUrl;
      await img.decode();
      if (signal?.aborted) {
        URL.revokeObjectURL(objectUrl);
        throw signal.reason ?? new DOMException("Aborted", "AbortError");
      }
      return { img, objectUrl, width: img.naturalWidth, height: img.naturalHeight };
    } catch (err) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (err?.name === "AbortError") throw err;
      // Direct Image fallback for cross-origin URLs without CORS fetch headers
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      if (signal?.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError");
      return { img, objectUrl: null, width: img.naturalWidth, height: img.naturalHeight };
    }
  }

  prefetch(urls, signal) {
    for (const url of urls) {
      if (!url || signal?.aborted || url.startsWith("data:") || url.startsWith("blob:")) continue;
      if (this.#recent.has(url)) continue;
      void this.getBlob(url, signal).catch(() => {
        // Non-critical background prefetch failure; direct load will surface errors.
      });
    }
  }

  #remember(url, blob) {
    if (this.#recent.delete(url)) this.#bytes -= blob.size;
    this.#refs.delete(url);
    this.#refs.set(url, new WeakRef(blob));
    if (blob.size <= this.#maxBytes) {
      this.#recent.set(url, blob);
      this.#bytes += blob.size;
    }
    while (this.#recent.size > this.#maxRecent || this.#bytes > this.#maxBytes) {
      const [oldest, oldBlob] = this.#recent.entries().next().value;
      this.#bytes -= oldBlob.size;
      this.#recent.delete(oldest);
    }
    if (this.#refs.size > this.#maxRefs) {
      this.#refs.delete(this.#refs.keys().next().value);
    }
  }

  clear() {
    this.#recent.clear();
    this.#refs.clear();
    this.#bytes = 0;
  }
}

// ---------------------------------------------------------------------------
// Inline crisp SVG icons (Tabler-compatible 24x24 stroke icons)
// ---------------------------------------------------------------------------

const ICONS = {
  single: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>`,
  sideBySide: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="8" height="16" rx="1"/><rect x="13" y="4" width="8" height="16" rx="1"/></svg>`,
  wipe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="12" y1="2" x2="12" y2="22"/></svg>`,
  overlay: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="12" height="12" rx="1"/><rect x="9" y="9" width="12" height="12" rx="1"/></svg>`,
  diff: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/></svg>`,
  rotate: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.95 11a8 8 0 1 0 -.5 4m.5 5v-5h-5"/></svg>`,
  pixel: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6" fill="currentColor"/><rect x="4" y="14" width="6" height="6" fill="currentColor"/><rect x="14" y="14" width="6" height="6"/></svg>`,
  alpha: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/><rect x="3" y="3" width="6" height="6" fill="currentColor" opacity=".35"/><rect x="15" y="3" width="6" height="6" fill="currentColor" opacity=".35"/><rect x="9" y="9" width="6" height="6" fill="currentColor" opacity=".35"/><rect x="3" y="15" width="6" height="6" fill="currentColor" opacity=".35"/><rect x="15" y="15" width="6" height="6" fill="currentColor" opacity=".35"/></svg>`,
  wipeOrientV: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="12" y1="3" x2="12" y2="21"/><path d="M8 9l-3 3 3 3M16 9l3 3-3 3"/></svg>`,
  wipeOrientH: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="3" y1="12" x2="21" y2="12"/><path d="M9 8l3-3 3 3M9 16l3 3 3-3"/></svg>`,
  reset: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3 -6.7L3 8"/><path d="M3 3v5h5"/></svg>`,
  blink: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10h10l-4 -4"/><path d="M17 14h-10l4 4"/></svg>`,
};

const DEFAULT_TEXT_RU = {
  toggleStrip: "Показать или скрыть галерею",
  prev: "Предыдущее изображение (←)",
  next: "Следующее изображение (→)",
  zoomOut: "Уменьшить (−)",
  zoomIn: "Увеличить (+)",
  fit: "Вписать",
  fitTip: "Показать целиком (0)",
  native: "1:1",
  nativeTip: "Один пиксель изображения на пиксель экрана (1)",
  rotate: "Повернуть на 90°",
  pixelated: "Пиксели без сглаживания",
  alpha: "Шахматный фон для прозрачности",
  modeSingle: "1",
  modeSingleTip: "Одно изображение (A)",
  modeSideBySide: "A|B",
  modeSideBySideTip: "Два изображения рядом",
  modeWipe: "Шторка",
  modeWipeTip: "Разделительная шторка A/B",
  modeOverlay: "Слой",
  modeOverlayTip: "Наложение B поверх A с прозрачностью",
  modeDiff: "Разн.",
  modeDiffTip: "Разность пикселей (mix-blend-mode: difference)",
  syncExact: "1:1",
  syncExactTip: "Жёсткая синхронизация 1:1 без сдвига",
  syncTrim: "Сдвиг",
  syncTrimTip: "Связанный масштаб + независимая подгонка (Shift + перетаскивание / колесо / стрелки)",
  trimB: "Правка B",
  trimBTip: "Подгонять только B без удержания Shift",
  resetTrim: "Сбросить подгонку (Δ)",
  wipeOrient: "Сменить ориентацию шторки",
  blink: "Мигнуть",
  blinkTip: "Удерживайте для переключения A/B (пробел)",
  viewStrip: "Лента",
  viewGrid: "Сетка",
  thumbSize: "Размер миниатюр (Ctrl + колесо)",
  empty: "Нет изображений для отображения",
  close: "Закрыть",
  closeTip: "Закрыть (Esc)",
  splitter: "Ширина панели миниатюр",
  download: "Открыть оригинал",
  activeSlot: "Активный слот",
  slotTip: "Клик — в активный слот, Alt+клик — в слот B",
  wipeHandle: "Положение шторки",
};

const DEFAULT_TEXT_EN = {
  toggleStrip: "Toggle gallery strip",
  prev: "Previous image (←)",
  next: "Next image (→)",
  zoomOut: "Zoom out (−)",
  zoomIn: "Zoom in (+)",
  fit: "Fit",
  fitTip: "Fit to viewport (0)",
  native: "1:1",
  nativeTip: "Native 1:1 pixels (1)",
  rotate: "Rotate 90°",
  pixelated: "Pixelated crisp rendering",
  alpha: "Alpha checkerboard background",
  modeSingle: "1",
  modeSingleTip: "Single image (A)",
  modeSideBySide: "A|B",
  modeSideBySideTip: "Side-by-side comparison",
  modeWipe: "Wipe",
  modeWipeTip: "Split-wipe curtain A/B",
  modeOverlay: "Mix",
  modeOverlayTip: "Overlay B over A with opacity slider",
  modeDiff: "Diff",
  modeDiffTip: "Difference blend mode",
  syncExact: "1:1",
  syncExactTip: "Exact 1:1 lock with zero drift",
  syncTrim: "Trim",
  syncTrimTip: "Coupled camera + per-pane trim (Shift + drag / wheel / arrows)",
  trimB: "Trim B",
  trimBTip: "Adjust only pane B without holding Shift",
  resetTrim: "Reset trim delta",
  wipeOrient: "Toggle wipe orientation",
  blink: "Blink",
  blinkTip: "Hold to blink between A and B (Space)",
  viewStrip: "Strip",
  viewGrid: "Grid",
  thumbSize: "Thumbnail size (Ctrl + wheel)",
  empty: "No images to display",
  close: "Close",
  closeTip: "Close (Esc)",
  splitter: "Thumbnail panel width",
  download: "Open original",
  activeSlot: "Active slot",
  slotTip: "Click to assign active slot, Alt+click to assign slot B",
  wipeHandle: "Wipe curtain position",
};

function normalizeCompareMode(mode) {
  const m = String(mode ?? "single").toLowerCase();
  if (m === "sidebyside" || m === "side-by-side" || m === "ab") return "side-by-side";
  if (m === "splitwipe" || m === "split-wipe" || m === "wipe") return "split-wipe";
  if (m === "overlay" || m === "mix") return "overlay";
  if (m === "diff" || m === "difference") return "diff";
  return "single";
}

function normalizeSyncMode(mode) {
  const m = String(mode ?? "exact").toLowerCase();
  if (m === "coupledwithtrim" || m === "coupled-trim" || m === "trim") return "coupled-trim";
  return "exact";
}

function el(tag, className, attrs = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null) continue;
    if (k === "text") node.textContent = String(v);
    else if (k === "html") node.innerHTML = String(v);
    else node.setAttribute(k, String(v));
  }
  return node;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  return node;
}

function renderSvgOverlays(svg, item, naturalW, naturalH) {
  svg.replaceChildren();
  const shapes = item?.overlays;
  if (!Array.isArray(shapes) || shapes.length === 0 || naturalW <= 0 || naturalH <= 0) {
    svg.setAttribute("viewBox", "0 0 1 1");
    return;
  }
  svg.setAttribute("viewBox", `0 0 ${naturalW} ${naturalH}`);

  for (const s of shapes) {
    const kind = String(s.kind ?? "rect").toLowerCase();
    const isNorm = Boolean(s.normalized);
    const sx = isNorm ? naturalW : 1;
    const sy = isNorm ? naturalH : 1;
    const stroke = s.strokeColor || "var(--na-accent)";
    const fill = s.fillColor || "none";
    const strokeWidth = Number.isFinite(s.strokeWidth) ? s.strokeWidth : 2;

    if (kind === "rect") {
      svg.appendChild(
        svgEl("rect", {
          x: (s.x ?? 0) * sx,
          y: (s.y ?? 0) * sy,
          width: (s.width ?? 0) * sx,
          height: (s.height ?? 0) * sy,
          stroke,
          fill,
          "stroke-width": strokeWidth,
          "vector-effect": "non-scaling-stroke",
        }),
      );
      if (s.label) {
        const label = svgEl("text", {
          x: (s.x ?? 0) * sx + 4,
          y: Math.max(12, (s.y ?? 0) * sy - 4),
          fill: stroke,
          "font-size": Math.max(12, Math.min(28, naturalW * 0.018)),
          "font-weight": "600",
        });
        label.textContent = String(s.label);
        svg.appendChild(label);
      }
    } else if (kind === "polygon" && Array.isArray(s.points) && s.points.length >= 2) {
      const pts = s.points.map((p) => `${(p[0] ?? p.x ?? 0) * sx},${(p[1] ?? p.y ?? 0) * sy}`).join(" ");
      svg.appendChild(
        svgEl("polygon", {
          points: pts,
          stroke,
          fill,
          "stroke-width": strokeWidth,
          "vector-effect": "non-scaling-stroke",
        }),
      );
    } else if (kind === "line" && Array.isArray(s.points) && s.points.length >= 2) {
      const p0 = s.points[0];
      const p1 = s.points[1];
      svg.appendChild(
        svgEl("line", {
          x1: (p0[0] ?? p0.x ?? 0) * sx,
          y1: (p0[1] ?? p0.y ?? 0) * sy,
          x2: (p1[0] ?? p1.x ?? 0) * sx,
          y2: (p1[1] ?? p1.y ?? 0) * sy,
          stroke,
          "stroke-width": strokeWidth,
          "vector-effect": "non-scaling-stroke",
        }),
      );
    } else if (kind === "label" && s.label) {
      const label = svgEl("text", {
        x: (s.x ?? 0) * sx,
        y: (s.y ?? 0) * sy,
        fill: stroke,
        "font-size": Math.max(12, Math.min(28, naturalW * 0.02)),
        "font-weight": "600",
      });
      label.textContent = String(s.label);
      svg.appendChild(label);
    }
  }
}

// ---------------------------------------------------------------------------
// Standalone Mounted Viewer Controller
// ---------------------------------------------------------------------------

/**
 * Mounts an interactive NaWebUI ImageViewer inside `container`.
 * Works standalone in pure HTML+JS and as the backing engine for the Blazor RCL.
 */
export function mountImageViewer(container, options = {}) {
  if (!container || (typeof container.isConnected === "boolean" && !container.isConnected)) {
    return {
      update() {},
      resetTrim() {},
      resetCamera() {},
      setCompareMode() {},
      setSyncMode() {},
      setActiveGroupBy() {},
      getState() { return {}; },
      dispose() {},
    };
  }

  const cache = new FrameCache();
  const disposers = [];
  const collapsedKeys = new Set();
  const paneMeta = {
    A: { item: null, natural: { width: 1, height: 1 }, objectUrl: null, abort: null, transform: null },
    B: { item: null, natural: { width: 1, height: 1 }, objectUrl: null, abort: null, transform: null },
  };

  let text = {
    ...(options.language === "en" ? DEFAULT_TEXT_EN : DEFAULT_TEXT_RU),
    ...(options.texts ?? {}),
  };

  let state = {
    compareMode: normalizeCompareMode(options.compareMode),
    camera: createCameraState({ syncMode: normalizeSyncMode(options.syncMode), ...options.camera }),
    wipePercent: clamp(Number(options.wipePercent ?? 50), 0, 100),
    wipeOrientation: options.wipeOrientation === "horizontal" ? "horizontal" : "vertical",
    overlayOpacity: clamp(Number(options.overlayOpacity ?? 0.5), 0, 1),
    blinkState: null,
    trimBActive: Boolean(options.trimBActive),
    showStrip: options.showStrip !== undefined ? Boolean(options.showStrip) : true,
    stripWidth: clamp(Number(options.stripWidth ?? 216), MIN_STRIP_WIDTH, MAX_STRIP_WIDTH),
    viewMode: options.viewMode === "grid" ? "grid" : "strip",
    thumbSize: clamp(Number(options.thumbSize ?? 96), MIN_THUMB_H, MAX_THUMB_H),
    alphaPreview: Boolean(options.alphaPreview),
    activePane: options.activePane === "B" ? "B" : "A",
    selectedAId: options.selectedAId ?? null,
    selectedBId: options.selectedBId ?? null,
    activeGroupBy: options.activeGroupBy ?? "none",
    groupByLocked: Boolean(options.groupByLocked),
    showCloseButton: Boolean(options.showCloseButton),
  };

  let groupDefinitions = Array.isArray(options.groupDefinitions) ? options.groupDefinitions : [];
  let sourceGroups = [];
  let flatItems = [];

  if (Array.isArray(options.groups)) {
    sourceGroups = options.groups;
  } else if (Array.isArray(options.items)) {
    const def = groupDefinitions.find((d) => d.id === state.activeGroupBy) ?? null;
    sourceGroups = groupImages(options.items, def, text.allLabel ?? "All");
  }

  for (const g of sourceGroups) {
    if (g.isCollapsed || g.collapsed) collapsedKeys.add(g.key);
  }

  const root = el("div", "na-iv", { tabindex: "0", role: "region", "aria-label": options.ariaLabel ?? "Image Viewer" });
  root.style.setProperty("--na-iv-strip-w", `${state.stripWidth}px`);
  root.style.setProperty("--na-iv-thumb-h", `${state.thumbSize}px`);
  root.style.setProperty("--na-iv-wipe", `${state.wipePercent}%`);
  root.style.setProperty("--na-iv-opacity", String(state.overlayOpacity));

  // --- Toolbar ---
  const toolbar = el("div", "na-iv-toolbar");

  const grpNav = el("div", "na-iv-toolgroup");
  const btnStrip = el("button", "na-iv-icon-btn", { type: "button", "aria-label": text.toggleStrip, "data-tooltip": text.toggleStrip });
  btnStrip.innerHTML = `<i class="ti ti-list" aria-hidden="true"></i>`;
  const btnPrev = el("button", "na-iv-icon-btn", { type: "button", "aria-label": text.prev, "data-tooltip": text.prev });
  btnPrev.innerHTML = `<i class="ti ti-arrow-left" aria-hidden="true"></i>`;
  const outIndex = el("output", "na-iv-readout na-iv-readout-index", { "aria-live": "polite", text: "0 / 0" });
  const btnNext = el("button", "na-iv-icon-btn", { type: "button", "aria-label": text.next, "data-tooltip": text.next });
  btnNext.innerHTML = `<i class="ti ti-arrow-right" aria-hidden="true"></i>`;
  grpNav.append(btnStrip, btnPrev, outIndex, btnNext);

  const grpZoom = el("div", "na-iv-toolgroup");
  const btnZoomOut = el("button", "na-iv-icon-btn", { type: "button", "aria-label": text.zoomOut, "data-tooltip": text.zoomOut });
  btnZoomOut.innerHTML = `<i class="ti ti-minus" aria-hidden="true"></i>`;
  const outZoom = el("output", "na-iv-readout na-iv-readout-zoom", { text: "100%" });
  const btnZoomIn = el("button", "na-iv-icon-btn", { type: "button", "aria-label": text.zoomIn, "data-tooltip": text.zoomIn });
  btnZoomIn.innerHTML = `<i class="ti ti-plus" aria-hidden="true"></i>`;
  const btnFit = el("button", "na-iv-btn", { type: "button", text: text.fit, "data-tooltip": text.fitTip, "aria-label": text.fitTip });
  const btnNative = el("button", "na-iv-btn", { type: "button", text: text.native, "data-tooltip": text.nativeTip, "aria-label": text.nativeTip });
  const btnRotate = el("button", "na-iv-icon-btn", { type: "button", html: ICONS.rotate, "aria-label": text.rotate, "data-tooltip": text.rotate });
  const btnPixel = el("button", "na-iv-icon-btn", { type: "button", html: ICONS.pixel, "aria-label": text.pixelated, "data-tooltip": text.pixelated });
  const btnAlpha = el("button", "na-iv-icon-btn", { type: "button", html: ICONS.alpha, "aria-label": text.alpha, "data-tooltip": text.alpha });
  grpZoom.append(btnZoomOut, outZoom, btnZoomIn, btnFit, btnNative, btnRotate, btnPixel, btnAlpha);

  const grpMode = el("div", "na-iv-toolgroup");
  const segMode = el("div", "na-iv-seg", { role: "group", "aria-label": "Compare mode" });
  const modeButtons = [
    ["single", ICONS.single, text.modeSingle, text.modeSingleTip],
    ["side-by-side", ICONS.sideBySide, text.modeSideBySide, text.modeSideBySideTip],
    ["split-wipe", ICONS.wipe, text.modeWipe, text.modeWipeTip],
    ["overlay", ICONS.overlay, text.modeOverlay, text.modeOverlayTip],
    ["diff", ICONS.diff, text.modeDiff, text.modeDiffTip],
  ].map(([mode, icon, label, tip]) => {
    const b = el("button", "", { type: "button", "data-mode": mode, "aria-label": tip, "data-tooltip": tip, html: `${icon}<span>${label}</span>` });
    segMode.appendChild(b);
    return b;
  });
  grpMode.appendChild(segMode);

  const grpSync = el("div", "na-iv-toolgroup");
  const segSync = el("div", "na-iv-seg", { role: "group", "aria-label": "Sync mode" });
  const btnSyncExact = el("button", "", { type: "button", "data-sync": "exact", text: text.syncExact, "aria-label": text.syncExactTip, "data-tooltip": text.syncExactTip });
  const btnSyncTrim = el("button", "", { type: "button", "data-sync": "coupled-trim", text: text.syncTrim, "aria-label": text.syncTrimTip, "data-tooltip": text.syncTrimTip });
  segSync.append(btnSyncExact, btnSyncTrim);
  const btnTrimB = el("button", "na-iv-btn", { type: "button", text: text.trimB, "aria-label": text.trimBTip, "data-tooltip": text.trimBTip });
  const outDelta = el("output", "na-iv-readout na-iv-readout-delta", { text: formatTrimDelta(null) });
  const btnResetTrim = el("button", "na-iv-icon-btn", { type: "button", html: ICONS.reset, "aria-label": text.resetTrim, "data-tooltip": text.resetTrim });
  grpSync.append(segSync, btnTrimB, outDelta, btnResetTrim);

  // Mode-specific inline controls (Wipe orientation / Overlay opacity & Blink)
  const grpWipe = el("div", "na-iv-toolgroup");
  const btnWipeOrient = el("button", "na-iv-icon-btn", { type: "button", html: ICONS.wipeOrientV, "aria-label": text.wipeOrient, "data-tooltip": text.wipeOrient });
  const rngWipe = el("input", "na-iv-range", { type: "range", min: "0", max: "100", step: "1", value: String(state.wipePercent), "aria-label": text.wipeHandle });
  const outWipe = el("span", "na-iv-range-label", { text: `${Math.round(state.wipePercent)}%` });
  grpWipe.append(btnWipeOrient, rngWipe, outWipe);

  const grpOverlay = el("div", "na-iv-toolgroup");
  const rngOpacity = el("input", "na-iv-range", { type: "range", min: "0", max: "100", step: "1", value: String(Math.round(state.overlayOpacity * 100)), "aria-label": text.modeOverlayTip });
  const outOpacity = el("span", "na-iv-range-label", { text: `${Math.round(state.overlayOpacity * 100)}%` });
  const btnBlink = el("button", "na-iv-btn", { type: "button", html: `${ICONS.blink}<span>${text.blink}</span>`, "aria-label": text.blinkTip, "data-tooltip": text.blinkTip });
  grpOverlay.append(rngOpacity, outOpacity, btnBlink);

  const spacer = el("div", "na-iv-spacer");
  const grpEnd = el("div", "na-iv-toolgroup");
  const btnClose = el("button", "na-iv-icon-btn", { type: "button", "aria-label": text.close, "data-tooltip": text.closeTip });
  btnClose.innerHTML = `<i class="ti ti-x" aria-hidden="true"></i>`;
  grpEnd.appendChild(btnClose);
  grpEnd.hidden = !state.showCloseButton;

  toolbar.append(grpNav, grpZoom, grpMode, grpSync, grpWipe, grpOverlay, spacer, grpEnd);

  // --- Body: Strip + Splitter + Stage ---
  const body = el("div", "na-iv-body");
  const stripPane = el("aside", "na-iv-strip-pane");
  const stripHead = el("div", "na-iv-strip-head");

  const groupRow = el("div", "na-iv-strip-row");
  const segGroupBy = el("div", "na-iv-seg na-iv-strip-group-seg", { role: "group", "aria-label": "Group by" });
  groupRow.appendChild(segGroupBy);

  const viewRow = el("div", "na-iv-strip-row");
  const segView = el("div", "na-iv-seg na-iv-strip-view-seg", { role: "group", "aria-label": "Gallery view" });
  const btnViewStrip = el("button", "", { type: "button", "data-view": "strip", "aria-label": text.viewStrip, "data-tooltip": text.viewStrip });
  btnViewStrip.innerHTML = `<i class="ti ti-list" aria-hidden="true"></i>`;
  const btnViewGrid = el("button", "", { type: "button", "data-view": "grid", "aria-label": text.viewGrid, "data-tooltip": text.viewGrid });
  btnViewGrid.innerHTML = `<i class="ti ti-apps" aria-hidden="true"></i>`;
  segView.append(btnViewStrip, btnViewGrid);
  const rngThumb = el("input", "na-iv-range na-iv-strip-range", { type: "range", min: String(MIN_THUMB_H), max: String(MAX_THUMB_H), step: "4", value: String(state.thumbSize), "aria-label": text.thumbSize, "data-tooltip": text.thumbSize });
  viewRow.append(segView, rngThumb);

  stripHead.append(groupRow, viewRow);
  const stripScroll = el("div", "na-iv-strip-scroll", { role: "list", "data-view": state.viewMode });
  stripPane.append(stripHead, stripScroll);

  const splitter = el("div", "na-iv-splitter", {
    role: "separator",
    "aria-orientation": "vertical",
    "aria-label": text.splitter,
    "aria-valuemin": String(MIN_STRIP_WIDTH),
    "aria-valuemax": String(MAX_STRIP_WIDTH),
    "aria-valuenow": String(state.stripWidth),
    tabindex: "0",
    "data-tooltip": text.splitter,
  });

  // Stage with panes A & B
  const stage = el("div", "na-iv-stage", { "data-compare": state.compareMode, "data-wipe-orient": state.wipeOrientation });

  function buildPane(id) {
    const figure = el("figure", "na-iv-pane", { "data-pane": id });
    const head = el("figcaption", "na-iv-pane-head", { role: "button", tabindex: "0" });
    const badge = el("span", "na-iv-pane-badge", { text: id });
    const title = el("span", "na-iv-pane-title");
    const dims = el("span", "na-iv-pane-dims");
    head.append(badge, title, dims);

    const viewport = el("div", "na-iv-viewport");
    const layer = el("div", "na-iv-layer");
    const img = el("img", "", { alt: "", draggable: "false" });
    const svg = svgEl("svg", { class: "na-iv-overlay", viewBox: "0 0 1 1", "aria-hidden": "true" });
    layer.append(img, svg);

    const crosshair = el("div", "na-iv-crosshair");
    crosshair.hidden = true;
    viewport.append(layer, crosshair);
    figure.append(head, viewport);
    return { figure, head, badge, title, dims, viewport, layer, img, svg, crosshair };
  }

  const panes = { A: buildPane("A"), B: buildPane("B") };

  const sharedBadges = el("div", "na-iv-shared-badges");
  const badgeA = el("span", "na-iv-shared-badge", { text: "A" });
  const badgeB = el("span", "na-iv-shared-badge", { text: "B" });
  sharedBadges.append(badgeA, badgeB);

  const wipeHandle = el("div", "na-iv-wipe-handle", {
    role: "slider",
    tabindex: "0",
    "aria-label": text.wipeHandle,
    "aria-valuemin": "0",
    "aria-valuemax": "100",
    "aria-valuenow": String(Math.round(state.wipePercent)),
  });
  const wipeKnob = el("div", "na-iv-wipe-knob", { html: ICONS.wipeOrientV });
  wipeHandle.appendChild(wipeKnob);

  const emptyEl = el("div", "na-iv-empty", { text: text.empty });
  emptyEl.hidden = true;

  stage.append(panes.A.figure, panes.B.figure, sharedBadges, wipeHandle, emptyEl);
  body.append(stripPane, splitter, stage);
  root.append(toolbar, body);
  container.replaceChildren(root);

  // --- Helpers ---
  function emitChange(reason) {
    if (typeof options.onChange === "function") {
      options.onChange({
        reason,
        selectedAId: state.selectedAId,
        selectedBId: state.selectedBId,
        activePane: state.activePane,
        compareMode: state.compareMode,
        syncMode: state.camera.syncMode,
        activeGroupBy: state.activeGroupBy,
        wipePercent: state.wipePercent,
        wipeOrientation: state.wipeOrientation,
        overlayOpacity: state.overlayOpacity,
        trimA: { ...state.camera.trims.A },
        trimB: { ...state.camera.trims.B },
      });
    }
  }

  function rebuildFlatItems() {
    flatItems = [];
    for (const g of sourceGroups) {
      const items = Array.isArray(g.items) ? g.items : [];
      for (const item of items) {
        if (item && item.id != null) flatItems.push(item);
      }
    }
    if (!state.selectedAId && flatItems.length > 0) {
      state.selectedAId = flatItems[0].id;
    } else if (state.selectedAId && !flatItems.some((i) => i.id === state.selectedAId)) {
      state.selectedAId = flatItems[0]?.id ?? null;
    }
    if (state.compareMode !== "single") {
      ensureSlotB();
    }
  }

  function ensureSlotB() {
    if (state.selectedBId && flatItems.some((i) => i.id === state.selectedBId)) return;
    const alt = flatItems.find((i) => i.id !== state.selectedAId) ?? flatItems[0] ?? null;
    state.selectedBId = alt ? alt.id : null;
  }

  function findItem(id) {
    return flatItems.find((i) => i.id === id) ?? null;
  }

  function getActiveItem() {
    return findItem(state.activePane === "B" && state.compareMode !== "single" ? state.selectedBId : state.selectedAId);
  }

  function getViewportSize(paneId) {
    const target = state.compareMode === "side-by-side" ? panes[paneId].viewport : stage;
    return {
      width: Math.max(1, target.clientWidth || stage.clientWidth || 640),
      height: Math.max(1, target.clientHeight || stage.clientHeight || 400),
    };
  }

  function isTrimEvent(event) {
    if (state.camera.syncMode !== "coupled-trim") return false;
    return Boolean(event?.shiftKey || state.trimBActive);
  }

  function getTrimTarget(event, clickedPane) {
    if (state.compareMode !== "single" && state.trimBActive && !event?.shiftKey) return "B";
    if (state.compareMode === "split-wipe" || state.compareMode === "overlay" || state.compareMode === "diff") {
      return "B";
    }
    return clickedPane === "B" ? "B" : "A";
  }

  function applyLayout() {
    const hasItems = flatItems.length > 0;
    emptyEl.hidden = hasItems;

    root.classList.toggle("na-iv-pixelated", state.camera.base.pixelated);
    root.classList.toggle("na-iv-alpha", state.alphaPreview);
    root.style.setProperty("--na-iv-strip-w", `${state.stripWidth}px`);
    root.style.setProperty("--na-iv-thumb-h", `${state.thumbSize}px`);
    root.style.setProperty("--na-iv-wipe", `${state.wipePercent}%`);
    root.style.setProperty("--na-iv-opacity", String(state.overlayOpacity));

    body.dataset.strip = state.showStrip ? "visible" : "hidden";
    stripPane.hidden = !state.showStrip;
    splitter.hidden = !state.showStrip;
    splitter.setAttribute("aria-valuenow", String(Math.round(state.stripWidth)));
    stripScroll.dataset.view = state.viewMode;

    stage.dataset.compare = state.compareMode;
    stage.dataset.wipeOrient = state.wipeOrientation;
    if (state.blinkState) stage.dataset.blink = state.blinkState;
    else delete stage.dataset.blink;

    const isCompare = state.compareMode !== "single";
    const isShared = state.compareMode === "split-wipe" || state.compareMode === "overlay" || state.compareMode === "diff";

    sharedBadges.hidden = !isShared || !hasItems;
    wipeHandle.hidden = state.compareMode !== "split-wipe" || !hasItems;
    wipeHandle.setAttribute("aria-valuenow", String(Math.round(state.wipePercent)));
    wipeKnob.innerHTML = state.wipeOrientation === "horizontal" ? ICONS.wipeOrientH : ICONS.wipeOrientV;
    btnWipeOrient.innerHTML = state.wipeOrientation === "horizontal" ? ICONS.wipeOrientH : ICONS.wipeOrientV;

    grpSync.hidden = !isCompare;
    grpWipe.hidden = state.compareMode !== "split-wipe";
    grpOverlay.hidden = state.compareMode !== "overlay";

    btnStrip.setAttribute("aria-pressed", String(state.showStrip));
    btnPixel.setAttribute("aria-pressed", String(state.camera.base.pixelated));
    btnAlpha.setAttribute("aria-pressed", String(state.alphaPreview));
    btnTrimB.setAttribute("aria-pressed", String(state.trimBActive));
    btnTrimB.disabled = state.camera.syncMode !== "coupled-trim";
    btnResetTrim.disabled = state.camera.syncMode !== "coupled-trim";
    btnViewStrip.setAttribute("aria-pressed", String(state.viewMode === "strip"));
    btnViewGrid.setAttribute("aria-pressed", String(state.viewMode === "grid"));

    for (const b of modeButtons) {
      b.setAttribute("aria-pressed", String(b.dataset.mode === state.compareMode));
    }
    btnSyncExact.setAttribute("aria-pressed", String(state.camera.syncMode === "exact"));
    btnSyncTrim.setAttribute("aria-pressed", String(state.camera.syncMode === "coupled-trim"));

    outWipe.textContent = `${Math.round(state.wipePercent)}%`;
    rngWipe.value = String(Math.round(state.wipePercent));
    outOpacity.textContent = `${Math.round(state.overlayOpacity * 100)}%`;
    rngOpacity.value = String(Math.round(state.overlayOpacity * 100));
    rngThumb.value = String(Math.round(state.thumbSize));

    const activeItem = getActiveItem();
    const activeIdx = activeItem ? flatItems.findIndex((i) => i.id === activeItem.id) : -1;
    outIndex.textContent = hasItems ? `${activeIdx + 1} / ${flatItems.length}` : "0 / 0";
    btnPrev.disabled = !hasItems || activeIdx <= 0;
    btnNext.disabled = !hasItems || activeIdx < 0 || activeIdx >= flatItems.length - 1;

    // Update transforms for both panes
    for (const id of ["A", "B"]) {
      const p = panes[id];
      const meta = paneMeta[id];
      const isVisible = id === "A" || isCompare;
      p.figure.dataset.active = String(state.activePane === id && state.compareMode === "side-by-side");
      if (!isVisible || !meta.item) {
        p.title.textContent = "";
        p.dims.textContent = "";
        continue;
      }
      const vp = getViewportSize(id);
      const t = computePaneTransform(state.camera, id, meta.natural, vp);
      meta.transform = t;

      p.layer.style.width = `${meta.natural.width}px`;
      p.layer.style.height = `${meta.natural.height}px`;
      p.layer.style.transform = t.cssTransform;

      const label = meta.item.title || meta.item.id;
      const dimsText = meta.natural.width > 1 ? `${meta.natural.width}×${meta.natural.height}` : "";
      p.title.textContent = label;
      p.dims.textContent = dimsText;
      p.head.dataset.tooltip = [label, meta.item.subtitle, dimsText].filter(Boolean).join(" · ");

      if (id === "A") badgeA.textContent = `A · ${label}`;
      else badgeB.textContent = `B · ${label}`;
    }

    const activeTransform = paneMeta[state.activePane]?.transform ?? paneMeta.A.transform;
    outZoom.textContent = activeTransform
      ? `${(activeTransform.scale * 100).toFixed(activeTransform.scale < 0.1 ? 1 : 0)}%`
      : "—";

    const trimTarget = state.trimBActive || state.compareMode !== "side-by-side" ? "B" : state.activePane;
    outDelta.textContent = formatTrimDelta(
      state.camera.syncMode === "coupled-trim" ? state.camera.trims[trimTarget] : null,
    );
  }

  async function loadPaneImage(paneId, item) {
    const meta = paneMeta[paneId];
    meta.abort?.abort();
    meta.item = item;
    const p = panes[paneId];

    if (!item || !item.url) {
      if (meta.objectUrl) {
        URL.revokeObjectURL(meta.objectUrl);
        meta.objectUrl = null;
      }
      p.img.removeAttribute("src");
      p.svg.replaceChildren();
      meta.natural = { width: 1, height: 1 };
      applyLayout();
      return;
    }

    const controller = new AbortController();
    meta.abort = controller;

    // Seed natural size if metadata already specifies it to avoid first-frame jump
    if (item.width > 0 && item.height > 0) {
      meta.natural = { width: item.width, height: item.height };
    }

    try {
      const decoded = await cache.decodeToImage(item.url, controller.signal);
      if (controller.signal.aborted || !decoded) {
        if (decoded?.objectUrl) URL.revokeObjectURL(decoded.objectUrl);
        return;
      }
      const prevUrl = meta.objectUrl;
      meta.objectUrl = decoded.objectUrl;
      meta.natural = {
        width: item.width > 0 ? item.width : decoded.width,
        height: item.height > 0 ? item.height : decoded.height,
      };
      p.img.src = decoded.objectUrl ?? item.url;
      p.img.alt = item.title || item.id || "";
      renderSvgOverlays(p.svg, item, meta.natural.width, meta.natural.height);
      if (prevUrl && prevUrl !== meta.objectUrl) URL.revokeObjectURL(prevUrl);
      applyLayout();

      // Prefetch immediate neighbors
      const idx = flatItems.findIndex((i) => i.id === item.id);
      const neighbors = [];
      if (idx > 0) neighbors.push(flatItems[idx - 1].url);
      if (idx >= 0 && idx < flatItems.length - 1) neighbors.push(flatItems[idx + 1].url);
      cache.prefetch(neighbors, controller.signal);
    } catch (err) {
      if (err?.name !== "AbortError") {
        p.title.textContent = `${item.title || item.id} (load error)`;
      }
    }
  }

  function syncImages() {
    const itemA = findItem(state.selectedAId);
    const itemB = state.compareMode !== "single" ? findItem(state.selectedBId) : null;
    if (paneMeta.A.item?.id !== itemA?.id || paneMeta.A.item?.url !== itemA?.url) {
      void loadPaneImage("A", itemA);
    } else if (itemA && paneMeta.A.item?.overlays !== itemA.overlays) {
      paneMeta.A.item = itemA;
      renderSvgOverlays(panes.A.svg, itemA, paneMeta.A.natural.width, paneMeta.A.natural.height);
    }
    if (paneMeta.B.item?.id !== itemB?.id || paneMeta.B.item?.url !== itemB?.url) {
      void loadPaneImage("B", itemB);
    } else if (itemB && paneMeta.B.item?.overlays !== itemB.overlays) {
      paneMeta.B.item = itemB;
      renderSvgOverlays(panes.B.svg, itemB, paneMeta.B.natural.width, paneMeta.B.natural.height);
    }
  }

  function renderGroupByBar() {
    segGroupBy.replaceChildren();
    const show = !state.groupByLocked && groupDefinitions.length > 0;
    groupRow.hidden = !show;
    if (!show) return;

    for (const def of groupDefinitions) {
      const btn = el("button", "", {
        type: "button",
        "data-groupby": def.id,
        "aria-pressed": String(def.id === state.activeGroupBy),
        text: def.label,
      });
      btn.addEventListener("click", () => {
        state.activeGroupBy = def.id;
        renderGroupByBar();
        if (options.items) {
          sourceGroups = groupImages(options.items, def, text.allLabel ?? "All");
          rebuildFlatItems();
          renderGallery();
        }
        emitChange("groupBy");
      });
      segGroupBy.appendChild(btn);
    }
  }

  function renderGallery() {
    stripScroll.replaceChildren();
    const isCompare = state.compareMode !== "single";
    const activeId = state.activePane === "B" && isCompare ? state.selectedBId : state.selectedAId;

    for (const g of sourceGroups) {
      const items = Array.isArray(g.items) ? g.items : [];
      if (items.length === 0) continue;

      const section = el("section", "na-iv-group", { "data-key": g.key });
      const showHeader = g.showHeader !== false;
      if (showHeader && collapsedKeys.has(g.key)) {
        section.dataset.collapsed = "true";
      }

      if (showHeader) {
        const head = el("button", "na-iv-group-head", { type: "button", "aria-expanded": String(!collapsedKeys.has(g.key)) });
        const chev = el("i", "ti ti-chevron-down", { "aria-hidden": "true" });
        const lbl = el("span", "na-iv-group-label", { text: g.label });
        const cnt = el("span", "na-iv-group-count", { text: `· ${items.length}` });
        head.append(chev, lbl, cnt);
        head.addEventListener("click", () => {
          if (collapsedKeys.has(g.key)) collapsedKeys.delete(g.key);
          else collapsedKeys.add(g.key);
          const collapsed = collapsedKeys.has(g.key);
          section.dataset.collapsed = String(collapsed);
          head.setAttribute("aria-expanded", String(!collapsed));
        });
        section.appendChild(head);
      }

      const listEl = el("div", "na-iv-group-items");
      for (const item of items) {
        const isA = item.id === state.selectedAId;
        const isB = isCompare && item.id === state.selectedBId;
        const slot = isA && isB ? "AB" : isA ? "A" : isB ? "B" : "";

        const btn = el("button", "na-iv-thumb", {
          type: "button",
          role: "listitem",
          "data-id": item.id,
          "data-slot": slot || undefined,
          "data-active": String(item.id === activeId),
          "data-tooltip": [item.title || item.id, item.subtitle, text.slotTip].filter(Boolean).join("\n"),
        });

        if (slot) {
          btn.appendChild(el("span", "na-iv-slot-badge", { text: slot }));
        }

        const wrap = el("div", "na-iv-thumb-img-wrap");
        const img = el("img", "", { src: item.url, loading: "lazy", alt: item.title || item.id });
        wrap.appendChild(img);

        const meta = el("div", "na-iv-thumb-meta");
        meta.appendChild(el("span", "na-iv-thumb-title", { text: item.title || item.id }));

        btn.append(wrap, meta);
        btn.addEventListener("click", (event) => {
          if (event.altKey && isCompare) {
            state.selectedBId = item.id;
            state.activePane = "B";
          } else if (isCompare && state.activePane === "B") {
            state.selectedBId = item.id;
          } else {
            state.selectedAId = item.id;
          }
          syncImages();
          renderGallery();
          applyLayout();
          emitChange("select");
        });

        listEl.appendChild(btn);
      }

      section.appendChild(listEl);
      stripScroll.appendChild(section);
    }
  }

  function stepImage(delta) {
    if (flatItems.length === 0) return;
    const isB = state.compareMode !== "single" && state.activePane === "B";
    const curId = isB ? state.selectedBId : state.selectedAId;
    const idx = flatItems.findIndex((i) => i.id === curId);
    const nextIdx = clamp((idx < 0 ? 0 : idx) + delta, 0, flatItems.length - 1);
    if (nextIdx === idx) return;
    const nextItem = flatItems[nextIdx];
    if (isB) state.selectedBId = nextItem.id;
    else state.selectedAId = nextItem.id;
    syncImages();
    renderGallery();
    applyLayout();
    stripScroll.querySelector(`[data-id="${CSS.escape(nextItem.id)}"]`)?.scrollIntoView({ block: "nearest" });
    emitChange("step");
  }

  function setCompareMode(mode) {
    state.compareMode = normalizeCompareMode(mode);
    state.blinkState = null;
    if (state.compareMode !== "single") ensureSlotB();
    else state.activePane = "A";
    syncImages();
    renderGallery();
    applyLayout();
    emitChange("compareMode");
  }

  function setSyncMode(mode) {
    state.camera = createCameraState({ ...state.camera, syncMode: normalizeSyncMode(mode) });
    if (state.camera.syncMode === "exact") state.trimBActive = false;
    applyLayout();
    emitChange("syncMode");
  }

  // --- Event wiring ---
  btnStrip.addEventListener("click", () => {
    state.showStrip = !state.showStrip;
    applyLayout();
  });
  btnPrev.addEventListener("click", () => stepImage(-1));
  btnNext.addEventListener("click", () => stepImage(1));

  btnZoomOut.addEventListener("click", (e) => {
    const target = getTrimTarget(e, state.activePane);
    state.camera = applyZoomAt(state.camera, 1 / 1.25, { x: 0, y: 0 }, target, isTrimEvent(e), paneMeta[target].natural, getViewportSize(target));
    applyLayout();
    emitChange("zoom");
  });
  btnZoomIn.addEventListener("click", (e) => {
    const target = getTrimTarget(e, state.activePane);
    state.camera = applyZoomAt(state.camera, 1.25, { x: 0, y: 0 }, target, isTrimEvent(e), paneMeta[target].natural, getViewportSize(target));
    applyLayout();
    emitChange("zoom");
  });
  btnFit.addEventListener("click", () => {
    state.camera = resetCamera(state.camera, false);
    applyLayout();
    emitChange("fit");
  });
  btnNative.addEventListener("click", () => {
    const next = createCameraState(state.camera);
    next.base.fit = false;
    next.base.scale = 1;
    next.base.panX = 0;
    next.base.panY = 0;
    state.camera = next;
    applyLayout();
    emitChange("native");
  });
  btnRotate.addEventListener("click", () => {
    const next = createCameraState(state.camera);
    next.base.rotation = (next.base.rotation + 90) % 360;
    state.camera = next;
    applyLayout();
    emitChange("rotate");
  });
  btnPixel.addEventListener("click", () => {
    const next = createCameraState(state.camera);
    next.base.pixelated = !next.base.pixelated;
    state.camera = next;
    applyLayout();
    emitChange("pixelated");
  });
  btnAlpha.addEventListener("click", () => {
    state.alphaPreview = !state.alphaPreview;
    applyLayout();
    emitChange("alpha");
  });

  for (const b of modeButtons) {
    b.addEventListener("click", () => setCompareMode(b.dataset.mode));
  }
  btnSyncExact.addEventListener("click", () => setSyncMode("exact"));
  btnSyncTrim.addEventListener("click", () => setSyncMode("coupled-trim"));
  btnTrimB.addEventListener("click", () => {
    if (state.camera.syncMode !== "coupled-trim") return;
    state.trimBActive = !state.trimBActive;
    applyLayout();
    emitChange("trimB");
  });
  btnResetTrim.addEventListener("click", () => {
    state.camera = resetTrim(state.camera);
    applyLayout();
    emitChange("resetTrim");
  });

  btnWipeOrient.addEventListener("click", () => {
    state.wipeOrientation = state.wipeOrientation === "horizontal" ? "vertical" : "horizontal";
    applyLayout();
    emitChange("wipeOrientation");
  });
  rngWipe.addEventListener("input", () => {
    state.wipePercent = clamp(Number(rngWipe.value), 0, 100);
    applyLayout();
  });
  rngOpacity.addEventListener("input", () => {
    state.overlayOpacity = clamp(Number(rngOpacity.value) / 100, 0, 1);
    applyLayout();
  });

  const startBlink = () => {
    if (state.compareMode !== "overlay") return;
    state.blinkState = state.blinkState === "A" ? "B" : "A";
    applyLayout();
  };
  const endBlink = () => {
    if (!state.blinkState) return;
    state.blinkState = null;
    applyLayout();
  };
  btnBlink.addEventListener("pointerdown", startBlink);
  btnBlink.addEventListener("pointerup", endBlink);
  btnBlink.addEventListener("pointerleave", endBlink);
  btnBlink.addEventListener("pointercancel", endBlink);

  btnViewStrip.addEventListener("click", () => {
    state.viewMode = "strip";
    applyLayout();
  });
  btnViewGrid.addEventListener("click", () => {
    state.viewMode = "grid";
    applyLayout();
  });
  rngThumb.addEventListener("input", () => {
    state.thumbSize = clamp(Number(rngThumb.value), MIN_THUMB_H, MAX_THUMB_H);
    root.style.setProperty("--na-iv-thumb-h", `${state.thumbSize}px`);
  });

  // Ctrl+wheel thumbnail zoom with scroll compensation
  const onStripWheel = (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const oldH = state.thumbSize;
    const oldTop = stripScroll.scrollTop;
    const ratio = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    const newH = clamp(Math.round(oldH * ratio), MIN_THUMB_H, MAX_THUMB_H);
    if (newH === oldH) return;
    state.thumbSize = newH;
    root.style.setProperty("--na-iv-thumb-h", `${newH}px`);
    rngThumb.value = String(newH);
    stripScroll.scrollTop = oldTop * (newH / oldH);
  };
  stripScroll.addEventListener("wheel", onStripWheel, { passive: false });
  disposers.push(() => stripScroll.removeEventListener("wheel", onStripWheel));

  btnClose.addEventListener("click", () => {
    if (typeof options.onClose === "function") options.onClose();
  });

  // Resizable splitter via core attachPointerDrag
  disposers.push(
    attachPointerDrag(splitter, {
      onMove: ({ x }) => {
        const rect = body.getBoundingClientRect();
        state.stripWidth = clamp(Math.round(x - rect.left), MIN_STRIP_WIDTH, MAX_STRIP_WIDTH);
        applyLayout();
      },
      onKeyStep: ({ key, event }) => {
        if (key !== "ArrowLeft" && key !== "ArrowRight") return;
        event.preventDefault();
        event.stopPropagation();
        state.stripWidth = clamp(state.stripWidth + (key === "ArrowLeft" ? -12 : 12), MIN_STRIP_WIDTH, MAX_STRIP_WIDTH);
        applyLayout();
      },
    }),
  );

  // Split-wipe curtain handle drag
  disposers.push(
    attachPointerDrag(wipeHandle, {
      onMove: ({ x, y }) => {
        const rect = stage.getBoundingClientRect();
        if (state.wipeOrientation === "horizontal") {
          state.wipePercent = clamp(((y - rect.top) / Math.max(1, rect.height)) * 100, 0, 100);
        } else {
          state.wipePercent = clamp(((x - rect.left) / Math.max(1, rect.width)) * 100, 0, 100);
        }
        applyLayout();
      },
      onKeyStep: ({ key, shiftKey, event }) => {
        const step = shiftKey ? 5 : 1;
        if (key === "ArrowLeft" || key === "ArrowUp") {
          event.preventDefault();
          event.stopPropagation();
          state.wipePercent = clamp(state.wipePercent - step, 0, 100);
          applyLayout();
        } else if (key === "ArrowRight" || key === "ArrowDown") {
          event.preventDefault();
          event.stopPropagation();
          state.wipePercent = clamp(state.wipePercent + step, 0, 100);
          applyLayout();
        }
      },
    }),
  );

  // Pan, wheel zoom, crosshair sync & pane activation
  for (const id of ["A", "B"]) {
    const p = panes[id];
    const activate = () => {
      if (state.compareMode === "side-by-side" && state.activePane !== id) {
        state.activePane = id;
        renderGallery();
        applyLayout();
      }
    };
    p.head.addEventListener("click", activate);
    p.head.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activate();
      }
    });

    disposers.push(
      attachPointerDrag(p.viewport, {
        onStart: () => {
          activate();
          root.focus({ preventScroll: true });
        },
        onMove: ({ dx, dy, shiftKey }) => {
          const isTrim = state.camera.syncMode === "coupled-trim" && (shiftKey || state.trimBActive);
          const target = getTrimTarget({ shiftKey }, id);
          const baseScale = computeBaseScale(state.camera, paneMeta[target].natural, getViewportSize(target)).baseScale;
          state.camera = applyPan(state.camera, dx, dy, target, isTrim, baseScale);
          applyLayout();
        },
        onEnd: () => emitChange("pan"),
      }),
    );

    const onWheel = (event) => {
      event.preventDefault();
      activate();
      const delta = event.deltaY || (event.shiftKey ? event.deltaX : 0);
      if (!delta) return;
      const factor = delta < 0 ? 1.18 : 1 / 1.18;
      const rect = p.viewport.getBoundingClientRect();
      const pointer = {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
      };
      const isTrim = isTrimEvent(event);
      const target = getTrimTarget(event, id);
      state.camera = applyZoomAt(state.camera, factor, pointer, target, isTrim, paneMeta[target].natural, getViewportSize(target));
      applyLayout();
      emitChange("zoom");
    };
    p.viewport.addEventListener("wheel", onWheel, { passive: false });
    disposers.push(() => p.viewport.removeEventListener("wheel", onWheel));

    const onDblClick = (event) => {
      activate();
      if (!state.camera.base.fit) {
        state.camera = resetCamera(state.camera, false);
      } else {
        const rect = p.viewport.getBoundingClientRect();
        const pointer = {
          x: event.clientX - rect.left - rect.width / 2,
          y: event.clientY - rect.top - rect.height / 2,
        };
        const target = getTrimTarget(event, id);
        const curBase = computeBaseScale(state.camera, paneMeta[target].natural, getViewportSize(target)).baseScale;
        state.camera = applyZoomAt(state.camera, Math.max(2, 1 / curBase), pointer, target, false, paneMeta[target].natural, getViewportSize(target));
      }
      applyLayout();
      emitChange("zoom");
    };
    p.viewport.addEventListener("dblclick", onDblClick);
    disposers.push(() => p.viewport.removeEventListener("dblclick", onDblClick));

    const onPointerMove = (event) => {
      if (state.compareMode !== "side-by-side") return;
      const otherId = id === "A" ? "B" : "A";
      const srcT = paneMeta[id].transform;
      const dstT = paneMeta[otherId].transform;
      if (!srcT || !dstT) return;
      const rect = p.viewport.getBoundingClientRect();
      const pt = {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
      };
      const model = clientToModel(pt, srcT, paneMeta[id].natural);
      const otherPt = modelToClient(model, dstT, paneMeta[otherId].natural);
      const otherRect = panes[otherId].viewport.getBoundingClientRect();
      const cx = otherPt.x + otherRect.width / 2;
      const cy = otherPt.y + otherRect.height / 2;
      panes[otherId].crosshair.hidden = false;
      panes[otherId].crosshair.style.transform = `translate(${cx}px, ${cy}px)`;
    };
    const onPointerLeave = () => {
      const otherId = id === "A" ? "B" : "A";
      panes[otherId].crosshair.hidden = true;
    };
    p.viewport.addEventListener("pointermove", onPointerMove);
    p.viewport.addEventListener("pointerleave", onPointerLeave);
    disposers.push(() => {
      p.viewport.removeEventListener("pointermove", onPointerMove);
      p.viewport.removeEventListener("pointerleave", onPointerLeave);
    });
  }

  // Keyboard shortcuts
  const onKeyDown = (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;

    if (event.key === " " && state.compareMode === "overlay") {
      event.preventDefault();
      if (!event.repeat) {
        state.blinkState = "A";
        applyLayout();
      }
      return;
    }

    if (event.shiftKey && state.camera.syncMode === "coupled-trim") {
      const step = 1;
      const target = getTrimTarget(event, state.activePane);
      if (event.key === "ArrowLeft") { event.preventDefault(); state.camera = nudgeTrim(state.camera, -step, 0, target); applyLayout(); emitChange("trim"); return; }
      if (event.key === "ArrowRight") { event.preventDefault(); state.camera = nudgeTrim(state.camera, step, 0, target); applyLayout(); emitChange("trim"); return; }
      if (event.key === "ArrowUp") { event.preventDefault(); state.camera = nudgeTrim(state.camera, 0, -step, target); applyLayout(); emitChange("trim"); return; }
      if (event.key === "ArrowDown") { event.preventDefault(); state.camera = nudgeTrim(state.camera, 0, step, target); applyLayout(); emitChange("trim"); return; }
    }

    if (event.key === "ArrowLeft") { event.preventDefault(); stepImage(-1); return; }
    if (event.key === "ArrowRight") { event.preventDefault(); stepImage(1); return; }
    if (event.key === "+" || event.key === "=") { event.preventDefault(); btnZoomIn.click(); return; }
    if (event.key === "-") { event.preventDefault(); btnZoomOut.click(); return; }
    if (event.key === "0") { event.preventDefault(); btnFit.click(); return; }
    if (event.key === "1") { event.preventDefault(); btnNative.click(); return; }
  };
  const onKeyUp = (event) => {
    if (event.key === " " && state.blinkState) {
      state.blinkState = null;
      applyLayout();
    }
  };
  root.addEventListener("keydown", onKeyDown);
  root.addEventListener("keyup", onKeyUp);
  disposers.push(() => {
    root.removeEventListener("keydown", onKeyDown);
    root.removeEventListener("keyup", onKeyUp);
  });

  if (options.enableEscapeDismiss && typeof options.onClose === "function") {
    disposers.push(pushDismissLayer(() => {
      options.onClose();
      return true;
    }));
  }

  disposers.push(observeResize(stage, () => applyLayout()));

  // Initial render
  rebuildFlatItems();
  renderGroupByBar();
  renderGallery();
  syncImages();
  applyLayout();

  return {
    update(patch = {}) {
      if (patch.language || patch.texts) {
        text = {
          ...(patch.language === "en" ? DEFAULT_TEXT_EN : DEFAULT_TEXT_RU),
          ...(patch.texts ?? {}),
        };
      }
      if (Array.isArray(patch.groupDefinitions)) groupDefinitions = patch.groupDefinitions;
      if (patch.activeGroupBy !== undefined) state.activeGroupBy = patch.activeGroupBy;
      if (patch.groupByLocked !== undefined) state.groupByLocked = Boolean(patch.groupByLocked);
      if (patch.showCloseButton !== undefined) {
        state.showCloseButton = Boolean(patch.showCloseButton);
        grpEnd.hidden = !state.showCloseButton;
      }
      if (patch.showStrip !== undefined) state.showStrip = Boolean(patch.showStrip);
      if (patch.viewMode !== undefined) state.viewMode = patch.viewMode === "grid" ? "grid" : "strip";
      if (patch.alphaPreview !== undefined) state.alphaPreview = Boolean(patch.alphaPreview);
      if (patch.pixelated !== undefined) {
        const next = createCameraState(state.camera);
        next.base.pixelated = Boolean(patch.pixelated);
        state.camera = next;
      }
      if (patch.wipePercent !== undefined) state.wipePercent = clamp(Number(patch.wipePercent), 0, 100);
      if (patch.wipeOrientation !== undefined) state.wipeOrientation = patch.wipeOrientation === "horizontal" ? "horizontal" : "vertical";
      if (patch.overlayOpacity !== undefined) state.overlayOpacity = clamp(Number(patch.overlayOpacity), 0, 1);
      if (patch.compareMode !== undefined) state.compareMode = normalizeCompareMode(patch.compareMode);
      if (patch.syncMode !== undefined) state.camera = createCameraState({ ...state.camera, syncMode: normalizeSyncMode(patch.syncMode) });
      if (patch.selectedAId !== undefined) state.selectedAId = patch.selectedAId;
      if (patch.selectedBId !== undefined) state.selectedBId = patch.selectedBId;
      if (Array.isArray(patch.groups)) {
        sourceGroups = patch.groups;
        rebuildFlatItems();
      } else if (Array.isArray(patch.items)) {
        options.items = patch.items;
        const def = groupDefinitions.find((d) => d.id === state.activeGroupBy) ?? null;
        sourceGroups = groupImages(patch.items, def, text.allLabel ?? "All");
        rebuildFlatItems();
      }
      renderGroupByBar();
      renderGallery();
      syncImages();
      applyLayout();
    },
    setGroups(groups) {
      sourceGroups = Array.isArray(groups) ? groups : [];
      rebuildFlatItems();
      renderGallery();
      syncImages();
      applyLayout();
    },
    setItems(items) {
      this.update({ items });
    },
    setCompareMode,
    setSyncMode,
    setSelection(aId, bId) {
      if (aId !== undefined) state.selectedAId = aId;
      if (bId !== undefined) state.selectedBId = bId;
      syncImages();
      renderGallery();
      applyLayout();
    },
    setTrim(pane, trim) {
      const next = createCameraState(state.camera);
      const safePane = pane === "B" ? "B" : "A";
      next.trims[safePane] = {
        dScale: Number.isFinite(trim?.dScale) ? trim.dScale : 1,
        dx: Number.isFinite(trim?.dx) ? trim.dx : 0,
        dy: Number.isFinite(trim?.dy) ? trim.dy : 0,
      };
      state.camera = next;
      applyLayout();
    },
    resetTrim(pane) {
      state.camera = resetTrim(state.camera, pane);
      applyLayout();
    },
    resetCamera(clearTrims = false) {
      state.camera = resetCamera(state.camera, clearTrims);
      applyLayout();
    },
    getState() {
      return {
        ...state,
        camera: cloneCameraState(state.camera),
      };
    },
    dispose() {
      for (const id of ["A", "B"]) {
        paneMeta[id].abort?.abort();
        if (paneMeta[id].objectUrl) {
          URL.revokeObjectURL(paneMeta[id].objectUrl);
          paneMeta[id].objectUrl = null;
        }
      }
      cache.clear();
      for (const dispose of disposers) dispose();
      disposers.length = 0;
      root.remove();
    },
  };
}

/**
 * Blazor RCL interop adapter wrapping `mountImageViewer`.
 */
export function attachBlazorImageViewer(container, dotNetRef, options = {}) {
  const send = (method, payload) => {
    if (!dotNetRef) return;
    void dotNetRef.invokeMethodAsync(method, payload).catch(() => {
      // Circuit disconnected or disposed during callback.
    });
  };
  return mountImageViewer(container, {
    ...options,
    onChange: (evt) => send("HandleViewerEvent", evt),
    onClose: () => send("HandleCloseRequested", null),
  });
}

/**
 * Shows a modal `<dialog>` cleanly (with graceful non-modal fallback if showModal unavailable).
 */
export function showViewerDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.showModal === "function") {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
}

/**
 * Closes a modal `<dialog>`.
 */
export function closeViewerDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === "function" && dialog.open) dialog.close();
  else dialog.removeAttribute("open");
}
