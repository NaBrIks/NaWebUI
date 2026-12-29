// NaWebUI.Table: Zero-dependency table controller (managed Blazor RCL + standalone HTML+JS modes)
// Compatible with plain HTTP origins and headless node:test environments.

import { attachPointerDrag, computeFloatingPosition, observeResize, t } from "../../NaWebUI.Core/js/na-core.mjs";
import { openContextMenu } from "../../NaWebUI.Core/js/na-context-menu.mjs";

const STORAGE_PREFIX = "na.dt.";
const DEFAULT_MIN_WIDTH = 44;
const DEFAULT_MAX_WIDTH = 1600;
const DEFAULT_MAX_AUTOFIT_WIDTH = 900;
const DEFAULT_MAX_MEASURE_ROWS = 200;

const tableStates = new WeakMap();

/**
 * Loads saved column layout JSON from localStorage under `na.dt.<storageKey>`.
 */
export function loadLayout(storageKey) {
  if (!storageKey) return null;
  try {
    return globalThis.localStorage?.getItem(STORAGE_PREFIX + storageKey) ?? null;
  } catch {
    return null;
  }
}

/**
 * Saves column layout JSON to localStorage under `na.dt.<storageKey>`.
 */
export function saveLayout(storageKey, json) {
  if (!storageKey) return;
  try {
    globalThis.localStorage?.setItem(STORAGE_PREFIX + storageKey, String(json ?? ""));
  } catch {
    // Ignore storage quota or restricted-context errors.
  }
}

/**
 * Removes saved column layout from localStorage under `na.dt.<storageKey>`.
 */
export function clearLayout(storageKey) {
  if (!storageKey) return;
  try {
    globalThis.localStorage?.removeItem(STORAGE_PREFIX + storageKey);
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Pure dual-mode column resize calculation (unit-testable under node:test).
 * - Without Shift (and when a right neighbor exists): resizes adjacent pair (col[i], col[i+1])
 *   preserving their combined width w[i] + w[i+1].
 * - With Shift (or on the last column): resizes only col[i] and updates total table width.
 */
export function calculateColumnResize(startWidths, colIndex, dx, options = {}) {
  const minWidth = Math.max(20, options.minWidth ?? DEFAULT_MIN_WIDTH);
  const maxWidth = Math.max(minWidth, options.maxWidth ?? DEFAULT_MAX_WIDTH);
  const widths = Array.isArray(startWidths) ? startWidths.map((w) => Math.max(minWidth, Math.round(Number(w) || 0))) : [];

  if (colIndex < 0 || colIndex >= widths.length) {
    const total = widths.reduce((sum, w) => sum + w, 0);
    return { mode: "single", widths, tableWidth: total, delta: 0 };
  }

  const hasNeighbor = colIndex + 1 < widths.length;
  const useSingle = Boolean(options.shiftKey) || !hasNeighbor;

  if (useSingle) {
    const before = widths[colIndex];
    const next = Math.max(minWidth, Math.min(maxWidth, Math.round(before + dx)));
    widths[colIndex] = next;
    const total = widths.reduce((sum, w) => sum + w, 0);
    return { mode: "single", widths, tableWidth: total, delta: next - before };
  }

  const leftStart = widths[colIndex];
  const rightStart = widths[colIndex + 1];
  const pairTotal = leftStart + rightStart;
  const effectiveMin = Math.min(minWidth, Math.floor(pairTotal / 2));
  const leftWidth = Math.max(effectiveMin, Math.min(pairTotal - effectiveMin, Math.round(leftStart + dx)));
  const rightWidth = pairTotal - leftWidth;

  widths[colIndex] = leftWidth;
  widths[colIndex + 1] = rightWidth;
  const total = widths.reduce((sum, w) => sum + w, 0);
  return { mode: "pair", widths, tableWidth: total, delta: 0 };
}

/**
 * Parses a cell's text into a comparable value for standalone sorting.
 */
export function parseSortValue(rawText, sortKind = "text") {
  const text = String(rawText ?? "").trim();
  if (!text || text === "-" || text === "—") return null;

  switch (sortKind) {
    case "number": {
      const normalized = text.replace(/\s+/g, "").replace(",", ".");
      const num = Number(normalized);
      return Number.isFinite(num) ? num : text;
    }
    case "date": {
      const m = /^(\d{4})[./-](\d{2})[./-](\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
      if (m) {
        return Date.UTC(
          Number(m[1]),
          Number(m[2]) - 1,
          Number(m[3]),
          Number(m[4] || 0),
          Number(m[5] || 0),
          Number(m[6] || 0)
        );
      }
      const ts = Date.parse(text);
      return Number.isFinite(ts) ? ts : text;
    }
    case "duration": {
      const secs = parseDurationSeconds(text);
      return secs !== null ? secs : text;
    }
    case "resolution": {
      const rm = /(\d+)\s*[×xX]\s*(\d+)/.exec(text);
      if (rm) {
        return Number(rm[1]) * Number(rm[2]);
      }
      return text;
    }
    default:
      return text.toLowerCase();
  }
}

function parseDurationSeconds(text) {
  const trimmed = String(text ?? "").trim();
  const match = /^(?:(\d+)\.)?(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  const days = Number(match[1] || 0);
  if (match[4] !== undefined) {
    return days * 86400 + Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4]);
  }
  return days * 86400 + Number(match[2]) * 60 + Number(match[3]);
}

function evaluateStandaloneNumberFilter(rawFilter) {
  const text = String(rawFilter ?? "").trim();
  if (!text) return { isValid: true, predicate: null };

  const parseNum = (s) => {
    const num = Number(s.replace(",", "."));
    return Number.isFinite(num) ? num : null;
  };

  const rangeIdx = text.indexOf("..");
  if (rangeIdx >= 0) {
    const left = text.slice(0, rangeIdx).trim();
    const right = text.slice(rangeIdx + 2).trim();
    if (!left && !right) return { isValid: true, predicate: null };
    const min = left ? parseNum(left) : null;
    const max = right ? parseNum(right) : null;
    if ((left && min === null) || (right && max === null)) return { isValid: false, predicate: null };
    return {
      isValid: true,
      predicate: (v) => (min === null || v >= min) && (max === null || v <= max),
    };
  }

  let op = null;
  if (text.startsWith(">=")) op = ">=";
  else if (text.startsWith("<=")) op = "<=";
  else if (text.startsWith(">")) op = ">";
  else if (text.startsWith("<")) op = "<";
  else if (text.startsWith("=")) op = "=";

  if (op) {
    const rest = text.slice(op.length).trim();
    if (!rest || rest === "-" || rest === "+") return { isValid: true, predicate: null };
    const target = parseNum(rest);
    if (target === null) return { isValid: false, predicate: null };
    const ops = {
      ">=": (v) => v >= target,
      "<=": (v) => v <= target,
      ">": (v) => v > target,
      "<": (v) => v < target,
      "=": (v) => v === target,
    };
    return { isValid: true, predicate: ops[op] };
  }

  if (text === "-" || text === "+") return { isValid: true, predicate: null };
  const exact = parseNum(text);
  if (exact === null) return { isValid: false, predicate: null };
  return { isValid: true, predicate: (v) => v === exact };
}

function escapeCssSelector(value) {
  if (globalThis.CSS && typeof globalThis.CSS.escape === "function") {
    return globalThis.CSS.escape(String(value));
  }
  return String(value).replace(/["\\]/g, "\\$&");
}

function rangeWidth(el) {
  const doc = el?.ownerDocument ?? globalThis.document;
  if (!doc || typeof doc.createRange !== "function" || !el) return 0;
  try {
    const range = doc.createRange();
    range.selectNodeContents(el);
    return range.getBoundingClientRect().width || 0;
  } catch {
    return 0;
  }
}

function horizontalPadding(el) {
  const win = el?.ownerDocument?.defaultView ?? globalThis.window;
  if (!win || typeof win.getComputedStyle !== "function" || !el) return 14;
  const cs = win.getComputedStyle(el);
  return (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
}

/**
 * Measures real rendered content width for one or all columns across header, filter row,
 * and up to `maxRows` (default 200) body rows using Range + scrollWidth.
 */
export function measureColumnWidths(table, options = {}) {
  const minWidth = Math.max(20, options.minWidth ?? DEFAULT_MIN_WIDTH);
  const maxWidth = Math.max(minWidth, options.maxWidth ?? DEFAULT_MAX_AUTOFIT_WIDTH);
  const maxRows = Math.max(1, options.maxRows ?? DEFAULT_MAX_MEASURE_ROWS);
  const head = table?.tHead;
  const headRow = head?.rows?.[0];
  if (!headRow) return [];

  const targetIndices =
    typeof options.colIndex === "number"
      ? [options.colIndex]
      : Array.from({ length: headRow.cells.length }, (_, i) => i);

  const filterRow = head.querySelector?.("tr.na-dt-filter-row") ?? (head.rows.length > 1 ? head.rows[1] : null);
  const results = [];

  for (const colIndex of targetIndices) {
    let best = 0;
    const th = headRow.cells[colIndex];
    if (th) {
      const label = th.querySelector?.(".na-dt-head-label");
      const labelW = label ? Math.max(label.scrollWidth || 0, rangeWidth(label)) : rangeWidth(th);
      const sortIcon = th.querySelector?.(".na-dt-sort-icon");
      const sortW = sortIcon ? (sortIcon.getBoundingClientRect?.().width || 14) + 6 : 0;
      const createBtn = th.querySelector?.(".na-dt-create");
      const createW = createBtn ? (createBtn.getBoundingClientRect?.().width || 24) + 4 : 0;
      const headerW = labelW + sortW + createW + horizontalPadding(th) + 12;
      if (headerW > best) best = headerW;
    }

    const filterTh = filterRow?.cells?.[colIndex];
    if (filterTh) {
      const hasControl = Boolean(filterTh.querySelector?.(".na-dt-filter-input, .na-dt-filter-select, [data-na-filter-col]"));
      best = Math.max(best, hasControl ? 54 : minWidth);
    }

    let measured = 0;
    const bodies = table.tBodies ?? [];
    for (const tbody of bodies) {
      for (const row of tbody.rows ?? []) {
        if (row.classList?.contains("na-dt-state-row")) continue;
        if (measured >= maxRows) break;
        measured += 1;
        const td = row.cells?.[colIndex];
        if (!td) continue;
        const padX = horizontalPadding(td);
        let cellW = Math.max(td.scrollWidth || 0, rangeWidth(td) + padX);
        const children = td.querySelectorAll?.(":scope > span, :scope > a, :scope > div") ?? [];
        for (const child of children) {
          cellW = Math.max(cellW, (child.scrollWidth || 0) + padX);
        }
        if (cellW > best) best = cellW;
      }
      if (measured >= maxRows) break;
    }

    results.push(Math.max(minWidth, Math.min(maxWidth, Math.ceil(best + 6))));
  }

  return results;
}

function getColumnElements(table) {
  const cols = Array.from(table.querySelectorAll(":scope > colgroup > col"));
  const headRow = table.tHead?.rows?.[0] ?? null;
  const ths = headRow ? Array.from(headRow.cells) : [];
  return { cols, ths };
}

function getColumnKey(col, th, index) {
  return (
    col?.getAttribute("data-na-col") ||
    th?.getAttribute("data-na-col") ||
    col?.dataset?.naCol ||
    th?.dataset?.naCol ||
    `col-${index}`
  );
}

function snapshotWidths(cols, ths, minWidth) {
  return cols.map((col, i) => {
    const th = ths[i];
    const measured = th?.getBoundingClientRect?.().width || col.getBoundingClientRect?.().width || 0;
    const styleW = parseFloat(col.style?.width) || 0;
    return Math.max(minWidth, Math.round(measured || styleW || minWidth));
  });
}

function buildWidthsMap(cols, ths, widths) {
  const map = {};
  for (let i = 0; i < cols.length; i += 1) {
    const key = getColumnKey(cols[i], ths[i], i);
    map[key] = widths[i];
  }
  return map;
}

function parseLayoutJson(json) {
  if (!json) return { order: null, widths: {}, hidden: [] };
  try {
    const parsed = JSON.parse(json);
    const order = Array.isArray(parsed?.order) ? parsed.order.filter((k) => typeof k === "string" && k) : null;
    const widths = {};
    if (parsed?.widths && typeof parsed.widths === "object") {
      for (const [k, v] of Object.entries(parsed.widths)) {
        const n = Math.round(Number(v));
        if (k && Number.isFinite(n) && n >= 20) {
          widths[k] = n;
        }
      }
    }
    const hidden = Array.isArray(parsed?.hidden) ? parsed.hidden.filter((k) => typeof k === "string" && k) : [];
    return { order, widths, hidden };
  } catch {
    return { order: null, widths: {}, hidden: [] };
  }
}

/**
 * Attaches NaWebUI table behaviors (dual-mode Shift resize, dblclick auto-fit,
 * one-frame fitColumns, popover column menu, and standalone sorting/filtering/DnD).
 */
export function attachTable(table, options = {}) {
  if (!table) {
    return {
      refresh() {},
      fitColumns() {},
      resetLayout() {},
      getLayout() { return { order: [], widths: {}, hidden: [] }; },
      dispose() {},
    };
  }

  const existing = tableStates.get(table);
  if (existing) return existing.api;

  const doc = table.ownerDocument ?? globalThis.document;
  const win = doc?.defaultView ?? globalThis.window;
  const mode = options.mode === "standalone" ? "standalone" : "managed";
  const storageKey = options.storageKey || table.getAttribute("data-na-storage-key") || null;
  const dotNetRef = options.dotNetRef ?? null;
  const minWidth = Math.max(20, options.minWidth ?? DEFAULT_MIN_WIDTH);
  const maxWidth = Math.max(minWidth, options.maxWidth ?? DEFAULT_MAX_WIDTH);
  const maxAutoFitWidth = Math.max(minWidth, options.maxAutoFitWidth ?? DEFAULT_MAX_AUTOFIT_WIDTH);
  const onLayoutChange = typeof options.onLayoutChange === "function" ? options.onLayoutChange : null;

  const state = {
    activeDrag: null,
    suppressClick: false,
    frame: 0,
    dragCleanups: new Map(),
    standaloneOrder: [],
    standaloneHidden: new Set(),
    standaloneWidths: {},
    standaloneSortKey: null,
    standaloneSortDir: "none",
    standaloneFilters: new Map(),
    dragSourceKey: null,
    originalRowOrder: [],
    menuEl: options.columnMenu ?? null,
    ownsMenu: false,
    fallbackDismissCleanup: null,
  };

  function getScrollContainer() {
    return table.closest?.(".na-dt-scroll") ?? table.parentElement;
  }

  function invokeDotNet(method, ...args) {
    if (!dotNetRef || typeof dotNetRef.invokeMethodAsync !== "function") return;
    dotNetRef.invokeMethodAsync(method, ...args).catch(() => {
      // Expected during circuit teardown.
    });
  }

  function getCurrentLayout() {
    if (mode === "standalone") {
      const { cols, ths } = getColumnElements(table);
      const order = state.standaloneOrder.length > 0
        ? [...state.standaloneOrder]
        : cols.map((col, i) => getColumnKey(col, ths[i], i));
      return {
        order,
        widths: { ...state.standaloneWidths },
        hidden: [...state.standaloneHidden],
      };
    }

    const { cols, ths } = getColumnElements(table);
    const widths = {};
    const order = [];
    cols.forEach((col, i) => {
      const key = getColumnKey(col, ths[i], i);
      order.push(key);
      const manual = Number(col.dataset?.manual);
      if (manual > 0) widths[key] = manual;
    });
    return { order, widths, hidden: [] };
  }

  function persistStandaloneLayout() {
    if (mode !== "standalone") return;
    const layout = getCurrentLayout();
    if (storageKey) {
      saveLayout(storageKey, JSON.stringify(layout));
    }
    if (onLayoutChange) onLayoutChange(layout);
  }

  function scheduleFit() {
    if (!win || typeof win.requestAnimationFrame !== "function") {
      fitColumns();
      return;
    }
    if (state.frame) return;
    state.frame = win.requestAnimationFrame(() => {
      state.frame = 0;
      if (table.isConnected !== false) {
        fitColumns();
      }
    });
  }

  /**
   * One-frame measurement pass using `.na-dt-measuring` class without touching scroll offsets.
   */
  function fitColumns() {
    const container = getScrollContainer();
    const available = Math.max(0, (container?.clientWidth ?? 0) - 1);
    const head = table.tHead;
    if (!available || state.activeDrag || !head?.rows?.length) return;

    const { cols, ths } = getColumnElements(table);
    if (!cols.length || ths.length !== cols.length) return;

    const visibleIndices = [];
    for (let i = 0; i < cols.length; i += 1) {
      if (!cols[i].classList?.contains("na-dt-col-hidden")) {
        visibleIndices.push(i);
      }
    }
    if (!visibleIndices.length) return;

    table.classList.add("na-dt-measuring");
    for (const i of visibleIndices) cols[i].style.width = "";
    const natural = cols.map((col, i) => {
      if (col.classList?.contains("na-dt-col-hidden")) return 0;
      return Math.ceil(ths[i].getBoundingClientRect().width) + 2;
    });
    table.classList.remove("na-dt-measuring");

    const flex = [];
    const widths = cols.map((col, i) => {
      if (col.classList?.contains("na-dt-col-hidden")) return 0;
      const manual = Number(col.dataset?.manual);
      if (manual > 0) return manual;
      const fixedVal = parseFloat(col.dataset?.fixed);
      const minimum = Number.isFinite(fixedVal) && fixedVal > 0 ? fixedVal : Math.max(36, minWidth);
      if (col.dataset?.actions === "yes" && Number.isFinite(fixedVal) && fixedVal > 0) {
        return fixedVal;
      }
      if (col.dataset?.stretch === "yes") flex.push(i);
      return Math.max(minimum, natural[i]);
    });

    let total = visibleIndices.reduce((sum, i) => sum + widths[i], 0);
    const dataCols = visibleIndices.filter((i) => cols[i].dataset?.actions !== "yes");
    const colFloor = (i) => {
      const fixedVal = parseFloat(cols[i].dataset?.fixed);
      if (cols[i].dataset?.stretch === "yes") {
        return Math.max(minWidth, Math.min(Number.isFinite(fixedVal) && fixedVal > 0 ? fixedVal : 140, 140));
      }
      return minWidth;
    };
    const shrinkGroups = [
      dataCols.filter((i) => !Number(cols[i].dataset?.manual)),
      dataCols,
    ];

    for (const group of shrinkGroups) {
      if (total <= available) break;
      const slack = group.map((i) => Math.max(0, widths[i] - colFloor(i)));
      const capacity = slack.reduce((sum, v) => sum + v, 0);
      if (!capacity) continue;
      const ratio = Math.min(1, (total - available) / capacity);
      group.forEach((colIdx, sIdx) => {
        widths[colIdx] -= slack[sIdx] * ratio;
      });
      total = visibleIndices.reduce((sum, i) => sum + widths[i], 0);
    }

    // Final safety pass down to minWidth if container is narrower than stretch floors.
    if (total > available) {
      const slack = dataCols.map((i) => Math.max(0, widths[i] - minWidth));
      const capacity = slack.reduce((sum, v) => sum + v, 0);
      if (capacity > 0) {
        const ratio = Math.min(1, (total - available) / capacity);
        dataCols.forEach((colIdx, sIdx) => {
          widths[colIdx] -= slack[sIdx] * ratio;
        });
        total = visibleIndices.reduce((sum, i) => sum + widths[i], 0);
      }
    }

    if (available > total && flex.length > 0) {
      const extra = available - total;
      for (const i of flex) {
        widths[i] += extra / flex.length;
      }
      total = available;
    }

    for (const i of visibleIndices) {
      cols[i].style.width = `${Math.round(widths[i])}px`;
    }
    table.style.width = `${Math.round(total)}px`;
    if (typeof CustomEvent === "function") {
      table.dispatchEvent(new CustomEvent("na-columns-fit", { bubbles: true }));
    }
  }

  function applyVisibilityInStandalone() {
    const { cols, ths } = getColumnElements(table);
    const allRows = [];
    if (table.tHead) allRows.push(...table.tHead.rows);
    for (const tbody of table.tBodies ?? []) allRows.push(...tbody.rows);
    if (table.tFoot) allRows.push(...table.tFoot.rows);

    cols.forEach((col, idx) => {
      const key = getColumnKey(col, ths[idx], idx);
      const isHidden = state.standaloneHidden.has(key);
      col.classList.toggle("na-dt-col-hidden", isHidden);
      for (const row of allRows) {
        if (row.classList?.contains("na-dt-state-row")) continue;
        const cell = row.cells?.[idx];
        if (cell) cell.classList.toggle("na-dt-col-hidden", isHidden);
      }
    });
  }

  function reorderColumnInDom(fromIndex, toIndex) {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    const moveChild = (parent) => {
      if (!parent) return;
      const items = parent.children;
      if (fromIndex >= items.length || toIndex >= items.length) return;
      const node = items[fromIndex];
      const ref = fromIndex < toIndex ? items[toIndex].nextSibling : items[toIndex];
      parent.insertBefore(node, ref);
    };

    const colgroup = table.querySelector(":scope > colgroup");
    if (colgroup) moveChild(colgroup);

    const sections = [];
    if (table.tHead) sections.push(table.tHead);
    for (const tbody of table.tBodies ?? []) sections.push(tbody);
    if (table.tFoot) sections.push(table.tFoot);

    for (const section of sections) {
      for (const row of section.rows ?? []) {
        if (row.classList?.contains("na-dt-state-row")) continue;
        moveChild(row);
      }
    }
  }

  function applyOrderInStandalone(targetOrder) {
    if (!Array.isArray(targetOrder) || targetOrder.length === 0) return;
    const { cols, ths } = getColumnElements(table);
    const currentKeys = cols.map((col, i) => getColumnKey(col, ths[i], i));
    let working = [...currentKeys];

    let dest = 0;
    for (const key of targetOrder) {
      const idx = working.indexOf(key);
      if (idx < 0 || idx === dest) {
        if (idx === dest) dest += 1;
        continue;
      }
      reorderColumnInDom(idx, dest);
      const [moved] = working.splice(idx, 1);
      working.splice(dest, 0, moved);
      dest += 1;
    }
    state.standaloneOrder = working;
  }

  function applyStandaloneSortAndFilter() {
    if (mode !== "standalone") return;
    const tbody = table.tBodies?.[0];
    if (!tbody) return;
    if (state.originalRowOrder.length === 0) {
      state.originalRowOrder = Array.from(tbody.rows).filter((r) => !r.classList.contains("na-dt-state-row"));
    }

    const { cols, ths } = getColumnElements(table);
    const keyToIndex = new Map();
    cols.forEach((col, i) => keyToIndex.set(getColumnKey(col, ths[i], i), i));

    // Apply filters
    for (const row of state.originalRowOrder) {
      let visible = true;
      for (const [colKey, spec] of state.standaloneFilters.entries()) {
        if (!spec.value) continue;
        const colIdx = keyToIndex.get(colKey);
        if (colIdx === undefined) continue;
        const cell = row.cells?.[colIdx];
        const cellText = (cell?.getAttribute("data-na-value") ?? cell?.textContent ?? "").trim();

        if (spec.kind === "select" || spec.kind === "boolean") {
          if (cellText.toLowerCase() !== spec.value.toLowerCase()) visible = false;
        } else if (spec.kind === "number") {
          const evalRes = evaluateStandaloneNumberFilter(spec.value);
          if (!evalRes.isValid) {
            visible = false;
          } else if (evalRes.predicate) {
            const num = Number(cellText.replace(/\s+/g, "").replace(",", "."));
            if (!Number.isFinite(num) || !evalRes.predicate(num)) visible = false;
          }
        } else if (spec.kind === "date") {
          const normCell = cellText.replace(/[-/]/g, ".").toLowerCase();
          const normFilter = spec.value.replace(/[-/]/g, ".").toLowerCase();
          if (!normCell.includes(normFilter)) visible = false;
        } else {
          if (!cellText.toLowerCase().includes(spec.value.toLowerCase())) visible = false;
        }
        if (!visible) break;
      }
      row.hidden = !visible;
    }

    // Apply sort
    const rowsToOrder = [...state.originalRowOrder];
    if (state.standaloneSortKey && state.standaloneSortDir !== "none") {
      const sortIdx = keyToIndex.get(state.standaloneSortKey);
      const sortTh = sortIdx !== undefined ? ths[sortIdx] : null;
      const sortKind = sortTh?.getAttribute("data-na-sort") || "text";
      const dir = state.standaloneSortDir === "descending" ? -1 : 1;

      if (sortIdx !== undefined) {
        rowsToOrder.sort((a, b) => {
          const av = parseSortValue(a.cells?.[sortIdx]?.getAttribute("data-na-value") ?? a.cells?.[sortIdx]?.textContent ?? "", sortKind);
          const bv = parseSortValue(b.cells?.[sortIdx]?.getAttribute("data-na-value") ?? b.cells?.[sortIdx]?.textContent ?? "", sortKind);
          if (av === null && bv === null) return 0;
          if (av === null) return 1;
          if (bv === null) return -1;
          if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
          return String(av).localeCompare(String(bv)) * dir;
        });
      }
    }

    for (const row of rowsToOrder) {
      tbody.appendChild(row);
    }

    // Update header sort visuals
    ths.forEach((th, i) => {
      const key = getColumnKey(cols[i], th, i);
      const isSorted = key === state.standaloneSortKey && state.standaloneSortDir !== "none";
      th.classList.toggle("na-dt-sort-active", isSorted);
      if (th.hasAttribute("data-na-sort")) {
        th.setAttribute("aria-sort", isSorted ? state.standaloneSortDir : "none");
      }
      const iconHost = th.querySelector(".na-dt-sort-icon");
      if (iconHost) {
        if (isSorted) {
          const cls = state.standaloneSortDir === "ascending" ? "ti ti-arrow-up" : "ti ti-arrow-down";
          iconHost.className = `na-dt-sort-icon ${cls}`;
          iconHost.innerHTML = "";
        } else {
          iconHost.className = "na-dt-sort-idle na-dt-sort-icon";
          iconHost.innerHTML = '<i class="ti ti-arrow-up" aria-hidden="true"></i><i class="ti ti-arrow-down" aria-hidden="true"></i>';
        }
      }
    });
  }

  function applySavedStandaloneLayout() {
    if (mode !== "standalone" || !storageKey) return;
    const raw = loadLayout(storageKey);
    if (!raw) return;
    const layout = parseLayoutJson(raw);
    if (layout.order) applyOrderInStandalone(layout.order);
    state.standaloneWidths = { ...layout.widths };
    state.standaloneHidden = new Set(layout.hidden);

    const { cols, ths } = getColumnElements(table);
    cols.forEach((col, i) => {
      const key = getColumnKey(col, ths[i], i);
      if (state.standaloneWidths[key] > 0) {
        col.dataset.manual = String(state.standaloneWidths[key]);
      } else {
        delete col.dataset.manual;
      }
    });

    // Ensure at least one non-action column remains visible
    const nonActionKeys = cols
      .map((col, i) => ({ col, key: getColumnKey(col, ths[i], i) }))
      .filter((item) => item.col.dataset?.actions !== "yes")
      .map((item) => item.key);
    if (nonActionKeys.length > 0 && nonActionKeys.every((k) => state.standaloneHidden.has(k))) {
      state.standaloneHidden.clear();
    }
    applyVisibilityInStandalone();
  }

  function bindResizers() {
    const head = table.tHead;
    if (!head) return;
    const resizers = new Set(head.querySelectorAll("[data-na-resizer]"));

    for (const [el, cleanup] of state.dragCleanups.entries()) {
      if (!resizers.has(el)) {
        cleanup();
        state.dragCleanups.delete(el);
      }
    }

    for (const resizer of resizers) {
      if (state.dragCleanups.has(resizer)) continue;

      const cleanup = attachPointerDrag(resizer, {
        onStart({ shiftKey, event }) {
          event.stopPropagation();
          const key = resizer.getAttribute("data-na-resizer");
          const { cols, ths } = getColumnElements(table);
          const colIndex = cols.findIndex((col, i) => getColumnKey(col, ths[i], i) === key);
          if (colIndex < 0) return null;

          const visibleMap = cols.map((c) => !c.classList.contains("na-dt-col-hidden"));
          const th = ths[colIndex];
          const wasDraggable = th.draggable;
          th.draggable = false;

          const startWidths = snapshotWidths(cols, ths, minWidth);
          const initialStyles = cols.map((c) => c.style.width);
          const initialTableWidth = table.style.width;
          const startTotal = startWidths.reduce((sum, w, i) => (visibleMap[i] ? sum + w : sum), 0);

          resizer.classList.add("is-resizing");
          if (doc?.body) doc.body.style.cursor = "col-resize";

          const ctx = {
            key,
            colIndex,
            cols,
            ths,
            th,
            wasDraggable,
            visibleMap,
            startWidths,
            initialStyles,
            initialTableWidth,
            startTotal,
            currentWidths: [...startWidths],
            lastMode: shiftKey ? "single" : "pair",
            moved: false,
          };
          state.activeDrag = ctx;
          return ctx;
        },

        onMove({ totalDx, shiftKey, context }) {
          if (!context) return;
          if (Math.abs(totalDx) > 2) context.moved = true;
          if (!context.moved) return;

          // Map visible columns only so pair resize skips hidden columns cleanly.
          const visibleIndices = [];
          for (let i = 0; i < context.cols.length; i += 1) {
            if (context.visibleMap[i]) visibleIndices.push(i);
          }
          const visPos = visibleIndices.indexOf(context.colIndex);
          if (visPos < 0) return;

          const visStart = visibleIndices.map((idx) => context.startWidths[idx]);
          const res = calculateColumnResize(visStart, visPos, totalDx, {
            shiftKey,
            minWidth,
            maxWidth,
          });
          context.lastMode = res.mode;

          visibleIndices.forEach((colIdx, vIdx) => {
            const w = res.widths[vIdx];
            context.currentWidths[colIdx] = w;
            context.cols[colIdx].style.width = `${w}px`;
          });
          table.style.width = `${res.tableWidth}px`;
          if (typeof CustomEvent === "function") {
            table.dispatchEvent(new CustomEvent("na-columns-fit", { bubbles: true }));
          }
        },

        onEnd({ context }) {
          state.activeDrag = null;
          if (doc?.body) doc.body.style.cursor = "";
          resizer.classList.remove("is-resizing");
          if (!context) return;
          context.th.draggable = context.wasDraggable;

          if (!context.moved) return;
          state.suppressClick = true;
          setTimeout(() => { state.suppressClick = false; }, 0);

          if (context.lastMode === "single") {
            const newW = context.currentWidths[context.colIndex];
            context.cols[context.colIndex].dataset.manual = String(newW);
            if (mode === "standalone") {
              state.standaloneWidths[context.key] = newW;
              persistStandaloneLayout();
            } else {
              invokeDotNet("OnColumnResized", context.key, newW);
            }
          } else {
            const widthsMap = {};
            context.cols.forEach((col, i) => {
              if (!context.visibleMap[i]) return;
              const k = getColumnKey(col, context.ths[i], i);
              const w = context.currentWidths[i];
              widthsMap[k] = w;
              col.dataset.manual = String(w);
              if (mode === "standalone") state.standaloneWidths[k] = w;
            });
            if (mode === "standalone") {
              persistStandaloneLayout();
            } else {
              invokeDotNet("OnColumnsResized", widthsMap);
            }
          }
        },
      });

      state.dragCleanups.set(resizer, cleanup);
    }
  }

  function handleDblClick(e) {
    const resizer = e.target?.closest?.("[data-na-resizer]");
    if (!resizer) return;
    e.preventDefault();
    e.stopPropagation();

    const key = resizer.getAttribute("data-na-resizer");
    const { cols, ths } = getColumnElements(table);
    const colIndex = cols.findIndex((col, i) => getColumnKey(col, ths[i], i) === key);
    if (colIndex < 0) return;

    if (e.shiftKey) {
      delete cols[colIndex].dataset.manual;
      if (mode === "standalone") {
        delete state.standaloneWidths[key];
        persistStandaloneLayout();
      } else {
        invokeDotNet("OnColumnWidthReset", key);
      }
      fitColumns();
      return;
    }

    const startWidths = snapshotWidths(cols, ths, minWidth);
    const [fitWidth] = measureColumnWidths(table, {
      colIndex,
      minWidth,
      maxWidth: maxAutoFitWidth,
      maxRows: DEFAULT_MAX_MEASURE_ROWS,
    });
    if (!fitWidth) return;

    const visibleIndices = [];
    for (let i = 0; i < cols.length; i += 1) {
      if (!cols[i].classList.contains("na-dt-col-hidden")) visibleIndices.push(i);
    }
    const visPos = visibleIndices.indexOf(colIndex);
    if (visPos >= 0 && visPos + 1 < visibleIndices.length) {
      const rightColIdx = visibleIndices[visPos + 1];
      const pairTotal = startWidths[colIndex] + startWidths[rightColIdx];
      const effMin = Math.min(minWidth, Math.floor(pairTotal / 2));
      const leftWidth = Math.max(effMin, Math.min(pairTotal - effMin, fitWidth));
      const rightWidth = pairTotal - leftWidth;

      cols[colIndex].style.width = `${leftWidth}px`;
      cols[rightColIdx].style.width = `${rightWidth}px`;
      cols[colIndex].dataset.manual = String(leftWidth);
      cols[rightColIdx].dataset.manual = String(rightWidth);

      const widthsMap = buildWidthsMap(cols, ths, cols.map((c, i) => (
        i === colIndex ? leftWidth : i === rightColIdx ? rightWidth : startWidths[i]
      )));
      if (mode === "standalone") {
        Object.assign(state.standaloneWidths, widthsMap);
        persistStandaloneLayout();
      } else {
        invokeDotNet("OnColumnsResized", widthsMap);
      }
    } else {
      cols[colIndex].style.width = `${fitWidth}px`;
      cols[colIndex].dataset.manual = String(fitWidth);
      if (mode === "standalone") {
        state.standaloneWidths[key] = fitWidth;
        persistStandaloneLayout();
      } else {
        invokeDotNet("OnColumnResized", key, fitWidth);
      }
      fitColumns();
    }
  }

  function handleClickCapture(e) {
    if (!state.suppressClick) return;
    state.suppressClick = false;
    e.preventDefault();
    e.stopPropagation();
  }

  function handleHeadClick(e) {
    if (mode !== "standalone") return;
    if (e.target?.closest?.("[data-na-resizer], [data-na-filter-col], .na-dt-create")) return;
    const th = e.target?.closest?.("th[data-na-sort]");
    if (!th) return;

    const { cols, ths } = getColumnElements(table);
    const idx = ths.indexOf(th);
    if (idx < 0) return;
    const key = getColumnKey(cols[idx], th, idx);

    if (state.standaloneSortKey !== key) {
      state.standaloneSortKey = key;
      state.standaloneSortDir = "ascending";
    } else if (state.standaloneSortDir === "ascending") {
      state.standaloneSortDir = "descending";
    } else {
      state.standaloneSortDir = "none";
      state.standaloneSortKey = null;
    }
    applyStandaloneSortAndFilter();
  }

  function handleFilterInput(e) {
    if (mode !== "standalone") return;
    const input = e.target?.closest?.("[data-na-filter-col]");
    if (!input) return;
    const colKey = input.getAttribute("data-na-filter-col");
    const kind = input.getAttribute("data-na-filter-kind") || "text";
    const value = String(input.value ?? "").trim();

    if (kind === "number") {
      const valid = evaluateStandaloneNumberFilter(value).isValid;
      input.classList.toggle("na-dt-filter-invalid", !valid);
      if (valid) input.removeAttribute("aria-invalid");
      else input.setAttribute("aria-invalid", "true");
    }

    if (value) {
      state.standaloneFilters.set(colKey, { kind, value });
    } else {
      state.standaloneFilters.delete(colKey);
    }
    applyStandaloneSortAndFilter();
  }

  function handleFilterClear(e) {
    if (mode !== "standalone") return;
    const btn = e.target?.closest?.("[data-na-filter-clear]");
    if (!btn) return;
    state.standaloneFilters.clear();
    const controls = table.tHead?.querySelectorAll("[data-na-filter-col]") ?? [];
    for (const ctrl of controls) {
      ctrl.value = "";
      ctrl.classList.remove("na-dt-filter-invalid");
      ctrl.removeAttribute("aria-invalid");
    }
    applyStandaloneSortAndFilter();
  }

  function handleDragStart(e) {
    if (mode !== "standalone") return;
    const th = e.target?.closest?.("th[draggable='true']");
    if (!th || e.target?.closest?.("[data-na-resizer]")) return;
    const { cols, ths } = getColumnElements(table);
    const idx = ths.indexOf(th);
    if (idx < 0 || cols[idx].dataset?.actions === "yes") return;
    state.dragSourceKey = getColumnKey(cols[idx], th, idx);
    th.classList.add("na-dt-dragging");
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", state.dragSourceKey);
    }
  }

  function handleDragOver(e) {
    if (mode !== "standalone" || !state.dragSourceKey) return;
    const th = e.target?.closest?.("th");
    if (!th) return;
    e.preventDefault();
    th.classList.add("na-dt-drag-over");
  }

  function handleDragLeave(e) {
    const th = e.target?.closest?.("th");
    th?.classList.remove("na-dt-drag-over");
  }

  function handleDrop(e) {
    if (mode !== "standalone" || !state.dragSourceKey) return;
    const th = e.target?.closest?.("th");
    if (!th) return;
    e.preventDefault();
    th.classList.remove("na-dt-drag-over");

    const { cols, ths } = getColumnElements(table);
    const fromIdx = cols.findIndex((c, i) => getColumnKey(c, ths[i], i) === state.dragSourceKey);
    const toIdx = ths.indexOf(th);
    state.dragSourceKey = null;
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    if (cols[toIdx].dataset?.actions === "yes") return;

    reorderColumnInDom(fromIdx, toIdx);
    const updated = getColumnElements(table);
    state.standaloneOrder = updated.cols.map((c, i) => getColumnKey(c, updated.ths[i], i));
    persistStandaloneLayout();
    fitColumns();
  }

  function handleDragEnd() {
    state.dragSourceKey = null;
    for (const th of table.tHead?.querySelectorAll(".na-dt-dragging, .na-dt-drag-over") ?? []) {
      th.classList.remove("na-dt-dragging", "na-dt-drag-over");
    }
  }

  function handleBodyKeyDown(e) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const row = e.target?.closest?.("tr[tabindex='0']");
    if (!row || !row.parentElement) return;
    const rows = Array.from(row.parentElement.querySelectorAll("tr[tabindex='0']")).filter((r) => !r.hidden);
    const idx = rows.indexOf(row);
    if (idx < 0) return;
    const nextIdx = e.key === "ArrowDown" ? Math.min(rows.length - 1, idx + 1) : Math.max(0, idx - 1);
    if (nextIdx !== idx) {
      e.preventDefault();
      rows[nextIdx].focus();
    }
  }

  function getOrCreateColumnMenu() {
    if (state.menuEl) return state.menuEl;
    const next = table.nextElementSibling;
    if (next?.classList?.contains("na-dt-column-menu")) {
      state.menuEl = next;
      return next;
    }
    const wrap = table.closest?.(".na-dt-wrap") ?? table.parentElement;
    const inWrap = wrap?.querySelector?.(":scope > .na-dt-column-menu");
    if (inWrap) {
      state.menuEl = inWrap;
      return inWrap;
    }
    if (mode !== "standalone" || !doc || typeof doc.createElement !== "function") return null;

    const menu = doc.createElement("div");
    menu.className = "na-dt-column-menu";
    menu.setAttribute("popover", "auto");
    menu.setAttribute("role", "group");
    menu.setAttribute("aria-label", options.columnsMenuTitle || "Columns");
    if (wrap && typeof wrap.appendChild === "function") {
      wrap.appendChild(menu);
    }
    state.menuEl = menu;
    state.ownsMenu = true;
    return menu;
  }

  function populateStandaloneMenu(menu) {
    if (mode !== "standalone" || !doc) return;
    const { cols, ths } = getColumnElements(table);
    menu.innerHTML = "";

    const title = doc.createElement("div");
    title.className = "na-dt-column-menu-title";
    title.textContent = options.columnsMenuTitle || "Visible columns";
    menu.appendChild(title);

    const dataCols = cols
      .map((col, i) => ({ col, th: ths[i], key: getColumnKey(col, ths[i], i) }))
      .filter((item) => item.col.dataset?.actions !== "yes");
    const visibleCount = dataCols.filter((item) => !state.standaloneHidden.has(item.key)).length;

    for (const item of dataCols) {
      const label = doc.createElement("label");
      const checkbox = doc.createElement("input");
      checkbox.type = "checkbox";
      const isVisible = !state.standaloneHidden.has(item.key);
      checkbox.checked = isVisible;
      checkbox.disabled = isVisible && visibleCount <= 1;
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) {
          state.standaloneHidden.delete(item.key);
        } else if (visibleCount > 1) {
          state.standaloneHidden.add(item.key);
        }
        applyVisibilityInStandalone();
        persistStandaloneLayout();
        populateStandaloneMenu(menu);
        fitColumns();
      });

      const span = doc.createElement("span");
      const labelText = item.th?.querySelector?.(".na-dt-head-label")?.textContent?.trim() || item.th?.textContent?.trim() || item.key;
      span.textContent = labelText;

      label.appendChild(checkbox);
      label.appendChild(span);
      menu.appendChild(label);
    }

    const resetBtn = doc.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "na-dt-column-menu-reset";
    resetBtn.textContent = options.resetLayoutText || "Reset layout";
    resetBtn.addEventListener("click", () => {
      resetLayout();
      hideMenu(menu);
    });
    menu.appendChild(resetBtn);
  }

  function hideMenu(menu) {
    if (!menu) return;
    if (typeof menu.hidePopover === "function") {
      try {
        menu.hidePopover();
      } catch {
        // Ignore if not open.
      }
    } else {
      menu.hidden = true;
    }
    if (state.fallbackDismissCleanup) {
      state.fallbackDismissCleanup();
      state.fallbackDismissCleanup = null;
    }
  }

  function handleContextMenu(e) {
    if (e.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (mode === "standalone") {
      e.preventDefault();
      const { cols, ths } = getColumnElements(table);
      const dataCols = cols
        .map((col, i) => ({ col, th: ths[i], key: getColumnKey(col, ths[i], i) }))
        .filter((item) => item.col.dataset?.actions !== "yes");
      const countVisible = () => dataCols.filter((c) => !state.standaloneHidden.has(c.key)).length;
      const items = [
        { kind: "header", textKey: "na.table.columns", label: options.columnsMenuTitle || t("na.table.columns", "Visible columns") },
        ...dataCols.map((item) => {
          const isVisible = !state.standaloneHidden.has(item.key);
          const labelText = item.th?.querySelector?.(".na-dt-head-label")?.textContent?.trim() || item.th?.textContent?.trim() || item.key;
          return {
            id: `col-${item.key}`,
            kind: "checkbox",
            label: labelText,
            checked: isVisible,
            disabled: isVisible && countVisible() <= 1,
            keepOpen: true,
            getDisabled: () => !state.standaloneHidden.has(item.key) && countVisible() <= 1,
            execute: (mi) => {
              if (mi.checked) state.standaloneHidden.delete(item.key);
              else if (countVisible() > 1) state.standaloneHidden.add(item.key);
              applyVisibilityInStandalone();
              persistStandaloneLayout();
              fitColumns();
            },
          };
        }),
        { kind: "separator" },
        {
          id: "reset-layout",
          textKey: "na.table.resetLayout",
          label: options.resetLayoutText || t("na.table.resetLayout", "Reset layout"),
          icon: "ti-restore",
          execute: () => resetLayout(),
        },
      ];
      openContextMenu({ x: e.clientX, y: e.clientY, items, doc });
      return;
    }

    const menu = getOrCreateColumnMenu();
    if (!menu) return;

    e.preventDefault();
    populateStandaloneMenu(menu);

    const canPopover = typeof menu.showPopover === "function";
    if (canPopover) {
      try {
        if (!menu.matches?.(":popover-open")) {
          menu.showPopover();
        }
      } catch {
        menu.hidden = false;
      }
    } else {
      menu.hidden = false;
      if (state.fallbackDismissCleanup) state.fallbackDismissCleanup();
      const onDocClick = (ev) => {
        if (!menu.contains(ev.target)) hideMenu(menu);
      };
      const onDocKey = (ev) => {
        if (ev.key === "Escape") hideMenu(menu);
      };
      doc?.addEventListener("pointerdown", onDocClick, true);
      doc?.addEventListener("keydown", onDocKey, true);
      state.fallbackDismissCleanup = () => {
        doc?.removeEventListener("pointerdown", onDocClick, true);
        doc?.removeEventListener("keydown", onDocKey, true);
      };
    }

    const menuSize = {
      width: menu.offsetWidth || 200,
      height: menu.offsetHeight || 180,
    };
    const viewport = {
      width: win?.innerWidth ?? 1024,
      height: win?.innerHeight ?? 768,
    };
    const anchor = {
      left: e.clientX,
      top: e.clientY,
      right: e.clientX,
      bottom: e.clientY,
      width: 0,
      height: 0,
    };
    const pos = computeFloatingPosition(anchor, menuSize, viewport, {
      margin: 6,
      gap: 32,
      pointer: null,
    });
    menu.style.left = `${pos.left}px`;
    menu.style.top = `${pos.top}px`;
    if (pos.maxHeight) {
      menu.style.maxHeight = `${pos.maxHeight}px`;
    }
  }

  function resetLayout() {
    const { cols } = getColumnElements(table);
    for (const col of cols) {
      delete col.dataset.manual;
      col.style.width = "";
    }
    if (mode === "standalone") {
      state.standaloneWidths = {};
      state.standaloneHidden.clear();
      applyVisibilityInStandalone();
      if (storageKey) clearLayout(storageKey);
      if (onLayoutChange) onLayoutChange(getCurrentLayout());
    } else {
      invokeDotNet("OnLayoutReset");
    }
    fitColumns();
  }

  function refresh() {
    bindResizers();
    if (mode === "standalone") {
      applyVisibilityInStandalone();
    }
    scheduleFit();
  }

  const head = table.tHead;
  const tbody = table.tBodies?.[0] ?? table;

  if (mode === "standalone") {
    applySavedStandaloneLayout();
  }

  bindResizers();

  head?.addEventListener("dblclick", handleDblClick);
  head?.addEventListener("click", handleClickCapture, true);
  head?.addEventListener("contextmenu", handleContextMenu);
  if (mode === "standalone") {
    head?.addEventListener("click", handleHeadClick);
    head?.addEventListener("input", handleFilterInput);
    head?.addEventListener("change", handleFilterInput);
    head?.addEventListener("click", handleFilterClear);
    head?.addEventListener("dragstart", handleDragStart);
    head?.addEventListener("dragover", handleDragOver);
    head?.addEventListener("dragleave", handleDragLeave);
    head?.addEventListener("drop", handleDrop);
    head?.addEventListener("dragend", handleDragEnd);
  }
  tbody?.addEventListener("keydown", handleBodyKeyDown);

  const MO = win?.MutationObserver ?? globalThis.MutationObserver;
  const observer =
    typeof MO === "function"
      ? new MO(() => {
          bindResizers();
          scheduleFit();
        })
      : null;
  observer?.observe(table, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["data-manual", "data-fixed"],
  });

  const stopResize = observeResize(getScrollContainer(), scheduleFit);
  const onFontsDone = () => scheduleFit();
  doc?.fonts?.addEventListener?.("loadingdone", onFontsDone);

  // Refit columns when density or independent font-scale changes on a themed ancestor.
  let themeObserver = null;
  if (typeof MO === "function" && doc?.documentElement) {
    themeObserver = new MO(() => scheduleFit());
    const themeOpts = {
      attributes: true,
      attributeFilter: ["data-na-density", "data-na-font-scale", "data-na-panel-scheme"],
    };
    themeObserver.observe(doc.documentElement, themeOpts);
    const themeHost = table.closest?.("[data-na-theme], .na-shell, .gallery-ribbon-shell");
    if (themeHost && themeHost !== doc.documentElement) {
      themeObserver.observe(themeHost, themeOpts);
    }
  }

  fitColumns();

  const api = {
    refresh,
    fitColumns,
    resetLayout,
    getLayout: getCurrentLayout,
    dispose() {
      observer?.disconnect();
      themeObserver?.disconnect();
      stopResize();
      doc?.fonts?.removeEventListener?.("loadingdone", onFontsDone);
      if (state.frame && win && typeof win.cancelAnimationFrame === "function") {
        win.cancelAnimationFrame(state.frame);
        state.frame = 0;
      }
      for (const cleanup of state.dragCleanups.values()) cleanup();
      state.dragCleanups.clear();
      head?.removeEventListener("dblclick", handleDblClick);
      head?.removeEventListener("click", handleClickCapture, true);
      head?.removeEventListener("contextmenu", handleContextMenu);
      if (mode === "standalone") {
        head?.removeEventListener("click", handleHeadClick);
        head?.removeEventListener("input", handleFilterInput);
        head?.removeEventListener("change", handleFilterInput);
        head?.removeEventListener("click", handleFilterClear);
        head?.removeEventListener("dragstart", handleDragStart);
        head?.removeEventListener("dragover", handleDragOver);
        head?.removeEventListener("dragleave", handleDragLeave);
        head?.removeEventListener("drop", handleDrop);
        head?.removeEventListener("dragend", handleDragEnd);
      }
      tbody?.removeEventListener("keydown", handleBodyKeyDown);
      if (state.fallbackDismissCleanup) {
        state.fallbackDismissCleanup();
        state.fallbackDismissCleanup = null;
      }
      if (state.ownsMenu && state.menuEl) {
        state.menuEl.remove();
      }
      if (doc?.body) doc.body.style.cursor = "";
      tableStates.delete(table);
    },
  };

  tableStates.set(table, { api });
  return api;
}

/**
 * Helper to query a column element by key (exported for diagnostics/tests).
 */
export function findColumnElement(table, key) {
  if (!table || !key) return null;
  return table.querySelector(`colgroup > col[data-na-col="${escapeCssSelector(key)}"]`);
}
