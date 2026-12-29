// NaWebUI.Graph — Zero-dependency interactive SVG graph engine
// Pure geometry/layout exports are node:test compatible (no DOM required).

import { createNaId, attachPointerDrag, observeResize, onLocaleChange, syncLocaleFromDocument, t } from "../../NaWebUI.Core/js/na-core.mjs";
import { openContextMenu } from "../../NaWebUI.Core/js/na-context-menu.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";
const DEFAULT_W = 156;
const DEFAULT_H = 46;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 3.2;
const FIT_PAD = 48;
const FIT_MAX_ZOOM = 1.25;
const TONES = ["accent", "info", "success", "warning", "danger", "neutral"];

function normalizeTone(tone) {
  const t = String(tone || "neutral").toLowerCase();
  if (t === "primary") return "accent";
  if (t === "ok") return "success";
  if (t === "warn") return "warning";
  if (t === "error") return "danger";
  if (t === "muted") return "neutral";
  return TONES.includes(t) ? t : "neutral";
}

function fmt(n) {
  return Number.isFinite(n) ? (Math.round(n * 100) / 100).toString() : "0";
}

function clampZoom(z) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

function cross(o, a, b) {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/**
 * Andrew's monotone chain convex hull (CCW ordering).
 */
export function convexHull(points = []) {
  if (!Array.isArray(points) || points.length === 0) return [];
  const pts = points
    .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => ({ x: Number(p.x), y: Number(p.y) }))
    .sort((a, b) => a.x - b.x || a.y - b.y);

  const unique = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = unique[unique.length - 1];
    if (!prev || Math.abs(p.x - prev.x) > 1e-6 || Math.abs(p.y - prev.y) > 1e-6) {
      unique.push(p);
    }
  }
  if (unique.length <= 2) return unique;

  const lower = [];
  for (let i = 0; i < unique.length; i++) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], unique[i]) <= 0) {
      lower.pop();
    }
    lower.push(unique[i]);
  }
  const upper = [];
  for (let i = unique.length - 1; i >= 0; i--) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], unique[i]) <= 0) {
      upper.pop();
    }
    upper.push(unique[i]);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Closed-loop Chaikin corner-cutting subdivision for organic contour membranes.
 */
export function chaikinClosed(points = [], iterations = 2) {
  if (!Array.isArray(points) || points.length < 3) return Array.isArray(points) ? points.slice() : [];
  let current = points.map((p) => ({ x: Number(p.x), y: Number(p.y) }));
  const steps = Math.max(0, Math.min(5, Math.floor(iterations)));
  for (let iter = 0; iter < steps; iter++) {
    const next = [];
    const n = current.length;
    for (let i = 0; i < n; i++) {
      const a = current[i];
      const b = current[(i + 1) % n];
      next.push({ x: 0.75 * a.x + 0.25 * b.x, y: 0.75 * a.y + 0.25 * b.y });
      next.push({ x: 0.25 * a.x + 0.75 * b.x, y: 0.25 * a.y + 0.75 * b.y });
    }
    current = next;
  }
  return current;
}

/**
 * Builds a smooth closed SVG path string from ordered contour vertices using midpoint quadratic splines.
 */
export function closedCurveSvgPath(points = []) {
  if (!Array.isArray(points) || points.length === 0) return "";
  if (points.length === 1) {
    const p = points[0];
    return `M ${fmt(p.x)} ${fmt(p.y)} Z`;
  }
  if (points.length === 2) {
    return `M ${fmt(points[0].x)} ${fmt(points[0].y)} L ${fmt(points[1].x)} ${fmt(points[1].y)} Z`;
  }
  const n = points.length;
  const mid = (i, j) => ({ x: (points[i].x + points[j].x) * 0.5, y: (points[i].y + points[j].y) * 0.5 });
  const start = mid(n - 1, 0);
  let d = `M ${fmt(start.x)} ${fmt(start.y)}`;
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const m = mid(i, (i + 1) % n);
    d += ` Q ${fmt(p.x)} ${fmt(p.y)} ${fmt(m.x)} ${fmt(m.y)}`;
  }
  return `${d} Z`;
}

function segmentHitsBox(x1, y1, x2, y2, box, samples = 12) {
  const minX = box.x;
  const maxX = box.x + box.w;
  const minY = box.y;
  const maxY = box.y + box.h;
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const x = x1 + (x2 - x1) * t;
    const y = y1 + (y2 - y1) * t;
    if (x >= minX && x <= maxX && y >= minY && y <= maxY) return true;
  }
  return false;
}

function boxClearance(mx, my, obstacles) {
  let minDist = Infinity;
  for (let i = 0; i < obstacles.length; i++) {
    const b = obstacles[i];
    const cx = b.x + b.w * 0.5;
    const cy = b.y + b.h * 0.5;
    const d = Math.hypot(mx - cx, my - cy) - Math.max(b.w, b.h) * 0.5;
    if (d < minDist) minDist = d;
  }
  return minDist;
}

function boxCenter(box) {
  return { x: box.x + box.w * 0.5, y: box.y + box.h * 0.5 };
}

function normBox(box) {
  return {
    x: Number(box.x) || 0,
    y: Number(box.y) || 0,
    w: Number(box.w ?? box.width) || DEFAULT_W,
    h: Number(box.h ?? box.height) || DEFAULT_H,
  };
}

function portAnchor(box, side, offset) {
  const clamped = Math.max(-0.38, Math.min(0.38, offset));
  if (side === "right") return { x: box.x + box.w, y: box.y + box.h * (0.5 + clamped), nx: 1, ny: 0, side: "right", offset: clamped };
  if (side === "left") return { x: box.x, y: box.y + box.h * (0.5 + clamped), nx: -1, ny: 0, side: "left", offset: clamped };
  if (side === "bottom") return { x: box.x + box.w * (0.5 + clamped), y: box.y + box.h, nx: 0, ny: 1, side: "bottom", offset: clamped };
  return { x: box.x + box.w * (0.5 + clamped), y: box.y, nx: 0, ny: -1, side: "top", offset: clamped };
}

function chooseSides(src, dst) {
  const sc = boxCenter(src);
  const dc = boxCenter(dst);
  const dx = dc.x - sc.x;
  const dy = dc.y - sc.y;
  if (Math.abs(dx) >= Math.abs(dy) * 0.75) {
    return { srcSide: dx >= 0 ? "right" : "left", dstSide: dx >= 0 ? "left" : "right" };
  }
  return { srcSide: dy >= 0 ? "bottom" : "top", dstSide: dy >= 0 ? "top" : "bottom" };
}

function distributeOffsets(count, minT = -0.34, maxT = 0.34) {
  if (count <= 1) return [0];
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(minT + ((maxT - minT) * i) / (count - 1));
  }
  return out;
}

const dockingStrategies = new Map();
const nodeShapes = new Map();
const nodeRenderers = new Map();
const edgeRenderers = new Map();
const labelRenderers = new Map();

/**
 * Registers a pluggable node shape definition:
 * `{ anchor(box, side, offset), handles(box), renderBody(ctx), hullPoints(box, pad) }`.
 */
export function registerNodeShape(name, def) {
  if (typeof name === "string" && name.trim() && def && typeof def.anchor === "function") {
    nodeShapes.set(name.trim().toLowerCase(), def);
  }
}

/** Returns a registered node shape definition (falls back to `"rect"`). */
export function getNodeShape(name) {
  const key = String(name || "rect").trim().toLowerCase();
  return nodeShapes.get(key) || nodeShapes.get("rect");
}

function rectHullPoints(box, pad = 28) {
  return [
    { x: box.x - pad, y: box.y - pad },
    { x: box.x + box.w + pad, y: box.y - pad },
    { x: box.x + box.w + pad, y: box.y + box.h + pad },
    { x: box.x - pad, y: box.y + box.h + pad },
  ];
}

function ellipsePointAndNormal(cx, cy, rx, ry, theta) {
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const nxRaw = cos / Math.max(1e-6, rx);
  const nyRaw = sin / Math.max(1e-6, ry);
  const nLen = Math.hypot(nxRaw, nyRaw) || 1;
  return {
    x: cx + rx * cos,
    y: cy + ry * sin,
    nx: nxRaw / nLen,
    ny: nyRaw / nLen,
  };
}

function lerpPoint(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function edgeOutwardNormal(a, b, cx, cy) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len;
  let ny = dx / len;
  const mx = (a.x + b.x) * 0.5;
  const my = (a.y + b.y) * 0.5;
  if (nx * (mx - cx) + ny * (my - cy) < 0) {
    nx = -nx;
    ny = -ny;
  }
  return { nx, ny };
}

function polygonAnchorOnSide(verts, side, offset, sideMap, cx, cy) {
  const clamped = Math.max(-0.38, Math.min(0.38, offset));
  const spec = sideMap[side] || sideMap.right;
  if (spec.type === "vertex") {
    const v = verts[spec.idx];
    if (Math.abs(clamped) < 1e-4) {
      const len = Math.hypot(v.x - cx, v.y - cy) || 1;
      return { x: v.x, y: v.y, nx: (v.x - cx) / len, ny: (v.y - cy) / len, side, offset: clamped };
    }
    const prev = verts[(spec.idx - 1 + verts.length) % verts.length];
    const next = verts[(spec.idx + 1) % verts.length];
    // Sort neighbors by axis so negative offset always picks upper (y) or left (x) edge regardless of CW winding.
    const isVertSide = side === "left" || side === "right";
    const [negNeighbor, posNeighbor] = isVertSide
      ? (prev.y <= next.y ? [prev, next] : [next, prev])
      : (prev.x <= next.x ? [prev, next] : [next, prev]);
    const t = Math.min(0.45, Math.abs(clamped) / 0.38 * 0.42);
    const neighbor = clamped < 0 ? negNeighbor : posNeighbor;
    const pt = lerpPoint(v, neighbor, t);
    const edgeN = edgeOutwardNormal(v, neighbor, cx, cy);
    const cardX = side === "right" ? 1 : side === "left" ? -1 : 0;
    const cardY = side === "bottom" ? 1 : side === "top" ? -1 : 0;
    const bx = cardX * 0.65 + edgeN.nx * 0.35;
    const by = cardY * 0.65 + edgeN.ny * 0.35;
    const bLen = Math.hypot(bx, by) || 1;
    return { x: pt.x, y: pt.y, nx: bx / bLen, ny: by / bLen, side, offset: clamped };
  }
  const a = verts[spec.a];
  const b = verts[spec.b];
  const t = 0.5 + clamped;
  const pt = lerpPoint(a, b, t);
  const nrm = edgeOutwardNormal(a, b, cx, cy);
  return { x: pt.x, y: pt.y, nx: nrm.nx, ny: nrm.ny, side, offset: clamped };
}

function rectLikeHandles(box) {
  const cx = box.x + box.w * 0.5;
  const cy = box.y + box.h * 0.5;
  return [
    { id: "top", side: "top", x: cx, y: box.y, nx: 0, ny: -1 },
    { id: "right", side: "right", x: box.x + box.w, y: cy, nx: 1, ny: 0 },
    { id: "bottom", side: "bottom", x: cx, y: box.y + box.h, nx: 0, ny: 1 },
    { id: "left", side: "left", x: box.x, y: cy, nx: -1, ny: 0 },
  ];
}

// Built-in shapes
registerNodeShape("rect", {
  labelAlign: "left",
  anchor: (box, side, offset) => portAnchor(box, side, offset),
  handles: rectLikeHandles,
  hullPoints: rectHullPoints,
  renderBody: ({ el, doc, node, rendererKey }) => {
    const shapeEl = el(doc, "rect", {
      x: "0",
      y: "0",
      width: fmt(node.width),
      height: fmt(node.height),
      rx: rendererKey === "compact" ? "12" : "5",
      class: "na-gv-node-box",
    });
    const barEl = el(doc, "rect", {
      x: "0",
      y: "0",
      width: "4",
      height: fmt(node.height),
      rx: "2",
      class: "na-gv-node-bar",
    });
    return { shapeEl, barEl };
  },
});

const circleShape = {
  labelAlign: "center",
  anchor: (box, side, offset) => {
    const clamped = Math.max(-0.38, Math.min(0.38, offset));
    const cx = box.x + box.w * 0.5;
    const cy = box.y + box.h * 0.5;
    const rx = box.w * 0.5;
    const ry = box.h * 0.5;
    const baseAngle = side === "right" ? 0 : side === "bottom" ? Math.PI * 0.5 : side === "left" ? Math.PI : -Math.PI * 0.5;
    const sign = side === "left" || side === "bottom" ? -1 : 1;
    const maxArc = (55 * Math.PI) / 180;
    const theta = baseAngle + sign * (clamped / 0.38) * maxArc;
    const pt = ellipsePointAndNormal(cx, cy, rx, ry, theta);
    return { ...pt, side, offset: clamped };
  },
  handles: rectLikeHandles,
  hullPoints: (box, pad = 28) => {
    const cx = box.x + box.w * 0.5;
    const cy = box.y + box.h * 0.5;
    const rx = box.w * 0.5 + pad;
    const ry = box.h * 0.5 + pad;
    const pts = [];
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
    }
    return pts;
  },
  renderBody: ({ el, doc, node }) => ({
    shapeEl: el(doc, "ellipse", {
      cx: fmt(node.width * 0.5),
      cy: fmt(node.height * 0.5),
      rx: fmt(node.width * 0.5),
      ry: fmt(node.height * 0.5),
      class: "na-gv-node-box",
    }),
  }),
};
registerNodeShape("circle", circleShape);
registerNodeShape("ellipse", circleShape);

function diamondVertices(box) {
  return [
    { x: box.x + box.w * 0.5, y: box.y }, // 0: top
    { x: box.x + box.w, y: box.y + box.h * 0.5 }, // 1: right
    { x: box.x + box.w * 0.5, y: box.y + box.h }, // 2: bottom
    { x: box.x, y: box.y + box.h * 0.5 }, // 3: left
  ];
}

registerNodeShape("diamond", {
  labelAlign: "center",
  anchor: (box, side, offset) => {
    const verts = diamondVertices(box);
    return polygonAnchorOnSide(
      verts,
      side,
      offset,
      {
        top: { type: "vertex", idx: 0 },
        right: { type: "vertex", idx: 1 },
        bottom: { type: "vertex", idx: 2 },
        left: { type: "vertex", idx: 3 },
      },
      box.x + box.w * 0.5,
      box.y + box.h * 0.5,
    );
  },
  handles: (box) => {
    const v = diamondVertices(box);
    return [
      { id: "top", side: "top", x: v[0].x, y: v[0].y, nx: 0, ny: -1 },
      { id: "right", side: "right", x: v[1].x, y: v[1].y, nx: 1, ny: 0 },
      { id: "bottom", side: "bottom", x: v[2].x, y: v[2].y, nx: 0, ny: 1 },
      { id: "left", side: "left", x: v[3].x, y: v[3].y, nx: -1, ny: 0 },
    ];
  },
  hullPoints: (box, pad = 28) => {
    const v = diamondVertices({ x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 });
    return v;
  },
  renderBody: ({ el, doc, node }) => {
    const v = diamondVertices({ x: 0, y: 0, w: node.width, h: node.height });
    return {
      shapeEl: el(doc, "polygon", {
        points: v.map((p) => `${fmt(p.x)},${fmt(p.y)}`).join(" "),
        class: "na-gv-node-box",
      }),
    };
  },
});

function trapezoidVertices(box) {
  const s = Math.min(20, box.w * 0.16);
  return [
    { x: box.x + s, y: box.y }, // 0: top-left
    { x: box.x + box.w - s, y: box.y }, // 1: top-right
    { x: box.x + box.w, y: box.y + box.h }, // 2: bottom-right
    { x: box.x, y: box.y + box.h }, // 3: bottom-left
  ];
}

registerNodeShape("trapezoid", {
  labelAlign: "center",
  anchor: (box, side, offset) => {
    const verts = trapezoidVertices(box);
    return polygonAnchorOnSide(
      verts,
      side,
      offset,
      {
        top: { type: "edge", a: 0, b: 1 },
        right: { type: "edge", a: 1, b: 2 },
        bottom: { type: "edge", a: 3, b: 2 },
        left: { type: "edge", a: 0, b: 3 },
      },
      box.x + box.w * 0.5,
      box.y + box.h * 0.5,
    );
  },
  handles: (box) => {
    const v = trapezoidVertices(box);
    const cx = box.x + box.w * 0.5;
    const cy = box.y + box.h * 0.5;
    const sides = [
      { id: "top", side: "top", a: v[0], b: v[1] },
      { id: "right", side: "right", a: v[1], b: v[2] },
      { id: "bottom", side: "bottom", a: v[3], b: v[2] },
      { id: "left", side: "left", a: v[0], b: v[3] },
    ];
    return sides.map(({ id, side, a, b }) => {
      const m = lerpPoint(a, b, 0.5);
      const nrm = edgeOutwardNormal(a, b, cx, cy);
      return { id, side, x: m.x, y: m.y, nx: nrm.nx, ny: nrm.ny };
    });
  },
  hullPoints: (box, pad = 28) => {
    const s = Math.min(20, box.w * 0.16);
    return [
      { x: box.x + s - pad * 0.8, y: box.y - pad },
      { x: box.x + box.w - s + pad * 0.8, y: box.y - pad },
      { x: box.x + box.w + pad, y: box.y + box.h + pad },
      { x: box.x - pad, y: box.y + box.h + pad },
    ];
  },
  renderBody: ({ el, doc, node }) => {
    const v = trapezoidVertices({ x: 0, y: 0, w: node.width, h: node.height });
    return {
      shapeEl: el(doc, "polygon", {
        points: v.map((p) => `${fmt(p.x)},${fmt(p.y)}`).join(" "),
        class: "na-gv-node-box",
      }),
    };
  },
});

registerNodeShape("pill", {
  labelAlign: "center",
  anchor: (box, side, offset) => {
    const clamped = Math.max(-0.38, Math.min(0.38, offset));
    const r = Math.min(box.h * 0.5, box.w * 0.5);
    if (side === "left" || side === "right") {
      const cx = side === "right" ? box.x + box.w - r : box.x + r;
      const cy = box.y + box.h * 0.5;
      const maxArc = (60 * Math.PI) / 180;
      const baseAngle = side === "right" ? 0 : Math.PI;
      const sign = side === "left" ? -1 : 1;
      const theta = baseAngle + sign * (clamped / 0.38) * maxArc;
      const pt = ellipsePointAndNormal(cx, cy, r, r, theta);
      return { ...pt, side, offset: clamped };
    }
    return portAnchor(box, side, clamped);
  },
  handles: rectLikeHandles,
  hullPoints: rectHullPoints,
  renderBody: ({ el, doc, node }) => ({
    shapeEl: el(doc, "rect", {
      x: "0",
      y: "0",
      width: fmt(node.width),
      height: fmt(node.height),
      rx: fmt(node.height * 0.5),
      ry: fmt(node.height * 0.5),
      class: "na-gv-node-box",
    }),
  }),
});

/** Registers a custom port docking strategy: `(node, side, entries) => Array<{ entry, offset }>`. */
export function registerDockingStrategy(name, fn) {
  if (typeof name === "string" && name.trim() && typeof fn === "function") {
    dockingStrategies.set(name.trim().toLowerCase(), fn);
  }
}

/** Registers a custom SVG node renderer: `(ctx) => SVGElement`. */
export function registerNodeRenderer(name, fn) {
  if (typeof name === "string" && name.trim() && typeof fn === "function") {
    nodeRenderers.set(name.trim().toLowerCase(), fn);
  }
}

/** Registers a custom SVG edge renderer: `(ctx) => { group, hitPath, linePath }`. */
export function registerEdgeRenderer(name, fn) {
  if (typeof name === "string" && name.trim() && typeof fn === "function") {
    edgeRenderers.set(name.trim().toLowerCase(), fn);
  }
}

/** Registers a custom SVG edge label renderer: `(ctx) => { labelGroup, width, height }`. */
export function registerLabelRenderer(name, fn) {
  if (typeof name === "string" && name.trim() && typeof fn === "function") {
    labelRenderers.set(name.trim().toLowerCase(), fn);
  }
}

// Built-in docking strategies
registerDockingStrategy("spread", (_node, side, entries) => {
  const sorted = entries.slice().sort((a, b) => {
    const ka = side === "left" || side === "right" ? a.otherY : a.otherX;
    const kb = side === "left" || side === "right" ? b.otherY : b.otherX;
    return ka - kb || String(a.edge.id).localeCompare(String(b.edge.id));
  });
  const offsets = distributeOffsets(sorted.length, -0.34, 0.34);
  return sorted.map((entry, idx) => ({ entry, offset: offsets[idx] }));
});

registerDockingStrategy("by-type", (_node, side, entries) => {
  const groups = new Map();
  for (const entry of entries) {
    const key = String(entry.edge.portGroup || entry.edge.status || "neutral").toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const groupList = [...groups.entries()].map(([key, list]) => {
    list.sort((a, b) => {
      const ka = side === "left" || side === "right" ? a.otherY : a.otherX;
      const kb = side === "left" || side === "right" ? b.otherY : b.otherX;
      return ka - kb || String(a.edge.id).localeCompare(String(b.edge.id));
    });
    const avg = list.reduce((s, e) => s + (side === "left" || side === "right" ? e.otherY : e.otherX), 0) / list.length;
    return { key, list, avg };
  });
  groupList.sort((a, b) => a.avg - b.avg || a.key.localeCompare(b.key));

  const totalItems = entries.length;
  const gapSlots = Math.max(0, groupList.length - 1) * 0.55;
  const totalSpan = Math.max(1, totalItems - 1 + gapSlots);
  const minT = -0.36;
  const maxT = 0.36;
  const out = [];
  let cursor = 0;
  for (let gi = 0; gi < groupList.length; gi++) {
    const g = groupList[gi];
    for (let i = 0; i < g.list.length; i++) {
      const norm = totalItems === 1 && groupList.length === 1 ? 0 : minT + ((maxT - minT) * cursor) / totalSpan;
      out.push({ entry: g.list[i], offset: norm });
      cursor += 1;
    }
    cursor += 0.55;
  }
  return out;
});

registerDockingStrategy("center", (_node, _side, entries) => {
  const sorted = entries.slice().sort((a, b) => String(a.edge.id).localeCompare(String(b.edge.id)));
  return sorted.map((entry) => ({ entry, offset: 0 }));
});

registerDockingStrategy("ports", (node, side, entries) => {
  const portList = Array.isArray(node.ports) ? node.ports : [];
  const byPortId = new Map(portList.filter((p) => p?.id != null).map((p) => [String(p.id), p]));
  const out = [];
  const fallback = [];
  for (const entry of entries) {
    const explicitId = entry.end === "from" ? entry.edge.fromPort : entry.edge.toPort;
    const def = explicitId != null ? byPortId.get(String(explicitId)) : null;
    if (def && Number.isFinite(Number(def.offset))) {
      out.push({ entry, offset: Math.max(-0.38, Math.min(0.38, Number(def.offset))) });
    } else {
      fallback.push(entry);
    }
  }
  if (fallback.length > 0) {
    const spread = dockingStrategies.get("spread");
    out.push(...spread(node, side, fallback));
  }
  return out;
});

/**
 * Computes balanced port anchors for every incident edge across all four sides of every node.
 */
export function computePortAssignments(nodes = [], edges = [], defaultMode = "spread") {
  const byId = new Map();
  for (const n of nodes) {
    byId.set(String(n.id), { ...n, _box: normBox(n) });
  }
  const buckets = new Map();
  const addToSide = (nodeId, side, entry) => {
    const key = `${nodeId}::${side}`;
    if (!buckets.has(key)) buckets.set(key, { nodeId, side, entries: [] });
    buckets.get(key).entries.push(entry);
  };

  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i];
    const fromId = String(edge.from);
    const toId = String(edge.to);
    if (fromId === toId) continue;
    const src = byId.get(fromId);
    const dst = byId.get(toId);
    if (!src || !dst) continue;
    const { srcSide, dstSide } = chooseSides(src._box, dst._box);
    const sc = boxCenter(src._box);
    const dc = boxCenter(dst._box);
    const edgeKey = String(edge.id ?? i);
    addToSide(fromId, srcSide, { edgeKey, edge, end: "from", otherX: dc.x, otherY: dc.y });
    addToSide(toId, dstSide, { edgeKey, edge, end: "to", otherX: sc.x, otherY: sc.y });
  }

  const assignments = new Map();
  const ensure = (edgeKey) => {
    if (!assignments.has(edgeKey)) assignments.set(edgeKey, {});
    return assignments.get(edgeKey);
  };

  // Pass 1: initial anchor assignment per side based on opposite node center
  for (const { nodeId, side, entries } of buckets.values()) {
    const node = byId.get(nodeId);
    const mode = String(node.docking || defaultMode || "spread").toLowerCase();
    const strategy = dockingStrategies.get(mode) || dockingStrategies.get("spread");
    const shape = getNodeShape(node.shape);
    const placed = strategy(node, side, entries);
    for (const item of placed) {
      const anchor = shape.anchor(node._box, side, item.offset);
      const target = ensure(item.entry.edgeKey);
      if (item.entry.end === "from") target.startAnchor = anchor;
      else target.endAnchor = anchor;
    }
  }

  // Pass 2: refine `spread` sides using actual opposite port coordinates to eliminate X-crossings
  for (const { nodeId, side, entries } of buckets.values()) {
    if (entries.length < 2) continue;
    const node = byId.get(nodeId);
    const mode = String(node.docking || defaultMode || "spread").toLowerCase();
    if (mode !== "spread") continue;
    const refined = entries.map((e) => {
      const a = assignments.get(e.edgeKey);
      const opp = e.end === "from" ? a?.endAnchor : a?.startAnchor;
      return opp ? { ...e, otherX: opp.x, otherY: opp.y } : e;
    });
    const strategy = dockingStrategies.get("spread");
    const shape = getNodeShape(node.shape);
    const placed = strategy(node, side, refined);
    for (const item of placed) {
      const anchor = shape.anchor(node._box, side, item.offset);
      const target = ensure(item.entry.edgeKey);
      if (item.entry.end === "from") target.startAnchor = anchor;
      else target.endAnchor = anchor;
    }
  }
  return assignments;
}

function sampleCubic(p0, c1, c2, p3, t) {
  const mt = 1 - t;
  const x = mt * mt * mt * p0.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * p3.x;
  const y = mt * mt * mt * p0.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * p3.y;
  return { x, y, t };
}

function samplePolyline(pts, t) {
  let total = 0;
  const lens = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    lens.push(len);
    total += len;
  }
  if (total <= 1e-6) return { x: pts[0].x, y: pts[0].y, t };
  let target = total * t;
  for (let i = 0; i < lens.length; i++) {
    if (target <= lens[i] || i === lens.length - 1) {
      const f = lens[i] > 1e-6 ? target / lens[i] : 0;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * f,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * f,
        t,
      };
    }
    target -= lens[i];
  }
  return { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y, t };
}

/**
 * Computes a routed SVG edge path (`curved`, `straight`, or `orthogonal`) with
 * optional precomputed port anchors, obstacle-avoiding bow, self-loop arc, parallel fanning,
 * and polyline sample points for label anti-overlap placement.
 */
export function routeEdgePath(sourceBox, targetBox, obstacles = [], parallelIndex = 0, parallelCount = 1, options = {}) {
  const src = normBox(sourceBox);
  const dst = normBox(targetBox);
  const pCount = Math.max(1, Number(parallelCount) || 1);
  const pIdx = Math.max(0, Number(parallelIndex) || 0);
  const lane = pIdx - (pCount - 1) * 0.5;
  const routing = String(options?.routing || "curved").toLowerCase();

  const isSelfLoop =
    sourceBox === targetBox ||
    (sourceBox?.id != null && targetBox?.id != null && sourceBox.id === targetBox.id) ||
    (Math.abs(src.x - dst.x) < 1e-3 && Math.abs(src.y - dst.y) < 1e-3 && Math.abs(src.w - dst.w) < 1e-3 && Math.abs(src.h - dst.h) < 1e-3);

  if (isSelfLoop) {
    const cx = src.x + src.w * 0.5 + lane * 24;
    const y0 = src.y;
    const spread = 14 + pIdx * 4;
    const archH = 38 + pIdx * 18;
    const x1 = cx - spread;
    const x2 = cx + spread;
    const c1x = x1 - 14;
    const c1y = y0 - archH;
    const c2x = x2 + 14;
    const c2y = y0 - archH;
    const samples = [0.25, 0.5, 0.75].map((t) => sampleCubic({ x: x1, y: y0 }, { x: c1x, y: c1y }, { x: c2x, y: c2y }, { x: x2, y: y0 - 2 }, t));
    return {
      d: `M ${fmt(x1)} ${fmt(y0)} C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(x2)} ${fmt(y0 - 2)}`,
      startX: x1,
      startY: y0,
      endX: x2,
      endY: y0 - 2,
      labelX: cx,
      labelY: y0 - archH * 0.78 - 6,
      samples,
      isSelfLoop: true,
      hasObstacle: false,
      routing: "curved",
    };
  }

  const sc = boxCenter(src);
  const dc = boxCenter(dst);
  const dx = dc.x - sc.x;
  const dy = dc.y - sc.y;
  const dist = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / dist;
  const ny = dx / dist;

  const { srcSide, dstSide } = chooseSides(src, dst);
  const portOffset = pCount > 1 ? lane * 0.14 : 0;
  const p1 = options?.startAnchor || getNodeShape(sourceBox?.shape).anchor(src, srcSide, portOffset);
  const p2 = options?.endAnchor || getNodeShape(targetBox?.shape).anchor(dst, dstSide, portOffset);

  if (routing === "straight") {
    const pts = [{ x: p1.x, y: p1.y }, { x: p2.x, y: p2.y }];
    const samples = [0.28, 0.38, 0.5, 0.62, 0.72].map((t) => samplePolyline(pts, t));
    return {
      d: `M ${fmt(p1.x)} ${fmt(p1.y)} L ${fmt(p2.x)} ${fmt(p2.y)}`,
      startX: p1.x,
      startY: p1.y,
      endX: p2.x,
      endY: p2.y,
      labelX: (p1.x + p2.x) * 0.5,
      labelY: (p1.y + p2.y) * 0.5,
      samples,
      isSelfLoop: false,
      hasObstacle: false,
      routing: "straight",
    };
  }

  if (routing === "orthogonal") {
    const horizontal = p1.side === "left" || p1.side === "right";
    const shift = pCount > 1 ? lane * 18 : 0;
    const pts = horizontal
      ? [
          { x: p1.x, y: p1.y },
          { x: (p1.x + p2.x) * 0.5 + shift, y: p1.y },
          { x: (p1.x + p2.x) * 0.5 + shift, y: p2.y },
          { x: p2.x, y: p2.y },
        ]
      : [
          { x: p1.x, y: p1.y },
          { x: p1.x, y: (p1.y + p2.y) * 0.5 + shift },
          { x: p2.x, y: (p1.y + p2.y) * 0.5 + shift },
          { x: p2.x, y: p2.y },
        ];
    const d = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${fmt(p.x)} ${fmt(p.y)}`).join(" ");
    const samples = [0.28, 0.38, 0.5, 0.62, 0.72].map((t) => samplePolyline(pts, t));
    const mid = samples[2];
    return {
      d,
      startX: p1.x,
      startY: p1.y,
      endX: p2.x,
      endY: p2.y,
      labelX: mid.x,
      labelY: mid.y,
      samples,
      isSelfLoop: false,
      hasObstacle: false,
      routing: "orthogonal",
    };
  }

  const padded = (Array.isArray(obstacles) ? obstacles : [])
    .map(normBox)
    .map((b) => ({ x: b.x - 10, y: b.y - 10, w: b.w + 20, h: b.h + 20 }));

  const hasSpreadAnchors =
    Boolean(options?.startAnchor && options?.endAnchor) &&
    (Math.abs(options.startAnchor.offset || 0) > 0.005 || Math.abs(options.endAnchor.offset || 0) > 0.005);

  const hasObstacle = padded.some((b) => segmentHitsBox(p1.x, p1.y, p2.x, p2.y, b));
  let bow = 0;
  if (hasObstacle) {
    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5;
    const mag = 68 + Math.min(54, dist * 0.08) + Math.abs(lane) * 28;
    const cPos = boxClearance(mx + nx * mag, my + ny * mag, padded);
    const cNeg = boxClearance(mx - nx * mag, my - ny * mag, padded);
    const sign = cNeg > cPos + 4 ? -1 : 1;
    bow = sign * mag;
  } else if (pCount > 1 && !hasSpreadAnchors) {
    bow = lane * 30;
  }

  const handle = Math.max(28, Math.min(115, dist * 0.28));
  const c1x = p1.x + p1.nx * handle + nx * bow * 0.72;
  const c1y = p1.y + p1.ny * handle + ny * bow * 0.72;
  const c2x = p2.x + p2.nx * handle + nx * bow * 0.72;
  const c2y = p2.y + p2.ny * handle + ny * bow * 0.72;
  const p0 = { x: p1.x, y: p1.y };
  const c1 = { x: c1x, y: c1y };
  const c2 = { x: c2x, y: c2y };
  const p3 = { x: p2.x, y: p2.y };
  const mid = sampleCubic(p0, c1, c2, p3, 0.5);
  const samples = [0.18, 0.28, 0.38, 0.5, 0.62, 0.72, 0.82].map((t) => sampleCubic(p0, c1, c2, p3, t));

  return {
    d: `M ${fmt(p1.x)} ${fmt(p1.y)} C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(p2.x)} ${fmt(p2.y)}`,
    startX: p1.x,
    startY: p1.y,
    endX: p2.x,
    endY: p2.y,
    labelX: mid.x,
    labelY: mid.y,
    samples,
    isSelfLoop: false,
    hasObstacle,
    routing: "curved",
  };
}

function pointToSegDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 <= 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function minDistToEdgeSamples(px, py, samples) {
  if (!samples || samples.length < 2) return Infinity;
  let best = Infinity;
  for (let i = 0; i < samples.length - 1; i++) {
    const d = pointToSegDist(px, py, samples[i].x, samples[i].y, samples[i + 1].x, samples[i + 1].y);
    if (d < best) best = d;
  }
  return best;
}

function rectsOverlapPad(a, b, pad = 4) {
  return (
    Math.min(a.x + a.w + pad, b.x + b.w + pad) > Math.max(a.x - pad, b.x - pad) &&
    Math.min(a.y + a.h + pad, b.y + b.h + pad) > Math.max(a.y - pad, b.y - pad)
  );
}

function buildAdjacency(nodes, edges) {
  const ids = new Set(nodes.map((n) => String(n.id)));
  const outMap = new Map();
  const inMap = new Map();
  const undirMap = new Map();
  for (const id of ids) {
    outMap.set(id, []);
    inMap.set(id, []);
    undirMap.set(id, []);
  }
  for (const e of edges) {
    const f = String(e.from);
    const t = String(e.to);
    if (!ids.has(f) || !ids.has(t) || f === t) continue;
    outMap.get(f).push(t);
    inMap.get(t).push(f);
    undirMap.get(f).push(t);
    undirMap.get(t).push(f);
  }
  return { ids, outMap, inMap, undirMap };
}

function parseCoord(val) {
  if (val === null || val === undefined || val === "") return NaN;
  const num = Number(val);
  return Number.isFinite(num) ? num : NaN;
}

function normalizeNode(n, i) {
  return {
    ...n,
    id: String(n.id ?? i),
    label: n.label == null ? String(n.id ?? i) : String(n.label),
    subtitle: n.subtitle == null ? null : String(n.subtitle),
    group: n.group == null ? null : String(n.group),
    status: normalizeTone(n.status || "info"),
    shape: String(n.shape || "rect").trim().toLowerCase(),
    width: Math.max(76, Number(n.width) || DEFAULT_W),
    height: Math.max(34, Number(n.height) || DEFAULT_H),
    x: parseCoord(n.x),
    y: parseCoord(n.y),
    pinned: Boolean(n.pinned),
  };
}

/**
 * Computes node positions for one of five layouts:
 * `"layered"`, `"radial"`, `"grouped"`, `"circular"`, or `"elastic"`.
 * Respects `pinned` nodes with finite `(x, y)` coordinates.
 */
export function computeLayout(rawNodes = [], rawEdges = [], rawRegions = [], kind = "layered") {
  const nodes = rawNodes.map(normalizeNode);
  const edges = Array.isArray(rawEdges) ? rawEdges : [];
  const regions = Array.isArray(rawRegions) ? rawRegions : [];
  const mode = String(kind || "layered").toLowerCase();
  const positions = {};

  if (nodes.length === 0) {
    return { nodes: [], positions, width: 400, height: 240 };
  }

  const { outMap, inMap, undirMap } = buildAdjacency(nodes, edges);

  const assignGroupMap = () => {
    const map = new Map();
    for (const r of regions) {
      for (const nid of r.nodeIds || []) {
        const key = String(nid);
        if (!map.has(key)) map.set(key, String(r.id));
      }
    }
    for (const n of nodes) {
      if (!map.has(n.id)) map.set(n.id, n.group || "default");
    }
    return map;
  };

  if (mode === "layered") {
    // Topological/BFS layering left-to-right (cycle safe)
    const layer = new Map();
    const roots = nodes.filter((n) => (inMap.get(n.id)?.length || 0) === 0);
    const queue = (roots.length ? roots : [nodes[0]]).map((n) => n.id);
    for (const id of queue) layer.set(id, 0);

    const visits = new Map();
    const maxVisits = nodes.length * 4 + 8;
    let head = 0;
    while (head < queue.length) {
      const u = queue[head++];
      const lu = layer.get(u) ?? 0;
      for (const v of outMap.get(u) || []) {
        const count = (visits.get(v) || 0) + 1;
        if (count > maxVisits) continue;
        visits.set(v, count);
        if (!layer.has(v) || layer.get(v) < lu + 1) {
          if (lu + 1 < nodes.length) {
            layer.set(v, lu + 1);
            queue.push(v);
          }
        }
      }
    }
    for (const n of nodes) {
      if (!layer.has(n.id)) layer.set(n.id, 0);
    }

    const columns = new Map();
    for (const n of nodes) {
      const col = layer.get(n.id);
      if (!columns.has(col)) columns.set(col, []);
      columns.get(col).push(n);
    }
    const sortedCols = [...columns.keys()].sort((a, b) => a - b);

    // One barycenter ordering pass for fewer crossings
    const orderIndex = new Map();
    for (const col of sortedCols) {
      const list = columns.get(col);
      if (col > 0) {
        list.sort((a, b) => {
          const avg = (id) => {
            const preds = (inMap.get(id) || []).filter((p) => orderIndex.has(p));
            if (!preds.length) return 0;
            return preds.reduce((s, p) => s + orderIndex.get(p), 0) / preds.length;
          };
          return avg(a.id) - avg(b.id) || a.id.localeCompare(b.id);
        });
      }
      list.forEach((n, idx) => orderIndex.set(n.id, idx));
    }

    const maxRows = Math.max(1, ...sortedCols.map((c) => columns.get(c).length));
    const colGap = 96;
    const rowGap = 44;
    let curX = 60;
    for (const col of sortedCols) {
      const list = columns.get(col);
      const colW = Math.max(...list.map((n) => n.width));
      const totalH = list.reduce((s, n) => s + n.height, 0) + (list.length - 1) * rowGap;
      const maxTotalH = maxRows * DEFAULT_H + (maxRows - 1) * rowGap;
      let curY = 60 + Math.max(0, (maxTotalH - totalH) * 0.5);
      for (const n of list) {
        positions[n.id] = { x: curX + (colW - n.width) * 0.5, y: curY };
        curY += n.height + rowGap;
      }
      curX += colW + colGap;
    }
  } else if (mode === "radial") {
    // Pick root: lowest in-degree, highest out-degree tie-breaker
    const root = nodes
      .slice()
      .sort(
        (a, b) =>
          (inMap.get(a.id)?.length || 0) - (inMap.get(b.id)?.length || 0) ||
          (outMap.get(b.id)?.length || 0) - (outMap.get(a.id)?.length || 0),
      )[0];

    const dist = new Map([[root.id, 0]]);
    const queue = [root.id];
    let head = 0;
    while (head < queue.length) {
      const u = queue[head++];
      const du = dist.get(u);
      for (const v of undirMap.get(u) || []) {
        if (!dist.has(v)) {
          dist.set(v, du + 1);
          queue.push(v);
        }
      }
    }
    const maxReach = Math.max(0, ...dist.values());
    for (const n of nodes) {
      if (!dist.has(n.id)) dist.set(n.id, maxReach + 1);
    }

    const rings = new Map();
    for (const n of nodes) {
      const r = dist.get(n.id);
      if (!rings.has(r)) rings.set(r, []);
      rings.get(r).push(n);
    }
    const ringKeys = [...rings.keys()].sort((a, b) => a - b);
    const maxRing = ringKeys[ringKeys.length - 1] || 0;
    const ringStep = 175;
    const center = maxRing * ringStep + 140;
    for (const rk of ringKeys) {
      const list = rings.get(rk);
      if (rk === 0 && list.length === 1) {
        const n = list[0];
        positions[n.id] = { x: center - n.width * 0.5, y: center - n.height * 0.5 };
        continue;
      }
      const radius = Math.max(rk * ringStep, (list.length * 175) / (Math.PI * 2));
      for (let i = 0; i < list.length; i++) {
        const angle = (Math.PI * 2 * i) / list.length - Math.PI * 0.5;
        const n = list[i];
        positions[n.id] = {
          x: center + Math.cos(angle) * radius - n.width * 0.5,
          y: center + Math.sin(angle) * radius - n.height * 0.5,
        };
      }
    }
  } else if (mode === "grouped") {
    const groupMap = assignGroupMap();
    const buckets = new Map();
    for (const n of nodes) {
      const g = groupMap.get(n.id);
      if (!buckets.has(g)) buckets.set(g, []);
      buckets.get(g).push(n);
    }
    const groupKeys = [...buckets.keys()];
    const macroCols = Math.max(1, Math.ceil(Math.sqrt(groupKeys.length)));
    const macroGapX = 110;
    const macroGapY = 110;
    const cellGapX = 34;
    const cellGapY = 34;

    const clusterDims = groupKeys.map((gk) => {
      const list = buckets.get(gk);
      const cols = Math.max(1, Math.ceil(Math.sqrt(list.length)));
      const rows = Math.ceil(list.length / cols);
      const maxW = Math.max(...list.map((n) => n.width));
      const maxH = Math.max(...list.map((n) => n.height));
      return {
        gk,
        list,
        cols,
        maxW,
        maxH,
        w: cols * maxW + (cols - 1) * cellGapX,
        h: rows * maxH + (rows - 1) * cellGapY,
      };
    });

    const colWidths = new Array(macroCols).fill(0);
    const rowCount = Math.ceil(clusterDims.length / macroCols);
    const rowHeights = new Array(rowCount).fill(0);
    clusterDims.forEach((c, idx) => {
      const mc = idx % macroCols;
      const mr = Math.floor(idx / macroCols);
      colWidths[mc] = Math.max(colWidths[mc], c.w);
      rowHeights[mr] = Math.max(rowHeights[mr], c.h);
    });

    const colX = [70];
    for (let c = 1; c < macroCols; c++) colX.push(colX[c - 1] + colWidths[c - 1] + macroGapX);
    const rowY = [80];
    for (let r = 1; r < rowCount; r++) rowY.push(rowY[r - 1] + rowHeights[r - 1] + macroGapY);

    clusterDims.forEach((c, idx) => {
      const mc = idx % macroCols;
      const mr = Math.floor(idx / macroCols);
      const ox = colX[mc];
      const oy = rowY[mr];
      c.list.forEach((n, i) => {
        const nc = i % c.cols;
        const nr = Math.floor(i / c.cols);
        positions[n.id] = {
          x: ox + nc * (c.maxW + cellGapX),
          y: oy + nr * (c.maxH + cellGapY),
        };
      });
    });
  } else if (mode === "circular") {
    const groupMap = assignGroupMap();
    const ordered = nodes
      .slice()
      .sort((a, b) => String(groupMap.get(a.id)).localeCompare(String(groupMap.get(b.id))) || a.id.localeCompare(b.id));
    const n = ordered.length;
    const radius = n === 1 ? 0 : Math.max(150, (n * 185) / (Math.PI * 2));
    const cx = radius + 140;
    const cy = radius + 100;
    ordered.forEach((node, i) => {
      const angle = (Math.PI * 2 * i) / Math.max(1, n) - Math.PI * 0.5;
      positions[node.id] = {
        x: cx + Math.cos(angle) * radius - node.width * 0.5,
        y: cy + Math.sin(angle) * radius - node.height * 0.5,
      };
    });
  } else {
    // "elastic" — deterministic center-based spring + box-aware repulsion + overlap resolution
    const seed = computeLayout(nodes, edges, regions, "layered").positions;
    const pos = nodes.map((n, i) => {
      const usePinned = n.pinned && Number.isFinite(n.x) && Number.isFinite(n.y);
      const jitterX = ((i % 3) - 1) * 8;
      const jitterY = (((i * 5) % 3) - 1) * 10;
      const base = seed[n.id] || { x: 80 + i * 200, y: 80 + (i % 3) * 90 };
      return {
        id: n.id,
        x: usePinned ? n.x : base.x + jitterX,
        y: usePinned ? n.y : base.y + jitterY,
        w: n.width,
        h: n.height,
        pinned: usePinned,
      };
    });
    const idxById = new Map(pos.map((p, i) => [p.id, i]));
    const groupMap = assignGroupMap();
    const kRepel = 85000;
    const idealLen = 235;
    const iterations = 110;

    for (let iter = 0; iter < iterations; iter++) {
      const fx = new Float64Array(pos.length);
      const fy = new Float64Array(pos.length);
      const damping = 0.8 * (1 - iter / (iterations * 1.25));

      // Pairwise center-to-center repulsion with box clearance awareness
      for (let i = 0; i < pos.length; i++) {
        for (let j = i + 1; j < pos.length; j++) {
          const cix = pos[i].x + pos[i].w * 0.5;
          const ciy = pos[i].y + pos[i].h * 0.5;
          const cjx = pos[j].x + pos[j].w * 0.5;
          const cjy = pos[j].y + pos[j].h * 0.5;
          let dx = cjx - cix;
          let dy = cjy - ciy;
          if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
            dx = (j - i) * 7 + 3;
            dy = ((i + j) % 2 === 0 ? 1 : -1) * 5;
          }
          const d2 = Math.max(900, dx * dx + dy * dy);
          const d = Math.sqrt(d2);
          const f = kRepel / d2;
          const ux = (dx / d) * f;
          const uy = (dy / d) * f;
          fx[i] -= ux;
          fy[i] -= uy;
          fx[j] += ux;
          fy[j] += uy;

          // Strong separating push whenever card bounding boxes come too close
          const sepX = (pos[i].w + pos[j].w) * 0.5 + 56;
          const sepY = (pos[i].h + pos[j].h) * 0.5 + 44;
          const ox = sepX - Math.abs(dx);
          const oy = sepY - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            const sx = dx >= 0 ? 1 : -1;
            const sy = dy >= 0 ? 1 : -1;
            if (ox < oy) {
              const push = ox * 0.55;
              fx[i] -= sx * push;
              fx[j] += sx * push;
            } else {
              const push = oy * 0.55;
              fy[i] -= sy * push;
              fy[j] += sy * push;
            }
          }
        }
      }

      // Edge springs
      for (const e of edges) {
        const ai = idxById.get(String(e.from));
        const bi = idxById.get(String(e.to));
        if (ai == null || bi == null || ai === bi) continue;
        const cax = pos[ai].x + pos[ai].w * 0.5;
        const cay = pos[ai].y + pos[ai].h * 0.5;
        const cbx = pos[bi].x + pos[bi].w * 0.5;
        const cby = pos[bi].y + pos[bi].h * 0.5;
        const dx = cbx - cax;
        const dy = cby - cay;
        const d = Math.max(1, Math.hypot(dx, dy));
        const weight = Math.max(0.5, Number(e.weight) || 1);
        const f = ((d - idealLen) * 0.05) * Math.min(2, weight);
        const ux = (dx / d) * f;
        const uy = (dy / d) * f;
        fx[ai] += ux;
        fy[ai] += uy;
        fx[bi] -= ux;
        fy[bi] -= uy;
      }

      // Gentle region/group cohesion
      const centroids = new Map();
      for (const p of pos) {
        const g = groupMap.get(p.id);
        const entry = centroids.get(g) || { sx: 0, sy: 0, n: 0 };
        entry.sx += p.x + p.w * 0.5;
        entry.sy += p.y + p.h * 0.5;
        entry.n += 1;
        centroids.set(g, entry);
      }
      for (let i = 0; i < pos.length; i++) {
        const g = groupMap.get(pos[i].id);
        const c = centroids.get(g);
        if (c && c.n > 1) {
          fx[i] += (c.sx / c.n - (pos[i].x + pos[i].w * 0.5)) * 0.02;
          fy[i] += (c.sy / c.n - (pos[i].y + pos[i].h * 0.5)) * 0.02;
        }
      }

      for (let i = 0; i < pos.length; i++) {
        if (pos[i].pinned) continue;
        const maxStep = 32;
        pos[i].x += Math.max(-maxStep, Math.min(maxStep, fx[i] * damping));
        pos[i].y += Math.max(-maxStep, Math.min(maxStep, fy[i] * damping));
      }
    }

    // Hard AABB overlap resolution (guarantees 0 overlapping cards)
    const padX = 44;
    const padY = 34;
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (let i = 0; i < pos.length; i++) {
        for (let j = i + 1; j < pos.length; j++) {
          const a = pos[i];
          const b = pos[j];
          const cax = a.x + a.w * 0.5;
          const cay = a.y + a.h * 0.5;
          const cbx = b.x + b.w * 0.5;
          const cby = b.y + b.h * 0.5;
          const dx = cbx - cax;
          const dy = cby - cay;
          const reqX = (a.w + b.w) * 0.5 + padX;
          const reqY = (a.h + b.h) * 0.5 + padY;
          const ox = reqX - Math.abs(dx);
          const oy = reqY - Math.abs(dy);
          if (ox > 0 && oy > 0) {
            moved = true;
            const pushX = ox * 0.52 * (dx >= 0 ? 1 : -1);
            const pushY = oy * 0.52 * (dy >= 0 ? 1 : -1);
            if (ox <= oy) {
              if (!a.pinned && !b.pinned) { a.x -= pushX; b.x += pushX; }
              else if (!a.pinned) { a.x -= pushX * 2; }
              else if (!b.pinned) { b.x += pushX * 2; }
            } else {
              if (!a.pinned && !b.pinned) { a.y -= pushY; b.y += pushY; }
              else if (!a.pinned) { a.y -= pushY * 2; }
              else if (!b.pinned) { b.y += pushY * 2; }
            }
          }
        }
      }
      if (!moved) break;
    }

    // Shift non-pinned graph into positive coordinates if nothing is pinned
    const anyPinned = pos.some((p) => p.pinned);
    let minX = 0;
    let minY = 0;
    if (!anyPinned) {
      minX = Math.min(...pos.map((p) => p.x)) - 70;
      minY = Math.min(...pos.map((p) => p.y)) - 80;
    }
    for (const p of pos) {
      positions[p.id] = { x: p.x - minX, y: p.y - minY };
    }
  }

  // Respect pinned nodes across all layout modes
  for (const n of nodes) {
    if (n.pinned && Number.isFinite(n.x) && Number.isFinite(n.y)) {
      positions[n.id] = { x: n.x, y: n.y };
    }
  }

  let maxX = 400;
  let maxY = 240;
  const outNodes = nodes.map((n) => {
    const p = positions[n.id] || { x: 60, y: 60 };
    maxX = Math.max(maxX, p.x + n.width + 70);
    maxY = Math.max(maxY, p.y + n.height + 70);
    return { ...n, x: p.x, y: p.y };
  });

  return { nodes: outNodes, positions, width: Math.ceil(maxX), height: Math.ceil(maxY) };
}

function el(doc, tag, attrs = {}) {
  const node = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v != null) node.setAttribute(k, String(v));
  }
  return node;
}

function clipText(text, maxChars) {
  const s = String(text ?? "");
  return s.length > maxChars ? `${s.slice(0, Math.max(1, maxChars - 1))}…` : s;
}

function readTokenMap(target) {
  const defaults = {
    "--na-bg-canvas": "#fdfbf7",
    "--na-bg-surface": "#f5f2eb",
    "--na-bg-surface-alt": "#efeadd",
    "--na-bg-row-selected": "rgba(225,143,47,0.30)",
    "--na-fg": "#4a3b2c",
    "--na-fg-muted": "#7c6b5b",
    "--na-border": "#ddd2b9",
    "--na-border-light": "#e8e2d2",
    "--na-accent-solid": "#d9821f",
    "--na-accent-hover": "#c06e14",
    "--na-accent-bg-subtle": "#fff2dc",
    "--na-accent-border-subtle": "#f2cf94",
    "--na-info-solid": "#2563eb",
    "--na-info-bg-subtle": "#eff6ff",
    "--na-info-border-subtle": "#bfdbfe",
    "--na-info-fg": "#1d4ed8",
    "--na-success-solid": "#2e9e5b",
    "--na-success-bg-subtle": "#eaf6ee",
    "--na-success-border-subtle": "#b8e1c5",
    "--na-success-fg": "#1f7a44",
    "--na-warning-solid": "#c8841f",
    "--na-warning-bg-subtle": "#fdf4e7",
    "--na-warning-border-subtle": "#f0d09f",
    "--na-warning-fg": "#9a5b08",
    "--na-danger-solid": "#c0392b",
    "--na-danger-bg-subtle": "#fae9e8",
    "--na-danger-border-subtle": "#ebc1be",
    "--na-danger-fg": "#a93226",
    "--na-neutral-solid": "#7c6b5b",
    "--na-neutral-bg-subtle": "#efeadd",
    "--na-neutral-border-subtle": "#ddd2b9",
    "--na-neutral-fg": "#5c4a37",
    "--na-active-font": 'system-ui, "Segoe UI", sans-serif',
    "--na-font-mono": 'ui-monospace, Consolas, monospace',
  };
  if (typeof globalThis.getComputedStyle !== "function" || !target) return defaults;
  const s = globalThis.getComputedStyle(target);
  const out = {};
  for (const [k, fb] of Object.entries(defaults)) {
    out[k] = s.getPropertyValue(k).trim() || fb;
  }
  return out;
}

const LAYOUT_BUTTONS = [
  { kind: "layered", key: "na.graph.layout.layered", label: "Layered", tipKey: "na.graph.layout.layered.tip", icon: "ti-columns", tip: "Hierarchy left-to-right" },
  { kind: "radial", key: "na.graph.layout.radial", label: "Radial", tipKey: "na.graph.layout.radial.tip", icon: "ti-target", tip: "Concentric rings from root node" },
  { kind: "grouped", key: "na.graph.layout.grouped", label: "Grouped", tipKey: "na.graph.layout.grouped.tip", icon: "ti-apps", tip: "Clusters by groups and regions" },
  { kind: "circular", key: "na.graph.layout.circular", label: "Circular", tipKey: "na.graph.layout.circular.tip", icon: "ti-world", tip: "Evenly spaced on a circle" },
  { kind: "elastic", key: "na.graph.layout.elastic", label: "Elastic", tipKey: "na.graph.layout.elastic.tip", icon: "ti-wand", tip: "Force layout with overlap resolution" },
];

const DOCKING_BUTTONS = [
  { mode: "spread", key: "na.graph.docking.spread", label: "Spread", tipKey: "na.graph.docking.spread.tip", tip: "Distribute edges evenly along side" },
  { mode: "by-type", key: "na.graph.docking.byType", label: "By type", tipKey: "na.graph.docking.byType.tip", tip: "Group ports by type / status" },
  { mode: "center", key: "na.graph.docking.center", label: "Center", tipKey: "na.graph.docking.center.tip", tip: "Anchor at side center" },
];

const ROUTING_BUTTONS = [
  { mode: "curved", key: "na.graph.routing.curved", label: "Curved", tipKey: "na.graph.routing.curved.tip", tip: "Smooth Bezier curves" },
  { mode: "straight", key: "na.graph.routing.straight", label: "Straight", tipKey: "na.graph.routing.straight.tip", tip: "Straight segments" },
  { mode: "orthogonal", key: "na.graph.routing.orthogonal", label: "Ortho", tipKey: "na.graph.routing.orthogonal.tip", tip: "Orthogonal polylines" },
];

const LABEL_STYLE_BUTTONS = [
  { mode: "glass", key: "na.graph.labelStyle.glass", label: "Glass", tipKey: "na.graph.labelStyle.glass.tip", tip: "Translucent glass label" },
  { mode: "solid", key: "na.graph.labelStyle.solid", label: "Solid", tipKey: "na.graph.labelStyle.solid.tip", tip: "Opaque label badge" },
  { mode: "minimal", key: "na.graph.labelStyle.minimal", label: "Text", tipKey: "na.graph.labelStyle.minimal.tip", tip: "Borderless halo text" },
];

const STROKE_BUTTONS = [
  { mode: "soft", key: "na.graph.stroke.soft", label: "Soft", tipKey: "na.graph.stroke.soft.tip", tip: "Smooth thickness compensation while zooming" },
  { mode: "fixed", key: "na.graph.stroke.fixed", label: "Fixed", tipKey: "na.graph.stroke.fixed.tip", tip: "Constant screen thickness at any zoom" },
  { mode: "zoom", key: "na.graph.stroke.zoom", label: "Zoom", tipKey: "na.graph.stroke.zoom.tip", tip: "Proportional scaling with canvas" },
];

/**
 * Mounts an interactive SVG graph with Chaikin regions, draggable Crown Pills,
 * pluggable docking strategies, 5-layer render order, label/pill anti-overlap,
 * custom renderers registry, explicit layout saving, and SVG/PNG export.
 */
export function mountGraph(container, options = {}) {
  const doc = container?.ownerDocument ?? globalThis.document;
  if (!container || !doc || (typeof container.isConnected === "boolean" && !container.isConnected)) {
    return {
      setData() {},
      setLayout() {},
      setDockingMode() {},
      setEdgeRouting() {},
      setLabelStyle() {},
      setStrokeScale() {},
      setFocusStyle() {},
      saveLayout() { return null; },
      resetSavedLayout() {},
      exportLayoutSnapshot() { return null; },
      applyLayoutSnapshot() {},
      fitToView() {},
      zoomBy() {},
      selectNode() {},
      selectEdge() {},
      setSelection() {},
      use() { return () => {}; },
      exportSvg() { return ""; },
      async exportPng() { return null; },
      dispose() {},
    };
  }

  const uid = createNaId("na-gv");
  syncLocaleFromDocument();
  const storageKey = options.storageKey ? `na.gv.${String(options.storageKey).trim()}` : null;
  const onNodeSelectCb = typeof options.onNodeSelect === "function" ? options.onNodeSelect : null;
  const onEdgeSelectCb = typeof options.onEdgeSelect === "function" ? options.onEdgeSelect : null;
  const onRegionSelectCb = typeof options.onRegionSelect === "function" ? options.onRegionSelect : null;
  const onSelectionChangeCb = typeof options.onSelectionChange === "function" ? options.onSelectionChange : null;
  const onFocusChangeCb = typeof options.onFocusChange === "function" ? options.onFocusChange : null;
  const onNodeMoveCb = typeof options.onNodeMove === "function" ? options.onNodeMove : null;
  const onLayoutChangeCb = typeof options.onLayoutChange === "function" ? options.onLayoutChange : null;
  const onLayoutSaveCb = typeof options.onLayoutSave === "function" ? options.onLayoutSave : null;

  const state = {
    nodes: [],
    edges: [],
    regions: [],
    layout: String(options.layout || "layered").toLowerCase(),
    dockingMode: String(options.dockingMode || "spread").toLowerCase(),
    edgeRouting: String(options.edgeRouting || "curved").toLowerCase(),
    labelStyle: String(options.labelStyle || "glass").toLowerCase(),
    strokeScale: String(options.strokeScale || "soft").toLowerCase(),
    focusStyle: String(options.focusStyle || "border").toLowerCase(),
    dirty: false,
    zoom: 1,
    panX: 24,
    panY: 24,
    selectedNodeId: null,
    selectedNodeIds: new Set(),
    selectedEdgeIds: new Set(),
    selectedRegionId: null,
    focusedItem: null,
    disposers: [],
  };

  const hooks = {
    onRender: [],
    onSelection: [],
    beforeNodeDrag: [],
    onNodeDragMove: [],
    onNodeDragEnd: [],
    onNodeClick: [],
    onEdgeClick: [],
    onCanvasPointerDown: [],
  };
  const pluginDisposers = new Set();

  function runHook(name, payload) {
    const list = hooks[name];
    if (!list || list.length === 0) return false;
    let handled = false;
    for (const fn of list) {
      if (fn(payload) === true) handled = true;
    }
    return handled;
  }

  function readSavedSnapshot() {
    if (!storageKey) return null;
    try {
      const raw = globalThis.localStorage?.getItem(storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  function buildSnapshot() {
    return {
      version: 1,
      layout: state.layout,
      dockingMode: state.dockingMode,
      edgeRouting: state.edgeRouting,
      labelStyle: state.labelStyle,
      nodes: state.nodes.map((n) => ({ id: n.id, x: Math.round(n.x * 100) / 100, y: Math.round(n.y * 100) / 100, pinned: true })),
    };
  }

  // Build root + toolbar
  const root = doc.createElement("div");
  root.className = `na-gv na-gv-focus-${state.focusStyle}`;
  root.id = uid;
  root.tabIndex = -1;

  const layoutBtns = new Map();
  const dockingBtns = new Map();
  const routingBtns = new Map();
  const labelBtns = new Map();
  const strokeBtns = new Map();
  let saveBtn = null;

  function buildSeg(defs, map, ariaLabel, onPick) {
    const seg = doc.createElement("div");
    seg.className = "na-gv-seg";
    seg.setAttribute("role", "group");
    seg.setAttribute("aria-label", ariaLabel);
    for (const def of defs) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "na-gv-seg-btn";
      btn.setAttribute("data-tooltip", t(def.tipKey, def.tip || def.label));
      btn.setAttribute("aria-label", t(def.key, def.label));
      if (def.icon) {
        const icon = doc.createElement("i");
        icon.className = `ti ${def.icon}`;
        icon.setAttribute("aria-hidden", "true");
        btn.appendChild(icon);
      }
      const txt = doc.createElement("span");
      txt.textContent = t(def.key, def.label);
      btn.appendChild(txt);
      btn.addEventListener("click", () => onPick(def.mode || def.kind));
      seg.appendChild(btn);
      map.set(def.mode || def.kind, btn);
    }
    return seg;
  }

  const fieldLabels = [];
  function buildField(key, fallback, seg) {
    const wrap = doc.createElement("div");
    wrap.className = "na-gv-field";
    const lbl = doc.createElement("span");
    lbl.className = "na-gv-field-label";
    lbl.textContent = t(key, fallback);
    fieldLabels.push({ el: lbl, key, fallback });
    wrap.append(lbl, seg);
    return wrap;
  }

  let resetBtn = null;
  let fitBtn = null;
  let svgBtn = null;
  let pngBtn = null;
  if (options.showToolbar !== false) {
    const toolbar = doc.createElement("div");
    toolbar.className = "na-gv-toolbar";

    const leftGroup = doc.createElement("div");
    leftGroup.className = "na-gv-toolbar-group na-gv-toolbar-settings";
    leftGroup.appendChild(buildField("na.graph.fld.view", "View", buildSeg(LAYOUT_BUTTONS, layoutBtns, "Layout", (k) => setLayout(k, true))));
    leftGroup.appendChild(buildField("na.graph.fld.ports", "Ports", buildSeg(DOCKING_BUTTONS, dockingBtns, "Docking", (m) => setDockingMode(m))));
    leftGroup.appendChild(buildField("na.graph.fld.lines", "Lines", buildSeg(ROUTING_BUTTONS, routingBtns, "Routing", (m) => setEdgeRouting(m))));
    leftGroup.appendChild(buildField("na.graph.fld.labels", "Labels", buildSeg(LABEL_STYLE_BUTTONS, labelBtns, "Labels", (m) => setLabelStyle(m))));
    leftGroup.appendChild(buildField("na.graph.fld.stroke", "Stroke", buildSeg(STROKE_BUTTONS, strokeBtns, "Stroke", (m) => setStrokeScale(m))));

    const rightGroup = doc.createElement("div");
    rightGroup.className = "na-gv-toolbar-group na-gv-toolbar-actions";

    const makeAction = (iconClass, label, onClick, text = "", tip = "") => {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "na-gv-btn";
      btn.setAttribute("aria-label", label);
      btn.setAttribute("data-tooltip", tip || label);
      const icon = doc.createElement("i");
      icon.className = `ti ${iconClass}`;
      icon.setAttribute("aria-hidden", "true");
      btn.appendChild(icon);
      if (text) {
        const sp = doc.createElement("span");
        sp.textContent = text;
        btn.appendChild(sp);
      }
      btn.addEventListener("click", onClick);
      return btn;
    };

    saveBtn = makeAction("ti-device-floppy", t("na.graph.save", "Save layout"), () => saveLayout(), t("na.graph.saveShort", "Save"), t("na.graph.saveTip", "Save node coordinates and modes to storage"));
    resetBtn = makeAction("ti-restore", t("na.graph.reset", "Reset saved layout"), () => resetSavedLayout());
    fitBtn = makeAction("ti-maximize", t("na.graph.fit", "Fit graph to view"), () => fitToView());
    svgBtn = makeAction("ti-download", t("na.graph.exportSvg", "Export SVG with theme colors"), () => triggerDownload(exportSvg(), "graph.svg", "image/svg+xml"));
    pngBtn = makeAction("ti-database-export", t("na.graph.exportPng", "Export PNG at 2x"), async () => {
      const url = await exportPng(2);
      if (url) triggerDownloadUrl(url, "graph.png");
    });
    rightGroup.append(saveBtn, resetBtn, fitBtn, svgBtn, pngBtn);

    toolbar.appendChild(leftGroup);
    toolbar.appendChild(rightGroup);
    root.appendChild(toolbar);
  }

  const stage = doc.createElement("div");
  stage.className = "na-gv-stage";
  stage.setAttribute("data-na-zoom-surface", "graph");

  const svg = el(doc, "svg", {
    class: "na-gv-svg",
    role: "img",
    "aria-label": options.title ? String(options.title) : "Interactive graph",
  });

  const defs = el(doc, "defs");
  for (const tone of TONES) {
    const marker = el(doc, "marker", {
      id: `${uid}-arrow-${tone}`,
      viewBox: "0 0 10 10",
      refX: "8.5",
      refY: "5",
      markerWidth: "8",
      markerHeight: "8",
      markerUnits: "userSpaceOnUse",
      orient: "auto-start-reverse",
    });
    const path = el(doc, "path", {
      d: "M 0 1 L 9.5 5 L 0 9 L 2.2 5 z",
      class: `na-gv-tone-${tone}`,
      fill: `var(--na-${tone}-solid, #7c6b5b)`,
    });
    marker.appendChild(path);
    defs.appendChild(marker);
  }
  svg.appendChild(defs);

  // Strict 6-layer z-order: regions -> edges -> nodes -> edge labels -> region crown pills -> plugin overlay
  const camera = el(doc, "g", { class: "na-gv-camera" });
  const regionsLayer = el(doc, "g", { class: "na-gv-regions-layer" });
  const edgesLayer = el(doc, "g", { class: "na-gv-edges-layer" });
  const nodesLayer = el(doc, "g", { class: "na-gv-nodes-layer" });
  const labelsLayer = el(doc, "g", { class: "na-gv-labels-layer" });
  const pillsLayer = el(doc, "g", { class: "na-gv-pills-layer" });
  const overlayLayer = el(doc, "g", { class: "na-gv-overlay" });
  camera.append(regionsLayer, edgesLayer, nodesLayer, labelsLayer, pillsLayer, overlayLayer);
  svg.appendChild(camera);

  stage.appendChild(svg);
  root.appendChild(stage);
  container.innerHTML = "";
  container.appendChild(root);

  const nodeEls = new Map();
  const edgeEls = [];
  const regionEls = new Map();

  function syncToolbarState() {
    for (const [k, btn] of layoutBtns) btn.classList.toggle("is-active", k === state.layout);
    for (const [k, btn] of dockingBtns) btn.classList.toggle("is-active", k === state.dockingMode);
    for (const [k, btn] of routingBtns) btn.classList.toggle("is-active", k === state.edgeRouting);
    for (const [k, btn] of labelBtns) btn.classList.toggle("is-active", k === state.labelStyle);
    for (const [k, btn] of strokeBtns) btn.classList.toggle("is-active", k === state.strokeScale);
    if (saveBtn) saveBtn.classList.toggle("is-dirty", state.dirty);
  }

  function applyCamera() {
    camera.setAttribute("transform", `translate(${fmt(state.panX)}, ${fmt(state.panY)}) scale(${fmt(state.zoom)})`);
    const k =
      state.strokeScale === "fixed" ? 1 / state.zoom
      : state.strokeScale === "soft" ? 1 / Math.sqrt(state.zoom)
      : 1;
    camera.style.setProperty("--na-gv-stroke-k", String(Math.round(k * 1000) / 1000));
    const hitK = Math.min(2.2, Math.max(1, 1 / Math.sqrt(state.zoom)));
    camera.style.setProperty("--na-gv-hit-k", String(Math.round(hitK * 1000) / 1000));
  }

  function clientToModel(clientX, clientY) {
    const r = svg.getBoundingClientRect();
    return {
      x: (clientX - r.left - state.panX) / state.zoom,
      y: (clientY - r.top - state.panY) / state.zoom,
    };
  }

  function setFocusStyle(style) {
    const next = String(style || "border").trim().toLowerCase();
    for (const cls of [...root.classList]) {
      if (cls.startsWith("na-gv-focus-")) root.classList.remove(cls);
    }
    state.focusStyle = next || "border";
    root.classList.add(`na-gv-focus-${state.focusStyle}`);
  }

  function setDockingMode(mode) {
    const m = String(mode || "spread").toLowerCase();
    state.dockingMode = ["spread", "by-type", "center", "ports"].includes(m) || dockingStrategies.has(m) ? m : "spread";
    state.dirty = true;
    syncToolbarState();
    updateEdgesGeometry();
  }

  function setEdgeRouting(mode) {
    const m = String(mode || "curved").toLowerCase();
    state.edgeRouting = ["curved", "straight", "orthogonal"].includes(m) ? m : "curved";
    state.dirty = true;
    syncToolbarState();
    updateEdgesGeometry();
  }

  function setLabelStyle(mode) {
    const m = String(mode || "glass").toLowerCase();
    state.labelStyle = ["glass", "solid", "minimal"].includes(m) ? m : "glass";
    state.dirty = true;
    for (const entry of edgeEls) {
      if (!entry.labelGroup) continue;
      const eff = String(entry.edge.labelStyle || state.labelStyle).toLowerCase();
      entry.labelGroup.classList.remove("na-gv-label-glass", "na-gv-label-solid", "na-gv-label-minimal");
      entry.labelGroup.classList.add(`na-gv-label-${eff}`);
    }
    syncToolbarState();
  }

  function setStrokeScale(mode) {
    const m = String(mode || "soft").toLowerCase();
    state.strokeScale = ["soft", "fixed", "zoom"].includes(m) ? m : "soft";
    syncToolbarState();
    applyCamera();
  }

  function zoomAt(screenX, screenY, factor) {
    const next = clampZoom(state.zoom * factor);
    if (next === state.zoom) return;
    const mx = (screenX - state.panX) / state.zoom;
    const my = (screenY - state.panY) / state.zoom;
    state.zoom = next;
    state.panX = screenX - mx * next;
    state.panY = screenY - my * next;
    applyCamera();
  }

  function zoomBy(factor) {
    const w = stage.clientWidth || 640;
    const h = stage.clientHeight || 360;
    zoomAt(w * 0.5, h * 0.5, factor);
  }

  function graphBounds() {
    if (state.nodes.length === 0) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of state.nodes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.width);
      maxY = Math.max(maxY, n.y + n.height);
    }
    return { x: minX - 24, y: minY - 38, w: maxX - minX + 48, h: maxY - minY + 62 };
  }

  function fitToView() {
    const bounds = graphBounds();
    const w = stage.clientWidth || 640;
    const h = stage.clientHeight || 360;
    if (!bounds || w <= 0 || h <= 0) return;
    const contentW = bounds.w + FIT_PAD * 2;
    const contentH = bounds.h + FIT_PAD * 2;
    const z = clampZoom(Math.min(w / contentW, h / contentH, FIT_MAX_ZOOM));
    state.zoom = z;
    state.panX = (w - bounds.w * z) * 0.5 - bounds.x * z;
    state.panY = (h - bounds.h * z) * 0.5 - bounds.y * z;
    applyCamera();
  }

  function applySelectionHighlight() {
    const selNodes = state.selectedNodeIds;
    const selEdges = state.selectedEdgeIds;
    const singleNodeId = selNodes.size === 1 && selEdges.size === 0 ? [...selNodes][0] : null;
    const hasFilter = Boolean(singleNodeId);
    const neighbors = new Set();
    if (singleNodeId) {
      neighbors.add(singleNodeId);
      for (const e of state.edges) {
        if (e.from === singleNodeId) neighbors.add(e.to);
        if (e.to === singleNodeId) neighbors.add(e.from);
      }
    }
    for (const [id, entry] of nodeEls) {
      const isSel = selNodes.has(id);
      const isFocus = state.focusedItem?.kind === "node" && state.focusedItem.id === id;
      entry.group.classList.toggle("is-selected", isSel);
      entry.group.classList.toggle("is-focused", isFocus);
      entry.group.classList.toggle("is-dimmed", hasFilter && !neighbors.has(id));
    }
    for (const entry of edgeEls) {
      const isSel = selEdges.has(entry.edge.id);
      const isFocus = state.focusedItem?.kind === "edge" && state.focusedItem.id === entry.edge.id;
      const incident = hasFilter && (entry.edge.from === singleNodeId || entry.edge.to === singleNodeId);
      entry.group.classList.toggle("is-selected", isSel);
      entry.group.classList.toggle("is-focused", isFocus);
      entry.group.classList.toggle("is-active", incident || isSel);
      entry.group.classList.toggle("is-dimmed", hasFilter && !incident);
      if (entry.labelGroup) {
        entry.labelGroup.classList.toggle("is-selected", isSel);
        entry.labelGroup.classList.toggle("is-active", incident || isSel);
        entry.labelGroup.classList.toggle("is-dimmed", hasFilter && !incident);
      }
    }
    for (const [id, entry] of regionEls) {
      entry.group.classList.toggle("is-selected", id === state.selectedRegionId);
      entry.crown.classList.toggle("is-selected", id === state.selectedRegionId);
    }
    runHook("onSelection", getSelectionPayload());
  }

  function getSelectionPayload() {
    return {
      nodeIds: [...state.selectedNodeIds],
      edgeIds: [...state.selectedEdgeIds],
      regionId: state.selectedRegionId,
      focusedKind: state.focusedItem?.kind ?? null,
      focusedId: state.focusedItem?.id ?? null,
    };
  }

  function emitSelection(notify) {
    if (!notify) return;
    const payload = getSelectionPayload();
    onSelectionChangeCb?.(payload);
    onFocusChangeCb?.(state.focusedItem ? { kind: state.focusedItem.kind, id: state.focusedItem.id } : null);
  }

  function setSelection(sel = {}, notify = false) {
    state.selectedNodeIds = new Set(Array.isArray(sel.nodeIds) ? sel.nodeIds.map(String) : []);
    state.selectedEdgeIds = new Set(Array.isArray(sel.edgeIds) ? sel.edgeIds.map(String) : []);
    state.selectedRegionId = sel.regionId == null ? null : String(sel.regionId);
    state.selectedNodeId = state.selectedNodeIds.size === 1 ? [...state.selectedNodeIds][0] : (state.selectedNodeIds.size > 0 ? [...state.selectedNodeIds][0] : null);
    if ("focused" in sel) {
      state.focusedItem = sel.focused ? { kind: String(sel.focused.kind), id: String(sel.focused.id) } : null;
    } else if (state.selectedNodeIds.size > 0) {
      state.focusedItem = { kind: "node", id: [...state.selectedNodeIds][state.selectedNodeIds.size - 1] };
    } else if (state.selectedEdgeIds.size > 0) {
      state.focusedItem = { kind: "edge", id: [...state.selectedEdgeIds][state.selectedEdgeIds.size - 1] };
    } else if (state.selectedRegionId) {
      state.focusedItem = { kind: "region", id: state.selectedRegionId };
    } else {
      state.focusedItem = null;
    }
    applySelectionHighlight();
    if (notify) {
      emitSelection(true);
      onNodeSelectCb?.(state.selectedNodeId);
      onEdgeSelectCb?.(state.selectedEdgeIds.size === 1 ? [...state.selectedEdgeIds][0] : null);
    }
  }

  function selectNode(nodeId, notify = false) {
    const id = nodeId == null ? null : String(nodeId);
    setSelection({ nodeIds: id ? [id] : [], edgeIds: [], regionId: null, focused: id ? { kind: "node", id } : null }, notify);
  }

  function selectEdge(edgeId, notify = false) {
    const id = edgeId == null ? null : String(edgeId);
    setSelection({ nodeIds: [], edgeIds: id ? [id] : [], regionId: null, focused: id ? { kind: "edge", id } : null }, notify);
  }

  let lastLabelBoxes = [];

  function resolveCrownPillOverlaps() {
    const placed = lastLabelBoxes.slice();
    const list = [...regionEls.values()].sort((a, b) => a.baseY - b.baseY);
    for (const entry of list) {
      let y = entry.baseY;
      let tries = 0;
      while (tries < 24) {
        const box = { x: entry.baseX - entry.pillW * 0.5, y: y - 11, w: entry.pillW, h: 20 };
        const hit = placed.find((p) => rectsOverlapPad(box, p, 4));
        if (!hit) {
          placed.push(box);
          break;
        }
        // Clear full pill height (20px) + both padding margins (8px) above hit.y
        y = hit.y - 20;
        tries += 1;
      }
      entry.crown.setAttribute("transform", `translate(${fmt(entry.baseX)}, ${fmt(y)})`);
    }
  }

  function updateRegionGeometry(regionId, excludeNodeId = null) {
    const entry = regionEls.get(regionId);
    if (!entry) return;
    const pad = 28;
    const pts = [];
    for (const nid of entry.region.nodeIds) {
      if (excludeNodeId != null && nid === excludeNodeId) continue;
      const n = state.nodes.find((x) => x.id === nid);
      if (!n) continue;
      const shape = getNodeShape(n.shape);
      const hullFn = shape.hullPoints || rectHullPoints;
      pts.push(...hullFn({ x: n.x, y: n.y, w: n.width, h: n.height }, pad));
    }
    if (pts.length === 0) {
      entry.hull.setAttribute("d", "");
      entry.baseX = 0;
      entry.baseY = 0;
      entry.crown.setAttribute("transform", "translate(0, 0)");
      return;
    }
    const hull = convexHull(pts);
    const smooth = chaikinClosed(hull, 2);
    entry.hull.setAttribute("d", closedCurveSvgPath(smooth));

    entry.baseY = Math.min(...hull.map((p) => p.y)) - 4;
    entry.baseX = (Math.min(...hull.map((p) => p.x)) + Math.max(...hull.map((p) => p.x))) * 0.5;
  }

  function updateAllRegionsGeometry(excludeNodeId = null) {
    for (const rid of regionEls.keys()) updateRegionGeometry(rid, excludeNodeId);
    resolveCrownPillOverlaps();
  }

  function updateEdgesGeometry() {
    const byId = new Map(state.nodes.map((n) => [n.id, n]));
    const portAssignments = computePortAssignments(state.nodes, state.edges, state.dockingMode);
    const routes = [];

    for (const entry of edgeEls) {
      const src = byId.get(entry.edge.from);
      const dst = byId.get(entry.edge.to);
      if (!src || !dst) {
        routes.push(null);
        continue;
      }
      const obstacles = state.nodes
        .filter((n) => n.id !== src.id && n.id !== dst.id)
        .map((n) => ({ x: n.x, y: n.y, w: n.width, h: n.height }));
      const anchors = portAssignments.get(entry.edge.id) || {};
      const routing = String(entry.edge.routing || state.edgeRouting || "curved").toLowerCase();
      const route = routeEdgePath(
        { id: src.id, x: src.x, y: src.y, w: src.width, h: src.height, shape: src.shape },
        { id: dst.id, x: dst.x, y: dst.y, w: dst.width, h: dst.height, shape: dst.shape },
        obstacles,
        entry.parallelIndex,
        entry.parallelCount,
        { routing, startAnchor: anchors.startAnchor, endAnchor: anchors.endAnchor },
      );
      entry.hitPath.setAttribute("d", route.d);
      entry.linePath.setAttribute("d", route.d);
      routes.push(route);
    }

    // Smart label placement: maximize distance from crossing edges & nodes, then resolve label-label AABB overlaps.
    const nodeBoxes = state.nodes.map((n) => ({ x: n.x, y: n.y, w: n.width, h: n.height }));
    const labelPlacements = [];

    for (let i = 0; i < edgeEls.length; i++) {
      const entry = edgeEls[i];
      const route = routes[i];
      if (!entry.labelGroup || !route) continue;
      const w = entry.labelW;
      const h = entry.labelH;
      const candidates = route.samples && route.samples.length ? route.samples : [{ x: route.labelX, y: route.labelY }];

      let best = { x: route.labelX, y: route.labelY, score: -Infinity };
      for (const c of candidates) {
        const box = { x: c.x - w * 0.5, y: c.y - h * 0.5, w, h };
        let minOtherEdge = Infinity;
        for (let j = 0; j < routes.length; j++) {
          if (j === i || !routes[j]) continue;
          const d = minDistToEdgeSamples(c.x, c.y, routes[j].samples);
          if (d < minOtherEdge) minOtherEdge = d;
        }
        let penalty = 0;
        for (const nb of nodeBoxes) {
          if (rectsOverlapPad(box, nb, 3)) penalty += 220;
        }
        for (const prev of labelPlacements) {
          if (rectsOverlapPad(box, prev.box, 4)) penalty += 140;
        }
        const centerPref = Math.abs((c.t ?? 0.5) - 0.5) * 18;
        const score = Math.min(48, minOtherEdge) - penalty - centerPref;
        if (score > best.score) best = { x: c.x, y: c.y, score };
      }

      labelPlacements.push({ entry, cx: best.x, cy: best.y, w, h, box: { x: best.x - w * 0.5, y: best.y - h * 0.5, w, h } });
    }

    // 6-pass AABB separation so labels never overlap each other
    for (let pass = 0; pass < 6; pass++) {
      let moved = false;
      for (let i = 0; i < labelPlacements.length; i++) {
        for (let j = i + 1; j < labelPlacements.length; j++) {
          const a = labelPlacements[i];
          const b = labelPlacements[j];
          const ox = Math.min(a.cx + a.w * 0.5 + 3, b.cx + b.w * 0.5 + 3) - Math.max(a.cx - a.w * 0.5 - 3, b.cx - b.w * 0.5 - 3);
          const oy = Math.min(a.cy + a.h * 0.5 + 3, b.cy + b.h * 0.5 + 3) - Math.max(a.cy - a.h * 0.5 - 3, b.cy - b.h * 0.5 - 3);
          if (ox > 0 && oy > 0) {
            moved = true;
            if (oy <= ox) {
              const s = a.cy <= b.cy ? -1 : 1;
              a.cy += s * oy * 0.52;
              b.cy -= s * oy * 0.52;
            } else {
              const s = a.cx <= b.cx ? -1 : 1;
              a.cx += s * ox * 0.52;
              b.cx -= s * ox * 0.52;
            }
          }
        }
      }
      if (!moved) break;
    }

    lastLabelBoxes = [];
    for (const lp of labelPlacements) {
      lp.entry.labelGroup.setAttribute("transform", `translate(${fmt(lp.cx)}, ${fmt(lp.cy)})`);
      lastLabelBoxes.push({ x: lp.cx - lp.w * 0.5, y: lp.cy - lp.h * 0.5, w: lp.w, h: lp.h });
    }
    resolveCrownPillOverlaps();
  }

  function clearInteractiveDisposers() {
    while (state.disposers.length) {
      const fn = state.disposers.pop();
      fn();
    }
  }

  function renderGraph() {
    clearInteractiveDisposers();
    regionsLayer.innerHTML = "";
    edgesLayer.innerHTML = "";
    nodesLayer.innerHTML = "";
    labelsLayer.innerHTML = "";
    pillsLayer.innerHTML = "";
    nodeEls.clear();
    edgeEls.length = 0;
    regionEls.clear();

    // Regions (hull in regionsLayer, crown pill in top pillsLayer)
    for (const region of state.regions) {
      const tone = normalizeTone(region.colorToken || "accent");
      const group = el(doc, "g", { class: `na-gv-region na-gv-tone-${tone}`, "data-region-id": region.id });
      const hull = el(doc, "path", { class: "na-gv-region-hull" });
      group.appendChild(hull);
      regionsLayer.appendChild(group);

      const crown = el(doc, "g", { class: `na-gv-crown na-gv-tone-${tone}`, "data-region-id": region.id });
      const pillW = Math.max(72, region.label.length * 6.8 + 20);
      const pill = el(doc, "rect", {
        x: fmt(-pillW * 0.5),
        y: "-11",
        width: fmt(pillW),
        height: "20",
        rx: "10",
        class: "na-gv-crown-pill",
      });
      const text = el(doc, "text", { x: "0", y: "2.5", "text-anchor": "middle", class: "na-gv-crown-text" });
      text.textContent = clipText(region.label, 32);
      crown.append(pill, text);
      pillsLayer.appendChild(crown);
      regionEls.set(region.id, { region, group, hull, crown, pillW, baseX: 0, baseY: 0 });
      updateRegionGeometry(region.id);

      const disposeDrag = attachPointerDrag(crown, {
        onStart: ({ event }) => {
          event.stopPropagation();
          const members = state.nodes
            .filter((n) => region.nodeIds.includes(n.id))
            .map((n) => ({ node: n, ox: n.x, oy: n.y }));
          return { members, moved: false };
        },
        onMove: ({ totalDx, totalDy, context }) => {
          if (Math.hypot(totalDx, totalDy) > 2) context.moved = true;
          const dx = totalDx / state.zoom;
          const dy = totalDy / state.zoom;
          for (const m of context.members) {
            m.node.x = m.ox + dx;
            m.node.y = m.oy + dy;
            m.node.pinned = true;
            const nEntry = nodeEls.get(m.node.id);
            if (nEntry) nEntry.group.setAttribute("transform", `translate(${fmt(m.node.x)}, ${fmt(m.node.y)})`);
          }
          updateEdgesGeometry();
          updateAllRegionsGeometry();
        },
        onEnd: ({ context }) => {
          if (!context.moved) {
            state.selectedRegionId = state.selectedRegionId === region.id ? null : region.id;
            state.selectedNodeId = null;
            applySelectionHighlight();
            onRegionSelectCb?.(state.selectedRegionId);
          } else {
            state.dirty = true;
            syncToolbarState();
            for (const m of context.members) {
              const nEntry = nodeEls.get(m.node.id);
              if (nEntry?.pinDot) nEntry.pinDot.removeAttribute("display");
              onNodeMoveCb?.(m.node.id, m.node.x, m.node.y);
            }
          }
        },
      });
      state.disposers.push(disposeDrag);
    }
    resolveCrownPillOverlaps();

    // Parallel edge counts per unordered pair
    const pairBuckets = new Map();
    const pairKey = (a, b) => (a <= b ? `${a}::${b}` : `${b}::${a}`);
    for (const e of state.edges) {
      const k = pairKey(e.from, e.to);
      if (!pairBuckets.has(k)) pairBuckets.set(k, []);
      pairBuckets.get(k).push(e);
    }

    for (const e of state.edges) {
      const bucket = pairBuckets.get(pairKey(e.from, e.to)) || [e];
      const pIdx = bucket.indexOf(e);
      const pCount = bucket.length;
      const tone = normalizeTone(e.status || "neutral");
      const ew = Math.max(1.1, Math.min(4.5, 1.2 + Math.max(0, (Number(e.weight) || 1) - 1) * 0.9));

      const edgeRenderer = edgeRenderers.get(String(e.renderer || "default").toLowerCase());
      let group;
      let hitPath;
      let linePath;
      if (edgeRenderer) {
        ({ group, hitPath, linePath } = edgeRenderer({ doc, edge: e, tone, ew, uid, el }));
      } else {
        group = el(doc, "g", { class: `na-gv-edge na-gv-tone-${tone}`, "data-edge-id": e.id });
        group.style.setProperty("--na-gv-ew", `${fmt(ew)}px`);
        hitPath = el(doc, "path", { class: "na-gv-edge-hit" });
        const tipText = e.tooltip || (e.label ? `${e.label} (${e.from} → ${e.to})` : `${e.from} → ${e.to}`);
        if (tipText) hitPath.setAttribute("data-tooltip", tipText);
        linePath = el(doc, "path", {
          class: "na-gv-edge-line",
          "marker-end": `url(#${uid}-arrow-${tone})`,
          ...(e.bidirectional ? { "marker-start": `url(#${uid}-arrow-${tone})` } : {}),
        });
        group.append(hitPath, linePath);
      }
      edgesLayer.appendChild(group);

      let labelGroup = null;
      let labelW = 0;
      let labelH = 16;
      const onEdgeEnter = () => {
        group.classList.add("is-active");
        labelGroup?.classList.add("is-active");
      };
      const onEdgeLeave = () => {
        applySelectionHighlight();
      };
      const onEdgeClick = (ev) => {
        ev.stopPropagation();
        if (runHook("onEdgeClick", { edge: e, event: ev })) return;
        const nextId = state.selectedEdgeIds.size === 1 && state.selectedEdgeIds.has(e.id) ? null : e.id;
        selectEdge(nextId, true);
      };
      hitPath.addEventListener("pointerenter", onEdgeEnter);
      hitPath.addEventListener("pointerleave", onEdgeLeave);
      hitPath.addEventListener("click", onEdgeClick);
      state.disposers.push(() => {
        hitPath.removeEventListener("pointerenter", onEdgeEnter);
        hitPath.removeEventListener("pointerleave", onEdgeLeave);
        hitPath.removeEventListener("click", onEdgeClick);
      });

      if (e.label) {
        const effStyle = String(e.labelStyle || state.labelStyle || "glass").toLowerCase();
        const labelRenderer = labelRenderers.get(effStyle);
        if (labelRenderer) {
          ({ labelGroup, width: labelW, height: labelH } = labelRenderer({ doc, edge: e, tone, style: effStyle, el }));
        } else {
          labelGroup = el(doc, "g", {
            class: `na-gv-edge-label-wrap na-gv-tone-${tone} na-gv-label-${effStyle}`,
            "data-edge-id": e.id,
          });
          const txt = clipText(String(e.label), 24);
          labelW = Math.max(38, txt.length * 6.2 + 20);
          const rect = el(doc, "rect", {
            x: fmt(-labelW * 0.5),
            y: "-8",
            width: fmt(labelW),
            height: "16",
            rx: "4",
            class: "na-gv-edge-pill",
          });
          const dot = el(doc, "circle", { cx: fmt(-labelW * 0.5 + 7), cy: "0", r: "2.5", class: "na-gv-edge-dot" });
          const label = el(doc, "text", { x: "3.5", y: "3", "text-anchor": "middle", class: "na-gv-edge-label" });
          label.textContent = txt;
          labelGroup.append(rect, dot, label);
        }
        const tipText = e.tooltip || `${e.label} (${e.from} → ${e.to})`;
        if (tipText) labelGroup.setAttribute("data-tooltip", tipText);
        labelGroup.addEventListener("pointerenter", onEdgeEnter);
        labelGroup.addEventListener("pointerleave", onEdgeLeave);
        labelGroup.addEventListener("click", onEdgeClick);
        state.disposers.push(() => {
          labelGroup.removeEventListener("pointerenter", onEdgeEnter);
          labelGroup.removeEventListener("pointerleave", onEdgeLeave);
          labelGroup.removeEventListener("click", onEdgeClick);
        });
        labelsLayer.appendChild(labelGroup);
      }

      edgeEls.push({ edge: e, group, hitPath, linePath, labelGroup, labelW, labelH, parallelIndex: pIdx, parallelCount: pCount });
    }
    updateEdgesGeometry();

    // Nodes
    for (const node of state.nodes) {
      const tone = normalizeTone(node.status || "info");
      const rendererKey = String(node.renderer || "card").toLowerCase();
      const customRenderer = nodeRenderers.get(rendererKey);
      let group;
      let pinDot = null;

      if (customRenderer) {
        const res = customRenderer({ doc, node, tone, el, fmt, clipText });
        group = res.group || res;
        pinDot = res.pinDot || null;
      } else {
        const shapeKey = String(node.shape || "rect").toLowerCase();
        const shapeDef = getNodeShape(shapeKey);
        const centered = shapeDef.labelAlign === "center";
        group = el(doc, "g", {
          class: `na-gv-node na-gv-tone-${tone} na-gv-shape-${shapeKey}${rendererKey === "compact" ? " na-gv-node-compact" : ""}`,
          "data-node-id": node.id,
          "data-shape": shapeKey,
          transform: `translate(${fmt(node.x)}, ${fmt(node.y)})`,
          role: "button",
          tabindex: "0",
          "aria-label": node.label,
        });

        const body = shapeDef.renderBody({ doc, node, tone, rendererKey, el, fmt });
        group.appendChild(body.shapeEl);
        if (body.barEl) group.appendChild(body.barEl);

        const usableW = shapeKey === "diamond" ? node.width * 0.58 : shapeKey === "trapezoid" ? node.width * 0.72 : shapeKey === "circle" || shapeKey === "ellipse" ? node.width * 0.76 : node.width - 22;
        const tx = centered ? node.width * 0.5 : 12;
        const titleY = node.subtitle ? (centered ? node.height * 0.5 - 3 : 18) : node.height * 0.5 + 4;
        const title = el(doc, "text", {
          x: fmt(tx),
          y: fmt(titleY),
          ...(centered ? { "text-anchor": "middle" } : {}),
          class: "na-gv-node-title",
        });
        title.textContent = clipText(node.label, Math.max(6, Math.floor(usableW / 6.7)));
        group.appendChild(title);

        if (node.subtitle) {
          const subY = centered ? node.height * 0.5 + 12 : 34;
          const sub = el(doc, "text", {
            x: fmt(tx),
            y: fmt(subY),
            ...(centered ? { "text-anchor": "middle" } : {}),
            class: "na-gv-node-sub",
          });
          sub.textContent = clipText(node.subtitle, Math.max(6, Math.floor(usableW / 6.0)));
          group.appendChild(sub);
        }

        pinDot = el(doc, "circle", {
          cx: fmt(centered ? node.width * 0.5 : node.width - 8),
          cy: fmt(centered ? 8 : 9),
          r: "2.6",
          class: "na-gv-node-pin",
          ...(node.pinned ? {} : { display: "none" }),
        });
        group.appendChild(pinDot);
      }

      nodesLayer.appendChild(group);
      nodeEls.set(node.id, { node, group, pinDot });

      const disposeDrag = attachPointerDrag(group, {
        shouldStart: (ev) => !ev.target?.closest?.(".na-gv-handle"),
        onStart: ({ event }) => {
          event.stopPropagation();
          const dragCtx = { node, event, ox: node.x, oy: node.y, moved: false, custom: null };
          runHook("beforeNodeDrag", dragCtx);
          return dragCtx;
        },
        onMove: ({ totalDx, totalDy, event, context }) => {
          if (Math.hypot(totalDx, totalDy) > 3) context.moved = true;
          const dx = totalDx / state.zoom;
          const dy = totalDy / state.zoom;
          if (runHook("onNodeDragMove", { node, event, dx, dy, context })) return;
          node.x = context.ox + dx;
          node.y = context.oy + dy;
          group.setAttribute("transform", `translate(${fmt(node.x)}, ${fmt(node.y)})`);
          updateEdgesGeometry();
          updateAllRegionsGeometry();
        },
        onEnd: ({ event, context }) => {
          if (!context.moved) {
            if (runHook("onNodeClick", { node, event })) return;
            const nextSel = state.selectedNodeIds.size === 1 && state.selectedNodeIds.has(node.id) ? null : node.id;
            selectNode(nextSel, true);
          } else {
            node.pinned = true;
            state.dirty = true;
            syncToolbarState();
            if (pinDot) pinDot.removeAttribute("display");
            if (!runHook("onNodeDragEnd", { node, event, context })) {
              onNodeMoveCb?.(node.id, node.x, node.y);
            }
          }
        },
        onKeyStep: ({ key, event }) => {
          if (key === "Enter") {
            event.preventDefault();
            selectNode(state.selectedNodeIds.size === 1 && state.selectedNodeIds.has(node.id) ? null : node.id, true);
          }
        },
      });
      state.disposers.push(disposeDrag);
    }

    syncToolbarState();
    applySelectionHighlight();
    applyCamera();
    runHook("onRender", { nodeEls, edgeEls, regionEls });
  }

  function saveLayout() {
    const snapshot = buildSnapshot();
    if (storageKey) {
      try {
        globalThis.localStorage?.setItem(storageKey, JSON.stringify(snapshot));
      } catch {
        // Ignore restricted storage errors.
      }
    }
    state.dirty = false;
    syncToolbarState();
    onLayoutSaveCb?.(snapshot);
    return snapshot;
  }

  function applyLayoutSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== "object") return;
    if (snapshot.layout) state.layout = String(snapshot.layout).toLowerCase();
    if (snapshot.dockingMode) state.dockingMode = String(snapshot.dockingMode).toLowerCase();
    if (snapshot.edgeRouting) state.edgeRouting = String(snapshot.edgeRouting).toLowerCase();
    if (snapshot.labelStyle) state.labelStyle = String(snapshot.labelStyle).toLowerCase();
    if (Array.isArray(snapshot.nodes)) {
      const savedMap = new Map(snapshot.nodes.map((n) => [String(n.id), n]));
      for (const node of state.nodes) {
        const s = savedMap.get(node.id);
        if (s && Number.isFinite(Number(s.x)) && Number.isFinite(Number(s.y))) {
          node.x = Number(s.x);
          node.y = Number(s.y);
          node.pinned = s.pinned !== false;
        }
      }
    }
    state.dirty = false;
    renderGraph();
    fitToView();
  }

  function resetSavedLayout() {
    if (storageKey) {
      try {
        globalThis.localStorage?.removeItem(storageKey);
      } catch {
        // Ignore restricted storage errors.
      }
    }
    const unpinned = state.nodes.map((n) => ({ ...n, x: null, y: null, pinned: false }));
    const laid = computeLayout(unpinned, state.edges, state.regions, state.layout);
    state.nodes = laid.nodes;
    state.dirty = false;
    renderGraph();
    fitToView();
  }

  function setLayout(kind, notify = false) {
    const next = String(kind || "layered").toLowerCase();
    state.layout = LAYOUT_BUTTONS.some((b) => b.kind === next) ? next : "layered";
    const result = computeLayout(state.nodes, state.edges, state.regions, state.layout);
    state.nodes = result.nodes;
    renderGraph();
    fitToView();
    if (notify && onLayoutChangeCb) onLayoutChangeCb(state.layout);
  }

  function setData(payload = {}) {
    const saved = !payload.preserveView ? readSavedSnapshot() : null;
    const rawNodes = Array.isArray(payload.nodes) ? payload.nodes : [];
    const rawEdges = Array.isArray(payload.edges) ? payload.edges : [];
    const rawRegions = Array.isArray(payload.regions) ? payload.regions : [];

    if (payload.dockingMode) state.dockingMode = String(payload.dockingMode).toLowerCase();
    if (payload.edgeRouting) state.edgeRouting = String(payload.edgeRouting).toLowerCase();
    if (payload.labelStyle) state.labelStyle = String(payload.labelStyle).toLowerCase();
    if (saved) {
      if (saved.dockingMode) state.dockingMode = String(saved.dockingMode).toLowerCase();
      if (saved.edgeRouting) state.edgeRouting = String(saved.edgeRouting).toLowerCase();
      if (saved.labelStyle) state.labelStyle = String(saved.labelStyle).toLowerCase();
    }

    state.edges = rawEdges.map((e, i) => ({
      ...e,
      id: String(e.id ?? i),
      from: String(e.from),
      to: String(e.to),
      label: e.label == null ? null : String(e.label),
      weight: Number(e.weight) || 1,
      status: normalizeTone(e.status || "neutral"),
      bidirectional: Boolean(e.bidirectional),
    }));
    state.regions = rawRegions.map((r, i) => ({
      ...r,
      id: String(r.id ?? i),
      label: String(r.label ?? r.id ?? i),
      nodeIds: Array.isArray(r.nodeIds) ? r.nodeIds.map(String) : [],
      colorToken: normalizeTone(r.colorToken || "accent"),
    }));

    const prevMap = payload.preserveView ? new Map(state.nodes.map((n) => [String(n.id), n])) : null;
    const mergedNodes = rawNodes.map((n) => {
      const id = String(n.id);
      if (saved && Array.isArray(saved.nodes)) {
        const hit = saved.nodes.find((s) => String(s.id) === id);
        if (hit && Number.isFinite(Number(hit.x)) && Number.isFinite(Number(hit.y))) {
          return { ...n, x: Number(hit.x), y: Number(hit.y), pinned: hit.pinned !== false };
        }
      }
      if (prevMap && !(Number.isFinite(Number(n.x)) && Number.isFinite(Number(n.y)) && n.x !== null && n.y !== null)) {
        const prev = prevMap.get(id);
        if (prev && Number.isFinite(prev.x) && Number.isFinite(prev.y)) {
          return { ...n, x: prev.x, y: prev.y, pinned: prev.pinned };
        }
      }
      return n;
    });

    const targetLayout = saved?.layout || payload.layout || state.layout;
    state.layout = String(targetLayout).toLowerCase();
    const allHaveCoords =
      payload.preserveView &&
      mergedNodes.length > 0 &&
      mergedNodes.every((n) => n.x !== null && n.y !== null && Number.isFinite(Number(n.x)) && Number.isFinite(Number(n.y)));
    if (allHaveCoords) {
      state.nodes = mergedNodes.map((n, i) => normalizeNode(n, i));
    } else {
      const laid = computeLayout(mergedNodes, state.edges, state.regions, state.layout);
      state.nodes = laid.nodes;
      state.dirty = false;
    }
    renderGraph();
    if (!payload.preserveView) fitToView();
  }

  function exportSvg() {
    const bounds = graphBounds() || { x: 0, y: 0, w: 480, h: 280 };
    const tokens = readTokenMap(root);
    const clone = svg.cloneNode(true);
    clone.setAttribute("xmlns", SVG_NS);
    clone.setAttribute("viewBox", `${fmt(bounds.x)} ${fmt(bounds.y)} ${fmt(bounds.w)} ${fmt(bounds.h)}`);
    clone.setAttribute("width", String(Math.ceil(bounds.w)));
    clone.setAttribute("height", String(Math.ceil(bounds.h)));

    const camClone = clone.querySelector(".na-gv-camera");
    if (camClone) {
      camClone.setAttribute("transform", "translate(0, 0) scale(1)");
      camClone.style.removeProperty("--na-gv-stroke-k");
    }

    const bgRect = doc.createElementNS(SVG_NS, "rect");
    bgRect.setAttribute("x", fmt(bounds.x));
    bgRect.setAttribute("y", fmt(bounds.y));
    bgRect.setAttribute("width", fmt(bounds.w));
    bgRect.setAttribute("height", fmt(bounds.h));
    bgRect.setAttribute("fill", tokens["--na-bg-canvas"]);
    clone.insertBefore(bgRect, clone.firstChild);

    // Inline computed styles directly on exported SVG so it renders faithfully standalone
    const styleEl = doc.createElementNS(SVG_NS, "style");
    styleEl.textContent = `
      text { font-family: ${tokens["--na-active-font"]}; }
      .na-gv-region-hull { fill: ${tokens["--na-accent-bg-subtle"]}; fill-opacity: 0.45; stroke: ${tokens["--na-accent-border-subtle"]}; stroke-width: 1.4; stroke-dasharray: 5 3; }
      .na-gv-crown-pill { fill: ${tokens["--na-bg-surface"]}; stroke: ${tokens["--na-border"]}; stroke-width: 1.2; }
      .na-gv-crown-text { fill: ${tokens["--na-fg"]}; font-size: 11px; font-weight: 600; }
      .na-gv-edge-hit { display: none; }
      .na-gv-edge-line { fill: none; stroke: ${tokens["--na-fg-muted"]}; stroke-width: 1.5; }
      .na-gv-edge-pill { fill: ${tokens["--na-bg-canvas"]}; stroke: ${tokens["--na-border-light"]}; }
      .na-gv-edge-label { fill: ${tokens["--na-fg-muted"]}; font-family: ${tokens["--na-font-mono"]}; font-size: 10px; }
      .na-gv-node-box { fill: ${tokens["--na-bg-surface"]}; stroke: ${tokens["--na-border"]}; stroke-width: 1.2; }
      .na-gv-node-bar { fill: ${tokens["--na-accent-solid"]}; }
      .na-gv-node-title { fill: ${tokens["--na-fg"]}; font-size: 12px; font-weight: 600; }
      .na-gv-node-sub { fill: ${tokens["--na-fg-muted"]}; font-family: ${tokens["--na-font-mono"]}; font-size: 10px; }
      .na-gv-node-pin { fill: ${tokens["--na-accent-solid"]}; }
      ${TONES.map((t) => `
        .na-gv-tone-${t} .na-gv-node-bar { fill: ${tokens[`--na-${t}-solid`]}; }
        .na-gv-tone-${t}.na-gv-edge .na-gv-edge-line { stroke: ${tokens[`--na-${t}-solid`]}; }
        .na-gv-tone-${t}.na-gv-region .na-gv-region-hull { fill: ${tokens[`--na-${t}-bg-subtle`]}; stroke: ${tokens[`--na-${t}-border-subtle`]}; }
      `).join("\n")}
    `;
    const defsClone = clone.querySelector("defs");
    if (defsClone) {
      defsClone.appendChild(styleEl);
      for (const path of defsClone.querySelectorAll("marker path")) {
        const cls = path.getAttribute("class") || "";
        const m = cls.match(/na-gv-tone-(\w+)/);
        if (m && tokens[`--na-${m[1]}-solid`]) {
          path.setAttribute("fill", tokens[`--na-${m[1]}-solid`]);
        }
      }
    }

    if (typeof globalThis.XMLSerializer === "function") {
      return new globalThis.XMLSerializer().serializeToString(clone);
    }
    return clone.outerHTML || "";
  }

  function exportPng(scale = 2) {
    return new Promise((resolve) => {
      if (typeof globalThis.Image !== "function" || typeof globalThis.Blob !== "function" || typeof globalThis.URL?.createObjectURL !== "function") {
        resolve(null);
        return;
      }
      const bounds = graphBounds() || { x: 0, y: 0, w: 480, h: 280 };
      const s = Math.max(1, Math.min(4, Number(scale) || 2));
      const markup = exportSvg();
      const blob = new Blob([markup], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const canvas = doc.createElement("canvas");
        canvas.width = Math.max(1, Math.ceil(bounds.w * s));
        canvas.height = Math.max(1, Math.ceil(bounds.h * s));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.scale(s, s);
          ctx.drawImage(img, 0, 0, bounds.w, bounds.h);
        }
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/png"));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  }

  function triggerDownload(content, filename, mime) {
    if (typeof globalThis.Blob !== "function" || typeof globalThis.URL?.createObjectURL !== "function") return;
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    triggerDownloadUrl(url, filename);
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  function triggerDownloadUrl(url, filename) {
    const a = doc.createElement("a");
    a.href = url;
    a.download = filename;
    doc.body?.appendChild(a);
    a.click();
    a.remove();
  }

  // Canvas pan + background deselect
  const disposePan = attachPointerDrag(svg, {
    shouldStart: (ev) => {
      if (ev.target?.closest?.(".na-gv-node, .na-gv-crown, .na-gv-edge-hit, .na-gv-edge-label-wrap, .na-gv-handle")) return false;
      if (runHook("onCanvasPointerDown", { event: ev })) return false;
      return true;
    },
    onStart: () => ({ px: state.panX, py: state.panY, moved: false }),
    onMove: ({ totalDx, totalDy, context }) => {
      if (Math.hypot(totalDx, totalDy) > 3) context.moved = true;
      state.panX = context.px + totalDx;
      state.panY = context.py + totalDy;
      applyCamera();
    },
    onEnd: ({ context }) => {
      if (!context.moved) {
        setSelection({ nodeIds: [], edgeIds: [], regionId: null, focused: null }, true);
      }
    },
  });

  const onWheel = (ev) => {
    ev.preventDefault();
    const r = svg.getBoundingClientRect();
    const sx = ev.clientX - r.left;
    const sy = ev.clientY - r.top;
    const factor = Math.exp(-Math.sign(ev.deltaY || 1) * Math.min(0.28, Math.abs(ev.deltaY) * 0.0018 + 0.08));
    zoomAt(sx, sy, factor);
  };
  svg.addEventListener("wheel", onWheel, { passive: false });

  const onContextMenu = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const nodeEl = ev.target?.closest?.(".na-gv-node");
    const edgeEl = ev.target?.closest?.(".na-gv-edge, .na-gv-edge-label-wrap");
    let items = [];
    if (nodeEl?.dataset?.nodeId) {
      const nid = nodeEl.dataset.nodeId;
      const node = state.nodes.find((n) => n.id === nid);
      if (node) {
        selectNode(nid, true);
        items = [
          { kind: "header", label: node.label },
          {
            id: "focus",
            label: t("na.graph.ctx.focus", "Focus 1-hop"),
            icon: "ti-focus-2",
            execute: () => selectNode(nid, true),
          },
          {
            id: "unpin",
            label: t("na.graph.ctx.unpin", "Unpin node"),
            icon: "ti-pin",
            disabled: !node.pinned,
            execute: () => {
              node.pinned = false;
              const pin = nodeEls.get(nid)?.pinDot;
              if (pin) pin.setAttribute("display", "none");
              setLayout(state.layout, false);
            },
          },
        ];
      }
    } else if (edgeEl?.dataset?.edgeId) {
      const eid = edgeEl.dataset.edgeId;
      const edge = state.edges.find((e) => e.id === eid);
      if (edge) {
        selectEdge(eid, true);
        items = [
          { kind: "header", label: edge.label || `${edge.from} -> ${edge.to}` },
          {
            id: "rt-curved",
            kind: "radio",
            label: t("na.graph.routing.curved", "Curved"),
            checked: (edge.routing || state.edgeRouting) === "curved",
            execute: () => { edge.routing = "curved"; updateEdgesGeometry(); },
          },
          {
            id: "rt-straight",
            kind: "radio",
            label: t("na.graph.routing.straight", "Straight"),
            checked: (edge.routing || state.edgeRouting) === "straight",
            execute: () => { edge.routing = "straight"; updateEdgesGeometry(); },
          },
          {
            id: "rt-ortho",
            kind: "radio",
            label: t("na.graph.routing.orthogonal", "Orthogonal"),
            checked: (edge.routing || state.edgeRouting) === "orthogonal",
            execute: () => { edge.routing = "orthogonal"; updateEdgesGeometry(); },
          },
        ];
      }
    } else {
      items = [
        { kind: "header", label: t("na.graph.ctx.canvas", "Graph") },
        { id: "fit", label: t("na.graph.fit", "Fit to view"), icon: "ti-maximize", shortcut: "F", execute: () => fitToView() },
        { id: "save", label: t("na.graph.save", "Save layout"), icon: "ti-device-floppy", shortcut: "Ctrl+S", execute: () => saveLayout() },
        { kind: "separator" },
        { id: "reset", label: t("na.graph.reset", "Reset layout"), icon: "ti-restore", execute: () => resetSavedLayout() },
      ];
    }
    if (items.length > 0) {
      openContextMenu({ x: ev.clientX, y: ev.clientY, items, doc });
    }
  };
  svg.addEventListener("contextmenu", onContextMenu);

  const stopResize = observeResize(stage, () => applyCamera());

  function refreshToolbarLocale() {
    for (const f of fieldLabels) f.el.textContent = t(f.key, f.fallback);
    const refreshSeg = (defs, map) => {
      for (const def of defs) {
        const btn = map.get(def.mode || def.kind);
        if (!btn) continue;
        const lbl = t(def.key, def.label);
        btn.setAttribute("aria-label", lbl);
        btn.setAttribute("data-tooltip", t(def.tipKey, def.tip || lbl));
        const sp = btn.querySelector("span");
        if (sp) sp.textContent = lbl;
      }
    };
    refreshSeg(LAYOUT_BUTTONS, layoutBtns);
    refreshSeg(DOCKING_BUTTONS, dockingBtns);
    refreshSeg(ROUTING_BUTTONS, routingBtns);
    refreshSeg(LABEL_STYLE_BUTTONS, labelBtns);
    refreshSeg(STROKE_BUTTONS, strokeBtns);
    if (saveBtn) {
      saveBtn.setAttribute("aria-label", t("na.graph.save", "Save layout"));
      saveBtn.setAttribute("data-tooltip", t("na.graph.saveTip", "Save node coordinates and modes to storage"));
      const sp = saveBtn.querySelector("span");
      if (sp) sp.textContent = t("na.graph.saveShort", "Save");
    }
    if (resetBtn) { const v = t("na.graph.reset", "Reset saved layout"); resetBtn.setAttribute("aria-label", v); resetBtn.setAttribute("data-tooltip", v); }
    if (fitBtn) { const v = t("na.graph.fit", "Fit graph to view"); fitBtn.setAttribute("aria-label", v); fitBtn.setAttribute("data-tooltip", v); }
    if (svgBtn) { const v = t("na.graph.exportSvg", "Export SVG with theme colors"); svgBtn.setAttribute("aria-label", v); svgBtn.setAttribute("data-tooltip", v); }
    if (pngBtn) { const v = t("na.graph.exportPng", "Export PNG at 2x"); pngBtn.setAttribute("aria-label", v); pngBtn.setAttribute("data-tooltip", v); }
  }
  const stopLocale = onLocaleChange(refreshToolbarLocale);

  const pluginHost = {
    root,
    svg,
    stage,
    camera,
    doc,
    el: (tag, attrs) => el(doc, tag, attrs),
    layers: { regions: regionsLayer, edges: edgesLayer, nodes: nodesLayer, labels: labelsLayer, pills: pillsLayer, overlay: overlayLayer },
    state,
    nodeEls,
    edgeEls,
    regionEls,
    getNodeShape,
    clientToModel,
    renderGraph,
    updateEdgesGeometry,
    updateAllRegionsGeometry,
    applySelectionHighlight,
    setSelection,
    selectNode,
    selectEdge,
    onNodeMove: onNodeMoveCb,
    markDirty: () => {
      state.dirty = true;
      syncToolbarState();
    },
    hooks,
    addDisposer: (fn) => {
      if (typeof fn === "function") state.disposers.push(fn);
    },
  };

  function use(pluginFn) {
    if (typeof pluginFn !== "function") return () => {};
    const cleanup = pluginFn(pluginHost);
    let active = true;
    const remove = () => {
      if (!active) return;
      active = false;
      pluginDisposers.delete(remove);
      if (typeof cleanup === "function") cleanup();
    };
    pluginDisposers.add(remove);
    return remove;
  }

  // Initial load
  setData(options);

  function dispose() {
    for (const remove of [...pluginDisposers]) remove();
    clearInteractiveDisposers();
    disposePan();
    stopResize();
    stopLocale();
    svg.removeEventListener("wheel", onWheel);
    svg.removeEventListener("contextmenu", onContextMenu);
    root.remove();
  }

  return {
    setData,
    setLayout: (k) => setLayout(k, false),
    setDockingMode,
    setEdgeRouting,
    setLabelStyle,
    setStrokeScale,
    setFocusStyle,
    saveLayout,
    resetSavedLayout,
    exportLayoutSnapshot: buildSnapshot,
    applyLayoutSnapshot,
    fitToView,
    zoomBy,
    selectNode: (id) => selectNode(id, false),
    selectEdge: (id) => selectEdge(id, false),
    setSelection: (sel) => setSelection(sel, false),
    use,
    exportSvg,
    exportPng,
    dispose,
  };
}

/**
 * Blazor interop helper that bridges JS graph callbacks to a DotNetObjectReference
 * and lazily imports `./na-graph-editor.mjs` only when editing is enabled.
 */
export function mountGraphForBlazor(container, options = {}, dotNetRef = null) {
  let editorDispose = null;
  let editorToken = 0;

  const instance = mountGraph(container, {
    ...options,
    onNodeSelect: dotNetRef
      ? (id) => { void dotNetRef.invokeMethodAsync("HandleNodeSelectAsync", id ?? null); }
      : null,
    onEdgeSelect: dotNetRef
      ? (id) => { void dotNetRef.invokeMethodAsync("HandleEdgeSelectAsync", id ?? null); }
      : null,
    onRegionSelect: dotNetRef
      ? (id) => { void dotNetRef.invokeMethodAsync("HandleRegionSelectAsync", id ?? null); }
      : null,
    onSelectionChange: dotNetRef
      ? (sel) => { void dotNetRef.invokeMethodAsync("HandleSelectionChangeAsync", sel); }
      : null,
    onFocusChange: dotNetRef
      ? (focus) => { void dotNetRef.invokeMethodAsync("HandleFocusChangeAsync", focus?.kind ?? null, focus?.id ?? null); }
      : null,
    onNodeMove: dotNetRef
      ? (id, x, y) => { void dotNetRef.invokeMethodAsync("HandleNodeMoveAsync", id, x, y); }
      : null,
    onLayoutChange: dotNetRef
      ? (layout) => { void dotNetRef.invokeMethodAsync("HandleLayoutChangeAsync", layout); }
      : null,
    onLayoutSave: dotNetRef
      ? (snapshot) => { void dotNetRef.invokeMethodAsync("HandleLayoutSaveAsync", snapshot); }
      : null,
  });

  async function setEditable(enabled, editorOptions = {}) {
    const token = ++editorToken;
    if (editorDispose) {
      editorDispose();
      editorDispose = null;
    }
    if (!enabled) return;
    const mod = await import("./na-graph-editor.mjs");
    if (token !== editorToken) return;
    editorDispose = instance.use(
      mod.createGraphEditor({
        allowConnect: editorOptions.allowConnect !== false,
        allowReparent: editorOptions.allowReparent !== false,
        allowMultiSelect: editorOptions.allowMultiSelect !== false,
        allowDelete: editorOptions.allowDelete !== false,
        alwaysShowHandles: Boolean(editorOptions.alwaysShowHandles),
        snapRadius: Number(editorOptions.snapRadius) || 24,
        defaultEdgeType: editorOptions.defaultEdgeType || "data",
        defaultEdgeStatus: editorOptions.defaultEdgeStatus || "accent",
        onEdgeCreate: dotNetRef
          ? (ev) => { void dotNetRef.invokeMethodAsync("HandleEdgeCreateAsync", ev); }
          : null,
        onNodeRegionChange: dotNetRef
          ? (ev) => { void dotNetRef.invokeMethodAsync("HandleNodeRegionChangeAsync", ev); }
          : null,
        onDeleteSelection: dotNetRef
          ? (req) => { void dotNetRef.invokeMethodAsync("HandleDeleteSelectionAsync", req); }
          : null,
      }),
    );
  }

  if (options.editable) {
    void setEditable(true, options);
  }

  const baseDispose = instance.dispose;
  instance.setEditable = setEditable;
  instance.dispose = () => {
    editorToken += 1;
    if (editorDispose) {
      editorDispose();
      editorDispose = null;
    }
    baseDispose();
  };
  return instance;
}
