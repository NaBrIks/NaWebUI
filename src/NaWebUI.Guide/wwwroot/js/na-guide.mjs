// NaWebUI Guide Engine — Two-layer renderer (HTML/CSS Grid + ResizeObserver SVG overlay)
// Zero external dependencies, HTTP-safe, node:test compatible pure geometry helpers.

import { attachPointerDrag, createNaId, observeResize, renderNaIcon, t } from "../../NaWebUI.Core/js/na-core.mjs";

const SVG_NS = "http://www.w3.org/2000/svg";
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.2;

const TONE_HEX_FALLBACK = {
  blue: "#2268a8",
  steel: "#346082",
  cyan: "#0d7a94",
  teal: "#0f766e",
  green: "#1f7a44",
  emerald: "#0f7a56",
  olive: "#5f6f18",
  amber: "#b4690e",
  orange: "#c24f14",
  coral: "#c44a38",
  crimson: "#a9323e",
  rose: "#ad3462",
  purple: "#6b4ba6",
  violet: "#7c3fa8",
  indigo: "#3f4fa8",
  slate: "#475569",
};

function normalizeTone(tone) {
  const key = String(tone || "blue").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(TONE_HEX_FALLBACK, key) ? key : "blue";
}

function normalizeVariant(variant) {
  const key = String(variant || "base").trim().toLowerCase();
  return key === "soft" || key === "vivid" ? key : "base";
}

function normalizeSide(side) {
  const key = String(side || "auto").trim().toLowerCase();
  return key === "top" || key === "right" || key === "bottom" || key === "left" ? key : "auto";
}

function rectCenter(r) {
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

function boxesOverlap(a, b, pad = 0) {
  return (
    a.x - pad < b.x + b.w &&
    a.x + a.w + pad > b.x &&
    a.y - pad < b.y + b.h &&
    a.y + a.h + pad > b.y
  );
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function segmentHitsBox(p1, p2, box, pad = 6) {
  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);
  const bx1 = box.x - pad;
  const by1 = box.y - pad;
  const bx2 = box.x + box.w + pad;
  const by2 = box.y + box.h + pad;
  if (Math.abs(p1.x - p2.x) < 0.5) {
    return p1.x > bx1 && p1.x < bx2 && maxY > by1 && minY < by2;
  }
  if (Math.abs(p1.y - p2.y) < 0.5) {
    return p1.y > by1 && p1.y < by2 && maxX > bx1 && minX < bx2;
  }
  // Rough AABB check for diagonal/curved chords
  return maxX > bx1 && minX < bx2 && maxY > by1 && minY < by2;
}

/**
 * Validates that every Edge, Slice, and Flow references existing Node and Edge IDs
 * and that no duplicate IDs exist within each collection.
 */
export function validateGuideDocument(doc) {
  const errors = [];
  if (!doc || typeof doc !== "object") {
    return [{ code: "guide.null", message: "Guide document is required." }];
  }

  const checkUnique = (items, kind) => {
    const seen = new Set();
    for (const item of items || []) {
      const id = item?.id;
      if (!id || typeof id !== "string") {
        errors.push({ code: `${kind}.id_empty`, message: `${kind} item is missing a valid id.` });
        continue;
      }
      if (seen.has(id)) {
        errors.push({ code: `${kind}.id_duplicate`, message: `Duplicate ${kind} id '${id}'.` });
      }
      seen.add(id);
    }
    return seen;
  };

  const viewIds = checkUnique(doc.views, "view");
  const sliceIds = checkUnique(doc.slices, "slice");
  const colIds = checkUnique(doc.columns, "column");
  const contourIds = checkUnique(doc.contours, "contour");
  const nodeIds = checkUnique(doc.nodes, "node");
  const edgeIds = checkUnique(doc.edges, "edge");
  checkUnique(doc.flows, "flow");

  for (const c of doc.contours || []) {
    if (c.parentContourId && !contourIds.has(c.parentContourId)) {
      errors.push({
        code: "contour.parent_missing",
        message: `Contour '${c.id}' references missing parentContourId '${c.parentContourId}'.`,
      });
    }
  }

  for (const n of doc.nodes || []) {
    if (n.viewIds && n.viewIds.length > 0) {
      for (const vid of n.viewIds) {
        if (!viewIds.has(vid)) {
          errors.push({
            code: "node.view_missing",
            message: `Node '${n.id}' references missing viewId '${vid}'.`,
          });
        }
      }
    }
    if (n.contourId && !contourIds.has(n.contourId)) {
      errors.push({
        code: "node.contour_missing",
        message: `Node '${n.id}' references missing contourId '${n.contourId}'.`,
      });
    }
    if (n.col && colIds.size > 0 && !colIds.has(n.col)) {
      errors.push({
        code: "node.col_missing",
        message: `Node '${n.id}' references missing column id '${n.col}'.`,
      });
    }
  }

  for (const e of doc.edges || []) {
    if (!nodeIds.has(e.from)) {
      errors.push({
        code: "edge.from_missing",
        message: `Edge '${e.id}' references missing source node '${e.from}'.`,
      });
    }
    if (!nodeIds.has(e.to)) {
      errors.push({
        code: "edge.to_missing",
        message: `Edge '${e.id}' references missing target node '${e.to}'.`,
      });
    }
  }

  for (const s of doc.slices || []) {
    for (const nid of s.nodeIds || []) {
      if (!nodeIds.has(nid)) {
        errors.push({
          code: "slice.node_missing",
          message: `Slice '${s.id}' references missing node '${nid}'.`,
        });
      }
    }
    for (const eid of s.edgeIds || []) {
      if (!edgeIds.has(eid)) {
        errors.push({
          code: "slice.edge_missing",
          message: `Slice '${s.id}' references missing edge '${eid}'.`,
        });
      }
    }
  }

  for (const f of doc.flows || []) {
    if (f.triggerNodeId && !nodeIds.has(f.triggerNodeId)) {
      errors.push({
        code: "flow.trigger_missing",
        message: `Flow '${f.id}' references missing triggerNodeId '${f.triggerNodeId}'.`,
      });
    }
    for (const nid of f.targetNodeIds || []) {
      if (!nodeIds.has(nid)) {
        errors.push({
          code: "flow.target_missing",
          message: `Flow '${f.id}' references missing target node '${nid}'.`,
        });
      }
    }
    for (const step of f.steps || []) {
      if (!edgeIds.has(step.edgeId)) {
        errors.push({
          code: "flow.edge_missing",
          message: `Flow '${f.id}' references missing edge '${step.edgeId}'.`,
        });
      }
    }
  }

  void sliceIds;
  return errors;
}

/**
 * Resolves exit/entry sides for an edge connecting two rectangles.
 */
export function pickPortSide(fromRect, toRect, fromSide = "auto", toSide = "auto") {
  const fReq = normalizeSide(fromSide);
  const tReq = normalizeSide(toSide);
  const fc = rectCenter(fromRect);
  const tc = rectCenter(toRect);
  const dx = tc.x - fc.x;
  const dy = tc.y - fc.y;

  let resolvedFrom = fReq;
  let resolvedTo = tReq;

  if (resolvedFrom === "auto" || resolvedTo === "auto") {
    const verticallySeparated =
      toRect.y + toRect.h < fromRect.y - 8 || fromRect.y + fromRect.h < toRect.y - 8;
    const verticalBias = verticallySeparated && Math.abs(dx) < Math.abs(dy) * 1.45;
    const horizontalBias = !verticalBias && Math.abs(dx) >= Math.abs(dy) * 0.85;
    if (horizontalBias) {
      if (resolvedFrom === "auto") resolvedFrom = dx >= 0 ? "right" : "left";
      if (resolvedTo === "auto") resolvedTo = dx >= 0 ? "left" : "right";
    } else {
      if (resolvedFrom === "auto") resolvedFrom = dy >= 0 ? "bottom" : "top";
      if (resolvedTo === "auto") resolvedTo = dy >= 0 ? "top" : "bottom";
    }
  }

  return { fromSide: resolvedFrom, toSide: resolvedTo };
}

/**
 * Assigns non-overlapping, crossing-free port indices along every card side.
 * Returns a Map of edgeId -> { fromSide, toSide, fromIndex, fromCount, toIndex, toCount }.
 */
export function assignGuidePorts(edges, rectsById) {
  const resolved = new Map();
  const buckets = new Map();

  const pushBucket = (nodeId, side, entry) => {
    const key = `${nodeId}:${side}`;
    let list = buckets.get(key);
    if (!list) {
      list = [];
      buckets.set(key, list);
    }
    list.push(entry);
  };

  for (const e of edges || []) {
    const fromRect = rectsById.get(e.from);
    const toRect = rectsById.get(e.to);
    if (!fromRect || !toRect) continue;
    const { fromSide, toSide } = pickPortSide(fromRect, toRect, e.fromSide, e.toSide);
    resolved.set(e.id, { fromSide, toSide, fromIndex: 0, fromCount: 1, toIndex: 0, toCount: 1 });
    const fc = rectCenter(fromRect);
    const tc = rectCenter(toRect);
    pushBucket(e.from, fromSide, { edgeId: e.id, isFrom: true, side: fromSide, oppX: tc.x, oppY: tc.y });
    pushBucket(e.to, toSide, { edgeId: e.id, isFrom: false, side: toSide, oppX: fc.x, oppY: fc.y });
  }

  for (const list of buckets.values()) {
    const side = list[0].side;
    list.sort((a, b) => {
      if (side === "left" || side === "right") {
        return (a.oppY - b.oppY) || (a.oppX - b.oppX);
      }
      return (a.oppX - b.oppX) || (a.oppY - b.oppY);
    });
    const count = list.length;
    list.forEach((entry, idx) => {
      const info = resolved.get(entry.edgeId);
      if (!info) return;
      if (entry.isFrom) {
        info.fromIndex = idx;
        info.fromCount = count;
      } else {
        info.toIndex = idx;
        info.toCount = count;
      }
    });
  }

  return resolved;
}

/**
 * Computes a spread port coordinate on the requested side of a node rectangle.
 */
export function computePortPoint(rect, side, index = 0, count = 1) {
  const safeCount = Math.max(1, count);
  const safeIdx = clamp(index, 0, safeCount - 1);
  const t = safeCount === 1 ? 0.5 : 0.24 + (0.52 * safeIdx) / (safeCount - 1);
  switch (side) {
    case "top":
      return { x: rect.x + rect.w * t, y: rect.y };
    case "bottom":
      return { x: rect.x + rect.w * t, y: rect.y + rect.h };
    case "left":
      return { x: rect.x, y: rect.y + rect.h * t };
    case "right":
    default:
      return { x: rect.x + rect.w, y: rect.y + rect.h * t };
  }
}

function buildRoundedOrthogonalPath(points, radius = 10) {
  if (!points || points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  const clean = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = clean[clean.length - 1];
    if (Math.hypot(points[i].x - prev.x, points[i].y - prev.y) > 0.75) {
      clean.push(points[i]);
    }
  }
  if (clean.length === 2) {
    return `M ${clean[0].x.toFixed(1)} ${clean[0].y.toFixed(1)} L ${clean[1].x.toFixed(1)} ${clean[1].y.toFixed(1)}`;
  }

  let d = `M ${clean[0].x.toFixed(1)} ${clean[0].y.toFixed(1)}`;
  for (let i = 1; i < clean.length - 1; i++) {
    const a = clean[i - 1];
    const b = clean[i];
    const c = clean[i + 1];
    const d1 = Math.hypot(b.x - a.x, b.y - a.y);
    const d2 = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(radius, d1 / 2, d2 / 2);
    if (r < 0.8) {
      d += ` L ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
      continue;
    }
    const p1x = b.x - ((b.x - a.x) / d1) * r;
    const p1y = b.y - ((b.y - a.y) / d1) * r;
    const p2x = b.x + ((c.x - b.x) / d2) * r;
    const p2y = b.y + ((c.y - b.y) / d2) * r;
    d += ` L ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${b.x.toFixed(1)} ${b.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
  }
  const last = clean[clean.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

function sideNormal(side) {
  if (side === "left") return { x: -1, y: 0 };
  if (side === "right") return { x: 1, y: 0 };
  if (side === "top") return { x: 0, y: -1 };
  return { x: 0, y: 1 };
}

function countPointHits(points, obstacles, pad = 6) {
  let hits = 0;
  for (let i = 0; i < points.length - 1; i++) {
    for (const box of obstacles) {
      if (segmentHitsBox(points[i], points[i + 1], box, pad)) {
        hits += 1;
      }
    }
  }
  return hits;
}

function midpointOfLongestSegment(points) {
  let bestLen = -1;
  let best = points[0] || { x: 0, y: 0 };
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len > bestLen) {
      bestLen = len;
      best = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    }
  }
  return best;
}

/**
 * Routes an edge between two card rectangles with obstacle avoidance and rounded orthogonal
 * or smooth cubic Bezier geometry.
 */
export function routeGuideEdge(fromRect, toRect, obstacles = [], options = {}) {
  const routing = options.routing === "curved" ? "curved" : "orthogonal";
  const { fromSide, toSide } = pickPortSide(fromRect, toRect, options.fromSide, options.toSide);
  const fromIndex = options.fromIndex ?? 0;
  const fromCount = options.fromCount ?? 1;
  const toIndex = options.toIndex ?? 0;
  const toCount = options.toCount ?? 1;
  let start = computePortPoint(fromRect, fromSide, fromIndex, fromCount);
  let end = computePortPoint(toRect, toSide, toIndex, toCount);
  const activeObstacles = obstacles.filter((o) => o !== fromRect && o !== toRect && o.id !== fromRect.id && o.id !== toRect.id);
  const facingH = (fromSide === "right" && toSide === "left") || (fromSide === "left" && toSide === "right");
  const facingV = (fromSide === "bottom" && toSide === "top") || (fromSide === "top" && toSide === "bottom");

  // Direct straight aligned lines for single facing orthogonal connections (upper band for horizontal).
  if (routing === "orthogonal" && fromCount === 1 && toCount === 1 && (options.parallelOffset ?? 0) === 0) {
    if (facingH) {
      const overlapTop = Math.max(fromRect.y, toRect.y) + 18;
      const overlapBottom = Math.min(fromRect.y + fromRect.h, toRect.y + toRect.h) - 18;
      if (overlapBottom >= overlapTop) {
        const y = overlapTop + Math.min(36, (overlapBottom - overlapTop) * 0.32);
        const sAligned = { x: start.x, y };
        const eAligned = { x: end.x, y };
        if (countPointHits([sAligned, eAligned], activeObstacles, 6) === 0) {
          return {
            d: buildRoundedOrthogonalPath([sAligned, eAligned], 10),
            points: [sAligned, eAligned],
            labelX: (sAligned.x + eAligned.x) / 2,
            labelY: y,
            fromSide,
            toSide,
            start: sAligned,
            end: eAligned,
          };
        }
        start = sAligned;
        end = eAligned;
      }
    } else if (facingV) {
      const overlapLeft = Math.max(fromRect.x, toRect.x) + 18;
      const overlapRight = Math.min(fromRect.x + fromRect.w, toRect.x + toRect.w) - 18;
      if (overlapRight >= overlapLeft) {
        const x = (overlapLeft + overlapRight) / 2;
        const sAligned = { x, y: start.y };
        const eAligned = { x, y: end.y };
        if (countPointHits([sAligned, eAligned], activeObstacles, 6) === 0) {
          return {
            d: buildRoundedOrthogonalPath([sAligned, eAligned], 10),
            points: [sAligned, eAligned],
            labelX: x,
            labelY: (sAligned.y + eAligned.y) / 2,
            fromSide,
            toSide,
            start: sAligned,
            end: eAligned,
          };
        }
        start = sAligned;
        end = eAligned;
      }
    }
  }

  let pad = options.stub ?? 18;
  // Prevent backwards T-hook stub overshoot when two facing cards are separated by a tight gap.
  if (facingH) {
    const gap = Math.abs(end.x - start.x);
    if (gap > 0 && gap < pad * 2 + 4) {
      pad = Math.max(5, Math.floor(gap / 2) - 1);
    }
  } else if (facingV) {
    const gap = Math.abs(end.y - start.y);
    if (gap > 0 && gap < pad * 2 + 4) {
      pad = Math.max(5, Math.floor(gap / 2) - 1);
    }
  }
  const fanOffset = (options.parallelOffset ?? 0) * 14;
  const fn = sideNormal(fromSide);
  const tn = sideNormal(toSide);

  const sOut = { x: start.x + fn.x * pad, y: start.y + fn.y * pad };
  const eOut = { x: end.x + tn.x * pad, y: end.y + tn.y * pad };

  if (routing === "curved") {
    const dist = Math.hypot(end.x - start.x, end.y - start.y);
    const pull = clamp(dist * 0.36, 36, 130);
    let c1 = { x: start.x + fn.x * pull, y: start.y + fn.y * pull };
    let c2 = { x: end.x + tn.x * pull, y: end.y + tn.y * pull };
    if (fanOffset !== 0) {
      const px = Math.abs(fn.y) > 0 ? fanOffset : 0;
      const py = Math.abs(fn.x) > 0 ? fanOffset : 0;
      c1 = { x: c1.x + px, y: c1.y + py };
      c2 = { x: c2.x + px, y: c2.y + py };
    }
    const d = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    const t = 0.5;
    const mt = 1 - t;
    const lx = mt * mt * mt * start.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * end.x;
    const ly = mt * mt * mt * start.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * end.y;
    return {
      d,
      points: [start, c1, c2, end],
      labelX: lx,
      labelY: ly,
      fromSide,
      toSide,
      start,
      end,
    };
  }

  // Orthogonal candidates: direct elbow, mid-lane X, mid-lane Y, and bounding bypass lanes above/below/left/right
  const midX = (sOut.x + eOut.x) / 2 + fanOffset;
  const midY = (sOut.y + eOut.y) / 2 + fanOffset;
  const allBoxes = [fromRect, toRect, ...activeObstacles];
  const minY = Math.min(...allBoxes.map((b) => b.y)) - 22;
  const maxY = Math.max(...allBoxes.map((b) => b.y + b.h)) + 22;
  const minX = Math.min(...allBoxes.map((b) => b.x)) - 22;
  const maxX = Math.max(...allBoxes.map((b) => b.x + b.w)) + 22;

  const candidates = [
    [start, sOut, { x: midX, y: sOut.y }, { x: midX, y: eOut.y }, eOut, end],
    [start, sOut, { x: sOut.x, y: midY }, { x: eOut.x, y: midY }, eOut, end],
    [start, sOut, { x: eOut.x, y: sOut.y }, eOut, end],
    [start, sOut, { x: sOut.x, y: eOut.y }, eOut, end],
  ];

  // Add tight bypass channels right around blocking obstacles
  for (const box of activeObstacles) {
    const topLane = box.y - 18;
    const botLane = box.y + box.h + 18;
    const leftLane = box.x - 18;
    const rightLane = box.x + box.w + 18;
    candidates.push([start, sOut, { x: sOut.x, y: topLane }, { x: eOut.x, y: topLane }, eOut, end]);
    candidates.push([start, sOut, { x: sOut.x, y: botLane }, { x: eOut.x, y: botLane }, eOut, end]);
    candidates.push([start, sOut, { x: leftLane, y: sOut.y }, { x: leftLane, y: eOut.y }, eOut, end]);
    candidates.push([start, sOut, { x: rightLane, y: sOut.y }, { x: rightLane, y: eOut.y }, eOut, end]);
  }

  candidates.push([start, sOut, { x: sOut.x, y: minY }, { x: eOut.x, y: minY }, eOut, end]);
  candidates.push([start, sOut, { x: sOut.x, y: maxY }, { x: eOut.x, y: maxY }, eOut, end]);
  candidates.push([start, sOut, { x: minX, y: sOut.y }, { x: minX, y: eOut.y }, eOut, end]);
  candidates.push([start, sOut, { x: maxX, y: sOut.y }, { x: maxX, y: eOut.y }, eOut, end]);

  const pathLength = (pts) => {
    let total = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    }
    return total;
  };

  let bestPts = candidates[0];
  let bestScore = Number.POSITIVE_INFINITY;
  for (const pts of candidates) {
    const hits = countPointHits(pts, activeObstacles, 6);
    const len = pathLength(pts);
    const score = hits * 10000 + len + pts.length * 4;
    if (score < bestScore) {
      bestScore = score;
      bestPts = pts;
    }
  }

  const labelPt = midpointOfLongestSegment(bestPts);
  return {
    d: buildRoundedOrthogonalPath(bestPts, 10),
    points: bestPts,
    labelX: labelPt.x,
    labelY: labelPt.y,
    fromSide,
    toSide,
    start,
    end,
  };
}

/**
 * Adjusts label pill centers so no pill overlaps obstacle cards or other pills.
 */
export function resolvePillPlacements(pills, obstacles = [], options = {}) {
  const padCard = options.cardPadding ?? 4;
  const padPill = options.pillPadding ?? 3;
  const placed = [];
  const results = [];

  const offsets = [[0, 0]];
  for (let ring = 1; ring <= 8; ring++) {
    const d = ring * 12;
    offsets.push(
      [0, -d],
      [0, d],
      [d, 0],
      [-d, 0],
      [d * 0.8, -d * 0.8],
      [-d * 0.8, -d * 0.8],
      [d * 0.8, d * 0.8],
      [-d * 0.8, d * 0.8]
    );
  }

  for (const pill of pills || []) {
    const w = Math.max(48, pill.w ?? 88);
    const h = Math.max(18, pill.h ?? 21);
    let chosen = { x: pill.x - w / 2, y: pill.y - h / 2, w, h };

    let found = false;
    for (const [ox, oy] of offsets) {
      const box = { x: pill.x - w / 2 + ox, y: pill.y - h / 2 + oy, w, h };
      const hitsCard = obstacles.some((obs) => boxesOverlap(box, obs, padCard));
      const hitsPill = placed.some((other) => boxesOverlap(box, other, padPill));
      if (!hitsCard && !hitsPill) {
        chosen = box;
        found = true;
        break;
      }
    }

    if (!found && obstacles.length > 0) {
      const minY = Math.min(...obstacles.map((o) => o.y)) - h - 10;
      const maxY = Math.max(...obstacles.map((o) => o.y + o.h)) + 10;
      for (const fallbackY of [minY, maxY, minY - h - 6, maxY + h + 6]) {
        const box = { x: pill.x - w / 2, y: fallbackY, w, h };
        if (!placed.some((other) => boxesOverlap(box, other, padPill))) {
          chosen = box;
          break;
        }
      }
    }

    placed.push(chosen);
    results.push({
      id: pill.id,
      cx: chosen.x + w / 2,
      cy: chosen.y + h / 2,
      x: chosen.x,
      y: chosen.y,
      w,
      h,
      label: pill.label,
      tone: pill.tone,
    });
  }

  return results;
}

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function svgEl(doc, tag, attrs = {}) {
  const node = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  return node;
}

function measurePillMetrics(win, rootEl, label) {
  let fontPx = 11;
  try {
    const raw = win?.getComputedStyle?.(rootEl)?.getPropertyValue?.("--na-text-xs");
    const parsed = parseFloat(raw);
    if (Number.isFinite(parsed) && parsed >= 8) fontPx = parsed;
  } catch {
    fontPx = 11;
  }
  const h = Math.max(18, Math.round(fontPx * 1.8));
  const w = Math.max(Math.round(fontPx * 4.8), Math.round(String(label || "").length * fontPx * 0.58 + fontPx * 1.6));
  const baselineOffset = Math.round(fontPx * 0.34 * 10) / 10;
  return { w, h, baselineOffset };
}

function isReducedMotion(win) {
  return Boolean(win?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
}

/**
 * Mounts an interactive two-layer Help Guide (HTML/CSS Grid + ResizeObserver SVG overlay)
 * inside the given container element. Returns a controller handle.
 */
export function mountGuide(container, initialDoc, options = {}) {
  const doc = container.ownerDocument || globalThis.document;
  const win = doc.defaultView || globalThis;
  const dotNetRef = options.dotNetRef || null;
  const callbacks = options.callbacks || {
    onNodeSelect: (id) => dotNetRef?.invokeMethodAsync?.("HandleNodeSelect", id),
    onViewChange: (id) => dotNetRef?.invokeMethodAsync?.("HandleViewChange", id),
    onSliceChange: (id) => dotNetRef?.invokeMethodAsync?.("HandleSliceChange", id),
    onActionClick: (ev) => dotNetRef?.invokeMethodAsync?.("HandleActionClick", ev),
  };
  const resolveLabels = (optLabels = {}, legacy = {}) => ({
    replay: optLabels.replay || legacy.replayLabel || t("na.guide.replay", "Play path"),
    replayTip: optLabels.replayTip || t("na.guide.replayTip", "Replay flow highlight and edge animation"),
    impactTitle: optLabels.impactTitle || legacy.impactTitle || t("na.guide.impactTitle", "What happens on the diagram"),
    devTitle: optLabels.devTitle || legacy.devTitle || t("na.guide.devTitle", "For developers and admins"),
    fit: optLabels.fit || legacy.fitLabel || t("na.guide.fit", "Fit"),
    fitTip: optLabels.fitTip || t("na.guide.fitTip", "Fit entire diagram into viewport"),
    zoomIn: optLabels.zoomIn || legacy.zoomInLabel || t("na.guide.zoomIn", "Zoom in"),
    zoomOut: optLabels.zoomOut || legacy.zoomOutLabel || t("na.guide.zoomOut", "Zoom out"),
    zoomReset: optLabels.zoomReset || legacy.zoomResetLabel || t("na.guide.zoomReset", "Reset zoom to 100%"),
    collapseInspector: optLabels.collapseInspector || t("na.guide.collapseInspector", "Collapse description panel"),
    expandInspector: optLabels.expandInspector || t("na.guide.expandInspector", "Expand description panel"),
    viewsAria: optLabels.viewsAria || t("na.guide.viewsAria", "Diagram mode"),
    slicesAria: optLabels.slicesAria || t("na.guide.slicesAria", "Diagram slice"),
    inspectorAria: optLabels.inspectorAria || t("na.guide.inspectorAria", "Node inspector"),
    emptyHint: optLabels.emptyHint || t("na.guide.emptyHint", "Select any card to inspect details and highlight its path."),
  });
  let labels = resolveLabels(options.labels, options);

  let guideDoc = initialDoc;
  let activeViewId = options.initialViewId || guideDoc?.views?.[0]?.id || "default";
  let activeSliceId = options.initialSliceId || guideDoc?.slices?.[0]?.id || null;
  let activeNodeId = options.initialNodeId || null;
  let activeFlowId = null;
  let inspectorCollapsed = Boolean(options.inspectorCollapsed);

  let tx = 0;
  let ty = 0;
  let scale = 1;
  let flowTimer = null;
  let disposed = false;

  const markerPrefix = createNaId("na-g-mk");
  const nodeElements = new Map();
  const renderedEdgeRoutes = new Map();
  let roUnbinds = [];

  container.replaceChildren();
  const root = el(doc, "div", "na-guide");
  root.setAttribute("role", "region");
  root.setAttribute("aria-label", guideDoc?.title || "Interactive Help Guide");

  // Header
  const head = el(doc, "div", "na-guide-head");
  const headLeft = el(doc, "div", "na-guide-head-left");
  const titleEl = el(doc, "h2", "na-guide-title", guideDoc?.title || "");
  const viewsEl = el(doc, "div", "na-guide-views");
  viewsEl.setAttribute("role", "group");
  viewsEl.setAttribute("aria-label", labels.viewsAria);
  const slicesEl = el(doc, "div", "na-guide-slices");
  slicesEl.setAttribute("role", "group");
  slicesEl.setAttribute("aria-label", labels.slicesAria);
  headLeft.append(titleEl, viewsEl, slicesEl);

  const headRight = el(doc, "div", "na-guide-head-right");
  const zoomGroup = el(doc, "div", "na-guide-zoom-group");
  const zoomOutBtn = el(doc, "button", "na-guide-zoom-btn");
  zoomOutBtn.type = "button";
  zoomOutBtn.setAttribute("aria-label", labels.zoomOut);
  zoomOutBtn.dataset.tooltip = labels.zoomOut;
  zoomOutBtn.appendChild(renderNaIcon(doc, "ti-minus"));

  const zoomResetBtn = el(doc, "button", "na-guide-zoom-btn na-guide-zoom-readout", "100%");
  zoomResetBtn.type = "button";
  zoomResetBtn.setAttribute("aria-label", labels.zoomReset);
  zoomResetBtn.dataset.tooltip = labels.zoomReset;

  const zoomInBtn = el(doc, "button", "na-guide-zoom-btn");
  zoomInBtn.type = "button";
  zoomInBtn.setAttribute("aria-label", labels.zoomIn);
  zoomInBtn.dataset.tooltip = labels.zoomIn;
  zoomInBtn.appendChild(renderNaIcon(doc, "ti-plus"));

  const fitBtn = el(doc, "button", "na-guide-zoom-btn");
  fitBtn.type = "button";
  fitBtn.setAttribute("aria-label", labels.fit);
  fitBtn.dataset.tooltip = labels.fitTip;
  fitBtn.appendChild(renderNaIcon(doc, "ti-maximize"));

  zoomGroup.append(zoomOutBtn, zoomResetBtn, zoomInBtn, fitBtn);

  const replayBtn = el(doc, "button", "na-guide-replay");
  replayBtn.type = "button";
  const replayLabelSpan = el(doc, "span", "", labels.replay);
  replayBtn.dataset.tooltip = labels.replayTip;
  replayBtn.append(renderNaIcon(doc, "ti-player-play"), replayLabelSpan);

  const inspectorToggleBtn = el(doc, "button", "na-guide-inspector-toggle");
  inspectorToggleBtn.type = "button";
  const syncInspectorToggle = () => {
    root.classList.toggle("is-inspector-collapsed", inspectorCollapsed);
    inspectorToggleBtn.setAttribute("aria-pressed", String(!inspectorCollapsed));
    const tip = inspectorCollapsed ? labels.expandInspector : labels.collapseInspector;
    inspectorToggleBtn.setAttribute("aria-label", tip);
    inspectorToggleBtn.dataset.tooltip = tip;
    inspectorToggleBtn.replaceChildren(
      renderNaIcon(doc, inspectorCollapsed ? "ti-layout-sidebar-right-expand" : "ti-layout-sidebar-right-collapse")
    );
  };
  syncInspectorToggle();

  headRight.append(zoomGroup, replayBtn, inspectorToggleBtn);
  head.append(headLeft, headRight);

  // Body
  const body = el(doc, "div", "na-guide-body");
  const stageCol = el(doc, "div", "na-guide-stage-col");
  const summaryEl = el(doc, "p", "na-guide-summary");
  const viewport = el(doc, "div", "na-guide-viewport");
  const pan = el(doc, "div", "na-guide-pan");
  const stage = el(doc, "div", "na-guide-stage");
  const grid = el(doc, "div", "na-guide-grid");
  const svg = svgEl(doc, "svg", { class: "na-guide-svg", "aria-hidden": "true" });
  const defs = svgEl(doc, "defs");
  const baseLayer = svgEl(doc, "g", { class: "na-guide-base-layer" });
  const fxLayer = svgEl(doc, "g", { class: "na-guide-fx-layer", "data-role": "fx-layer" });
  svg.append(defs, baseLayer, fxLayer);

  stage.append(grid, svg);
  pan.appendChild(stage);
  viewport.appendChild(pan);
  stageCol.append(summaryEl, viewport);

  const inspector = el(doc, "aside", "na-guide-inspector");
  inspector.setAttribute("aria-label", labels.inspectorAria);
  const applyLabels = () => {
    viewsEl.setAttribute("aria-label", labels.viewsAria);
    slicesEl.setAttribute("aria-label", labels.slicesAria);
    inspector.setAttribute("aria-label", labels.inspectorAria);
    zoomOutBtn.setAttribute("aria-label", labels.zoomOut);
    zoomOutBtn.dataset.tooltip = labels.zoomOut;
    zoomResetBtn.setAttribute("aria-label", labels.zoomReset);
    zoomResetBtn.dataset.tooltip = labels.zoomReset;
    zoomInBtn.setAttribute("aria-label", labels.zoomIn);
    zoomInBtn.dataset.tooltip = labels.zoomIn;
    fitBtn.setAttribute("aria-label", labels.fit);
    fitBtn.dataset.tooltip = labels.fitTip;
    replayLabelSpan.textContent = labels.replay;
    replayBtn.dataset.tooltip = labels.replayTip;
    syncInspectorToggle();
  };
  body.append(stageCol, inspector);
  root.append(head, body);
  container.appendChild(root);

  function getActiveView() {
    const views = guideDoc?.views || [];
    if (views.length === 0) return { id: "default", title: "", layout: "swimlanes" };
    return views.find((v) => v.id === activeViewId) || views[0];
  }

  function getActiveSlice() {
    const slices = guideDoc?.slices || [];
    if (!activeSliceId) return null;
    return slices.find((s) => s.id === activeSliceId) || null;
  }

  function getVisibleNodes() {
    const view = getActiveView();
    const all = guideDoc?.nodes || [];
    return all.filter((n) => !n.viewIds || n.viewIds.length === 0 || n.viewIds.includes(view.id));
  }

  function getVisibleEdges(visibleNodeSet) {
    return (guideDoc?.edges || []).filter((e) => visibleNodeSet.has(e.from) && visibleNodeSet.has(e.to));
  }

  function findFlowForNodeOrId(id) {
    const flows = guideDoc?.flows || [];
    if (!id) return null;
    return flows.find((f) => f.id === id) || flows.find((f) => f.triggerNodeId === id) || null;
  }

  function applyTransform() {
    pan.style.transform = `translate(${Math.round(tx)}px, ${Math.round(ty)}px)`;
    stage.style.zoom = `${scale.toFixed(4)}`;
    zoomResetBtn.textContent = `${Math.round(scale * 100)}%`;
  }

  function fitStage() {
    if (disposed) return;
    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    const size = getLogicalStageSize();
    const sw = Math.max(1, size.w);
    const sh = Math.max(1, size.h);
    if (vw < 40 || vh < 40) {
      tx = 0;
      ty = 0;
      scale = 1;
      applyTransform();
      return;
    }
    const pad = 14;
    const fitScale = clamp(Math.min((vw - pad * 2) / sw, (vh - pad * 2) / sh), MIN_ZOOM, 1.05);
    scale = fitScale;
    tx = (vw - sw * scale) / 2;
    ty = Math.max(pad, Math.min(28, (vh - sh * scale) / 2));
    applyTransform();
  }

  function zoomAt(factor, clientX, clientY) {
    const vRect = viewport.getBoundingClientRect();
    const px = (clientX ?? vRect.left + vRect.width / 2) - vRect.left;
    const py = (clientY ?? vRect.top + vRect.height / 2) - vRect.top;
    const nextScale = clamp(scale * factor, MIN_ZOOM, MAX_ZOOM);
    const modelX = (px - tx) / scale;
    const modelY = (py - ty) / scale;
    scale = nextScale;
    tx = px - modelX * scale;
    ty = py - modelY * scale;
    applyTransform();
  }

  function ensureArrowMarker(tone) {
    const t = normalizeTone(tone);
    const id = `${markerPrefix}-${t}`;
    if (defs.querySelector(`#${id}`)) return id;
    const marker = svgEl(doc, "marker", {
      id,
      viewBox: "0 0 10 10",
      refX: "8.2",
      refY: "5",
      markerWidth: "6.5",
      markerHeight: "6.5",
      orient: "auto-start-reverse",
    });
    const path = svgEl(doc, "path", {
      d: "M 1 1.5 L 9 5 L 1 8.5 z",
      fill: `var(--na-tone-solid, ${TONE_HEX_FALLBACK[t]})`,
    });
    marker.appendChild(path);
    defs.appendChild(marker);
    return id;
  }

  function measureRelativeToStage(elNode) {
    let x = 0;
    let y = 0;
    let cur = elNode;
    let reachedStage = false;
    while (cur) {
      x += cur.offsetLeft;
      y += cur.offsetTop;
      const parent = cur.offsetParent;
      if (!parent) break;
      if (parent === stage) {
        x += parent.clientLeft;
        y += parent.clientTop;
        reachedStage = true;
        break;
      }
      x += parent.clientLeft;
      y += parent.clientTop;
      cur = parent;
    }
    if (reachedStage) {
      return { x, y, w: elNode.offsetWidth, h: elNode.offsetHeight };
    }
    const stageRect = stage.getBoundingClientRect();
    const r = elNode.getBoundingClientRect();
    const invScale = scale > 0.001 ? 1 / scale : 1;
    return {
      x: (r.left - stageRect.left) * invScale,
      y: (r.top - stageRect.top) * invScale,
      w: r.width * invScale,
      h: r.height * invScale,
    };
  }

  function measureNodeRects() {
    const rects = new Map();
    for (const [id, nodeEl] of nodeElements.entries()) {
      const box = measureRelativeToStage(nodeEl);
      rects.set(id, { id, ...box });
    }
    return rects;
  }

  function measureExtraObstacles() {
    const extra = [];
    grid.querySelectorAll(".na-guide-orbit-center, .na-guide-contour-tag, .na-guide-col-head").forEach((nodeEl) => {
      const box = measureRelativeToStage(nodeEl);
      if (box.w > 0 && box.h > 0) {
        extra.push(box);
      }
    });
    return extra;
  }

  function getLogicalStageSize() {
    return {
      w: Math.max(1, stage.offsetWidth),
      h: Math.max(1, stage.offsetHeight),
    };
  }

  function clearFx() {
    if (flowTimer) {
      clearTimeout(flowTimer);
      flowTimer = null;
    }
    fxLayer.replaceChildren();
    svg.classList.remove("has-fx");
    for (const nodeEl of nodeElements.values()) {
      nodeEl.classList.remove("is-target", "is-target-flash");
    }
  }

  function redrawEdges() {
    if (disposed) return;
    const view = getActiveView();
    const visibleNodes = getVisibleNodes();
    const visibleNodeSet = new Set(visibleNodes.map((n) => n.id));
    const visibleEdges = getVisibleEdges(visibleNodeSet);
    const slice = getActiveSlice();
    const sliceEdgeSet = slice?.edgeIds?.length ? new Set(slice.edgeIds) : null;
    const rects = measureNodeRects();
    const obstacles = [...rects.values()];
    const pillObstacles = [...obstacles, ...measureExtraObstacles()];
    const size = getLogicalStageSize();
    svg.setAttribute("viewBox", `0 0 ${size.w} ${size.h}`);
    svg.setAttribute("width", String(size.w));
    svg.setAttribute("height", String(size.h));

    baseLayer.replaceChildren();
    renderedEdgeRoutes.clear();

    // Two-pass crossing-free port assignment along card sides.
    const portAssignments = assignGuidePorts(visibleEdges, rects);

    // Count parallel edges per (from<->to) pair for gentle lane spreading.
    const pairCount = new Map();
    const pairIdx = new Map();
    for (const e of visibleEdges) {
      const k = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
      pairCount.set(k, (pairCount.get(k) || 0) + 1);
    }

    const pills = [];
    const edgeMeta = [];
    const routing = view.edgeRouting === "curved" || view.layout === "orbit" ? "curved" : "orthogonal";

    for (const e of visibleEdges) {
      const fromRect = rects.get(e.from);
      const toRect = rects.get(e.to);
      if (!fromRect || !toRect) continue;
      const pk = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
      const idx = pairIdx.get(pk) || 0;
      pairIdx.set(pk, idx + 1);
      const count = pairCount.get(pk) || 1;
      const ports = portAssignments.get(e.id);
      const sideSpread = ports && (ports.fromCount > 1 || ports.toCount > 1)
        ? ((ports.fromIndex - (ports.fromCount - 1) / 2) + (ports.toIndex - (ports.toCount - 1) / 2)) * 0.45
        : 0;
      const parallelOffset = count > 1 ? idx - (count - 1) / 2 : sideSpread;

      const route = routeGuideEdge(fromRect, toRect, obstacles, {
        routing: e.routing === "curved" ? "curved" : e.routing === "orthogonal" ? "orthogonal" : routing,
        fromSide: ports?.fromSide ?? e.fromSide,
        toSide: ports?.toSide ?? e.toSide,
        fromIndex: ports?.fromIndex ?? 0,
        fromCount: ports?.fromCount ?? 1,
        toIndex: ports?.toIndex ?? 0,
        toCount: ports?.toCount ?? 1,
        parallelOffset,
      });
      renderedEdgeRoutes.set(e.id, { edge: e, route });

      const tone = normalizeTone(e.tone || guideDoc?.nodes?.find((n) => n.id === e.from)?.tone || "blue");
      const markerId = ensureArrowMarker(tone);
      const dimmed = sliceEdgeSet ? !sliceEdgeSet.has(e.id) : false;

      const halo = svgEl(doc, "path", { d: route.d, class: "na-guide-edge-halo" });
      const line = svgEl(doc, "path", {
        d: route.d,
        class: `na-guide-edge-line${e.dashed ? " is-dashed" : ""}${dimmed ? " is-dimmed" : ""}`,
        "data-edge-id": e.id,
        "data-na-tone": tone,
        stroke: `var(--na-tone-solid, ${TONE_HEX_FALLBACK[tone]})`,
        "marker-end": `url(#${markerId})`,
      });
      baseLayer.append(halo, line);

      if (e.label) {
        const pm = measurePillMetrics(win, root, e.label);
        pills.push({
          id: e.id,
          x: route.labelX,
          y: route.labelY,
          w: pm.w,
          h: pm.h,
          baselineOffset: pm.baselineOffset,
          label: e.label,
          tone,
          dimmed,
        });
      }
      edgeMeta.push({ edge: e, route, tone, dimmed });
    }

    const placedPills = resolvePillPlacements(pills, pillObstacles, { cardPadding: 5, pillPadding: 4 });
    const pillById = new Map(pills.map((p) => [p.id, p]));
    for (const p of placedPills) {
      const src = pillById.get(p.id);
      const g = svgEl(doc, "g", {
        class: `na-guide-edge-pill${src?.dimmed ? " is-dimmed" : ""}`,
        "data-edge-pill": p.id,
        "data-na-tone": p.tone,
      });
      g.appendChild(svgEl(doc, "rect", {
        x: p.x.toFixed(1),
        y: p.y.toFixed(1),
        width: p.w.toFixed(1),
        height: p.h.toFixed(1),
        rx: (p.h / 2).toFixed(1),
        class: "na-guide-edge-pill-bg",
        stroke: `var(--na-tone-border, ${TONE_HEX_FALLBACK[p.tone]})`,
      }));
      const txt = svgEl(doc, "text", {
        x: p.cx.toFixed(1),
        y: (p.cy + (src?.baselineOffset ?? 3.5)).toFixed(1),
        "text-anchor": "middle",
        class: "na-guide-edge-pill-text",
        fill: `var(--na-tone-ink, ${TONE_HEX_FALLBACK[p.tone]})`,
      });
      txt.textContent = p.label;
      g.appendChild(txt);
      baseLayer.appendChild(g);
    }

    // Keep FX rings aligned after layout resize
    if (activeFlowId) {
      renderFxLayer(activeFlowId, false);
    } else if (activeNodeId && nodeElements.has(activeNodeId)) {
      renderSelectionRing(activeNodeId);
    }

    void edgeMeta;
  }

  function renderSelectionRing(nodeId) {
    fxLayer.replaceChildren();
    svg.classList.remove("has-fx");
    const rects = measureNodeRects();
    const r = rects.get(nodeId);
    const node = (guideDoc?.nodes || []).find((n) => n.id === nodeId);
    if (!r || !node) return;
    const tone = normalizeTone(node.tone);
    const ring = svgEl(doc, "rect", {
      x: (r.x - 4).toFixed(1),
      y: (r.y - 4).toFixed(1),
      width: (r.w + 8).toFixed(1),
      height: (r.h + 8).toFixed(1),
      rx: "10",
      class: "na-guide-target-ring",
      "data-na-tone": tone,
      "data-target-ring": nodeId,
      stroke: `var(--na-tone-solid, ${TONE_HEX_FALLBACK[tone]})`,
    });
    fxLayer.appendChild(ring);
  }

  function renderFxLayer(flowOrNodeId, animate = true) {
    clearFx();
    const flow = findFlowForNodeOrId(flowOrNodeId);
    if (!flow) {
      if (nodeElements.has(flowOrNodeId)) {
        activeFlowId = null;
        renderSelectionRing(flowOrNodeId);
      }
      return;
    }

    activeFlowId = flow.id;
    const tone = normalizeTone(flow.tone || (guideDoc?.nodes || []).find((n) => n.id === flow.triggerNodeId)?.tone || "blue");
    const color = `var(--na-tone-solid, ${TONE_HEX_FALLBACK[tone]})`;
    const reduced = !animate || isReducedMotion(win);
    const steps = [...(flow.steps || [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    const rects = measureNodeRects();
    const obstacles = [...rects.values()];
    const pillObstacles = [...obstacles, ...measureExtraObstacles()];

    const activeSteps = steps.filter((s) => renderedEdgeRoutes.has(s.edgeId));
    if (activeSteps.length > 0) {
      svg.classList.add("has-fx");
    }

    const fxPills = [];
    activeSteps.forEach((step, idx) => {
      const entry = renderedEdgeRoutes.get(step.edgeId);
      if (!entry) return;
      const { edge, route } = entry;
      const dashed = step.dashed ?? edge.dashed ?? false;
      const glow = svgEl(doc, "path", {
        d: route.d,
        class: "na-guide-fx-glow",
        "data-na-tone": tone,
        stroke: color,
      });
      const markerId = ensureArrowMarker(tone);
      const line = svgEl(doc, "path", {
        d: route.d,
        class: `na-guide-fx-line${dashed ? " is-dashed" : ""}`,
        "data-na-tone": tone,
        stroke: color,
        "marker-end": `url(#${markerId})`,
      });
      fxLayer.append(glow, line);

      if (!reduced && typeof line.animate === "function" && typeof line.getTotalLength === "function") {
        let len = 120;
        try {
          len = line.getTotalLength();
        } catch {
          len = 120;
        }
        const delay = idx * 95;
        const dur = Math.max(380, Math.min(780, len * 1.0));
        if (!dashed) {
          line.style.strokeDasharray = String(len);
          line.style.strokeDashoffset = String(len);
          line.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], {
            duration: dur,
            delay,
            easing: "cubic-bezier(.22,.8,.28,1)",
            fill: "forwards",
          });
        } else {
          line.style.opacity = "0";
          line.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay, fill: "forwards" });
        }
        glow.style.strokeDasharray = String(len);
        glow.style.strokeDashoffset = String(len);
        glow.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], {
          duration: dur,
          delay,
          easing: "cubic-bezier(.22,.8,.28,1)",
          fill: "forwards",
        });

        const comet = svgEl(doc, "circle", {
          r: "5",
          class: "na-guide-comet",
          "data-na-tone": tone,
          fill: color,
        });
        comet.appendChild(svgEl(doc, "animateMotion", {
          dur: `${(dur / 1000).toFixed(2)}s`,
          begin: `${(delay / 1000).toFixed(2)}s`,
          fill: "freeze",
          path: route.d,
          calcMode: "spline",
          keySplines: "0.22 0.8 0.28 1",
          keyTimes: "0;1",
        }));
        fxLayer.appendChild(comet);
      }

      const label = step.overrideLabel || edge.label;
      if (label) {
        const pm = measurePillMetrics(win, root, label);
        fxPills.push({
          id: `fx-${edge.id}`,
          x: route.labelX,
          y: route.labelY,
          w: pm.w,
          h: pm.h + 1,
          baselineOffset: pm.baselineOffset,
          label,
          tone,
        });
      }
    });

    const placedFx = resolvePillPlacements(fxPills, pillObstacles, { cardPadding: 5, pillPadding: 4 });
    const fxPillById = new Map(fxPills.map((p) => [p.id, p]));
    for (const p of placedFx) {
      const srcFx = fxPillById.get(p.id);
      const g = svgEl(doc, "g", { "data-na-tone": p.tone });
      g.appendChild(svgEl(doc, "rect", {
        x: p.x.toFixed(1),
        y: p.y.toFixed(1),
        width: p.w.toFixed(1),
        height: p.h.toFixed(1),
        rx: (p.h / 2).toFixed(1),
        class: "na-guide-fx-pill-bg",
        stroke: color,
      }));
      const txt = svgEl(doc, "text", {
        x: p.cx.toFixed(1),
        y: (p.cy + (srcFx?.baselineOffset ?? 3.5)).toFixed(1),
        "text-anchor": "middle",
        class: "na-guide-fx-pill-text",
        fill: `var(--na-tone-ink, ${TONE_HEX_FALLBACK[p.tone]})`,
      });
      txt.textContent = p.label;
      g.appendChild(txt);
      fxLayer.appendChild(g);
    }

    const highlightTargets = () => {
      if (disposed) return;
      const targets = new Set(flow.targetNodeIds || []);
      if (flow.triggerNodeId) targets.add(flow.triggerNodeId);
      for (const tid of targets) {
        const nodeEl = nodeElements.get(tid);
        const r = rects.get(tid);
        if (!nodeEl || !r) continue;
        nodeEl.classList.add("is-target");
        if (!reduced) nodeEl.classList.add("is-target-flash");
        const ring = svgEl(doc, "rect", {
          x: (r.x - 4).toFixed(1),
          y: (r.y - 4).toFixed(1),
          width: (r.w + 8).toFixed(1),
          height: (r.h + 8).toFixed(1),
          rx: "10",
          class: "na-guide-target-ring",
          "data-na-tone": tone,
          "data-target-ring": tid,
          stroke: color,
        });
        fxLayer.appendChild(ring);
      }
    };

    if (reduced || activeSteps.length === 0) {
      highlightTargets();
    } else {
      flowTimer = setTimeout(highlightTargets, 220);
    }
  }

  function renderInspector(node) {
    inspector.replaceChildren();
    if (!node) {
      const empty = el(doc, "p", "na-guide-lead", guideDoc?.summary || labels.emptyHint);
      inspector.appendChild(empty);
      replayBtn.disabled = true;
      return;
    }

    const tone = normalizeTone(node.tone);
    const variant = normalizeVariant(node.toneVariant);
    inspector.dataset.naTone = tone;
    inspector.dataset.naToneVariant = variant;

    const info = node.inspector || {};
    const badgeText = info.badge || node.stepLabel || node.title;
    const badge = el(doc, "span", "na-guide-badge", badgeText);
    badge.dataset.naTone = tone;
    badge.dataset.naToneVariant = variant;
    inspector.appendChild(badge);

    inspector.appendChild(el(doc, "h3", "na-guide-inspector-title", info.title || node.title));
    if (info.code || node.code) {
      inspector.appendChild(el(doc, "code", "na-guide-inspector-code", info.code || node.code));
    }
    if (info.lead || node.summary) {
      inspector.appendChild(el(doc, "p", "na-guide-lead", info.lead || node.summary));
    }
    if (info.impact) {
      const box = el(doc, "div", "na-guide-impact");
      box.dataset.naTone = tone;
      box.append(el(doc, "strong", "", labels.impactTitle), el(doc, "span", "", info.impact));
      inspector.appendChild(box);
    }
    if (info.points?.length) {
      const ul = el(doc, "ul", "na-guide-points");
      for (const pt of info.points) {
        ul.appendChild(el(doc, "li", "", pt));
      }
      inspector.appendChild(ul);
    }
    if (info.developerNotes?.length) {
      const dev = el(doc, "div", "na-guide-dev");
      dev.appendChild(el(doc, "strong", "", labels.devTitle));
      const ul = el(doc, "ul");
      for (const note of info.developerNotes) {
        ul.appendChild(el(doc, "li", "", note));
      }
      dev.appendChild(ul);
      inspector.appendChild(dev);
    }
    if (info.actions?.length) {
      const actions = el(doc, "div", "na-guide-actions");
      for (const act of info.actions) {
        const hasHref = Boolean(act.href);
        const link = el(doc, hasHref ? "a" : "button", "na-guide-action-link");
        if (hasHref) {
          link.href = act.href;
        } else {
          link.type = "button";
        }
        link.appendChild(el(doc, "span", "", act.label));
        const iconNode = renderNaIcon(doc, act.icon || "ti-arrow-right");
        if (iconNode) link.appendChild(iconNode);
        link.addEventListener("click", (ev) => {
          if (typeof callbacks.onActionClick === "function") {
            if (!hasHref || act.intercept) ev.preventDefault();
            callbacks.onActionClick({ actionKey: act.actionKey || act.href || act.label, href: act.href || null, label: act.label, nodeId: node.id });
          }
        });
        actions.appendChild(link);
      }
      inspector.appendChild(actions);
    }

    replayBtn.disabled = !findFlowForNodeOrId(node.id);
  }

  function buildNodeCard(node, sliceNodeSet) {
    const tone = normalizeTone(node.tone);
    const variant = normalizeVariant(node.toneVariant);
    const card = el(doc, "div", "na-guide-node");
    card.setAttribute("role", "button");
    card.tabIndex = 0;
    card.dataset.nodeId = node.id;
    card.dataset.naTone = tone;
    card.dataset.naToneVariant = variant;
    if (node.orbitSlot) card.dataset.orbitSlot = node.orbitSlot;
    if (node.customHue) card.style.setProperty("--na-guide-hue", node.customHue);
    if (node.customMix) card.style.setProperty("--na-guide-mix", String(node.customMix));
    if (sliceNodeSet && !sliceNodeSet.has(node.id)) card.classList.add("is-dimmed");
    if (node.id === activeNodeId) card.classList.add("is-selected");

    const headRow = el(doc, "div", "na-guide-node-head");
    const iconBox = el(doc, "span", "na-guide-node-icon");
    const iconNode = renderNaIcon(doc, node.icon || "ti-shape");
    if (iconNode) iconBox.appendChild(iconNode);
    headRow.appendChild(iconBox);
    if (node.stepLabel) {
      headRow.appendChild(el(doc, "span", "na-guide-node-step", node.stepLabel));
    }
    card.appendChild(headRow);
    card.appendChild(el(doc, "span", "na-guide-node-title", node.title));
    if (node.code) {
      card.appendChild(el(doc, "code", "na-guide-node-code", node.code));
    }
    if (node.summary) {
      card.appendChild(el(doc, "p", "na-guide-node-summary", node.summary));
    }
    if (node.chips?.length) {
      const chipsWrap = el(doc, "div", "na-guide-chips");
      for (const ch of node.chips) {
        chipsWrap.appendChild(el(doc, "span", "na-guide-chip", ch));
      }
      card.appendChild(chipsWrap);
    }
    if (node.inspector?.actions?.length) {
      const actionsWrap = el(doc, "div", "na-guide-node-actions");
      for (const act of node.inspector.actions) {
        const hasHref = Boolean(act.href);
        const cta = el(doc, hasHref ? "a" : "button", "na-guide-node-cta");
        if (hasHref) {
          cta.href = act.href;
        } else {
          cta.type = "button";
        }
        cta.appendChild(el(doc, "span", "", act.label));
        const ctaIcon = renderNaIcon(doc, act.icon || "ti-arrow-right");
        if (ctaIcon) cta.appendChild(ctaIcon);
        cta.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (typeof callbacks.onActionClick === "function") {
            if (!hasHref || act.intercept) ev.preventDefault();
            callbacks.onActionClick({ actionKey: act.actionKey || act.href || act.label, href: act.href || null, label: act.label, nodeId: node.id });
          }
        });
        actionsWrap.appendChild(cta);
      }
      card.appendChild(actionsWrap);
    }

    card.addEventListener("click", () => selectNode(node.id, true));
    card.addEventListener("keydown", (ev) => {
      if (ev.target !== card) return;
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        selectNode(node.id, true);
      }
    });
    nodeElements.set(node.id, card);
    return card;
  }

  function renderHeader() {
    titleEl.textContent = guideDoc?.title || "";
    const views = guideDoc?.views || [];
    viewsEl.replaceChildren();
    if (views.length <= 1) {
      viewsEl.hidden = true;
    } else {
      viewsEl.hidden = false;
      for (const v of views) {
        const btn = el(doc, "button", "na-guide-seg-btn", v.title);
        btn.type = "button";
        btn.setAttribute("aria-pressed", String(v.id === activeViewId));
        if (v.tooltip) btn.dataset.tooltip = v.tooltip;
        btn.addEventListener("click", () => selectView(v.id));
        viewsEl.appendChild(btn);
      }
    }

    const slices = guideDoc?.slices || [];
    slicesEl.replaceChildren();
    if (slices.length === 0) {
      slicesEl.hidden = true;
    } else {
      slicesEl.hidden = false;
      for (const s of slices) {
        const btn = el(doc, "button", "na-guide-seg-btn", s.title);
        btn.type = "button";
        btn.setAttribute("aria-pressed", String(s.id === activeSliceId));
        if (s.tooltip) btn.dataset.tooltip = s.tooltip;
        btn.addEventListener("click", () => selectSlice(s.id));
        slicesEl.appendChild(btn);
      }
    }
  }

  function unbindObservers() {
    for (const unbind of roUnbinds) unbind();
    roUnbinds = [];
  }

  function renderScene(refit = false) {
    unbindObservers();
    nodeElements.clear();
    grid.replaceChildren();
    clearFx();

    const view = getActiveView();
    const slice = getActiveSlice();
    const sliceNodeSet = slice?.nodeIds?.length ? new Set(slice.nodeIds) : null;
    summaryEl.textContent = slice?.summary || view.summary || guideDoc?.summary || "";
    summaryEl.hidden = !summaryEl.textContent;

    const visibleNodes = getVisibleNodes();
    if (!activeNodeId || !visibleNodes.some((n) => n.id === activeNodeId)) {
      activeNodeId = visibleNodes[0]?.id || null;
    }

    const layout = view.layout === "orbit" ? "orbit" : "swimlanes";
    grid.dataset.layout = layout;

    if (layout === "orbit") {
      grid.style.gridTemplateColumns = "";
      const leftCol = el(doc, "div", "na-guide-orbit-side");
      const rightCol = el(doc, "div", "na-guide-orbit-side");
      const ring = el(doc, "div", "na-guide-orbit-ring");
      if (view.centerTitle || guideDoc?.title) {
        ring.appendChild(el(doc, "div", "na-guide-orbit-center", view.centerTitle || guideDoc.title));
      }
      for (const node of visibleNodes) {
        const card = buildNodeCard(node, sliceNodeSet);
        const slot = String(node.orbitSlot || "").toLowerCase();
        if (slot === "entry") {
          leftCol.appendChild(card);
        } else if (slot === "exit") {
          rightCol.appendChild(card);
        } else {
          ring.appendChild(card);
        }
      }
      grid.append(leftCol, ring, rightCol);
    } else {
      const cols = guideDoc?.columns || [];
      const colCount = Math.max(1, cols.length || Math.max(1, ...visibleNodes.map((n) => (n.colIndex ?? 1) + (n.colSpan ?? 1) - 1)));
      grid.style.gridTemplateColumns = `repeat(${colCount}, minmax(13.5em, 18em))`;

      const colIndexById = new Map();
      cols.forEach((c, idx) => {
        const ci = idx + 1;
        colIndexById.set(c.id, ci);
        const colHead = el(doc, "div", "na-guide-col-head");
        colHead.style.gridColumn = `${ci}`;
        colHead.style.gridRow = "1";
        if (c.number) {
          colHead.appendChild(el(doc, "span", "na-guide-col-num", c.number));
        }
        colHead.appendChild(el(doc, "span", "na-guide-col-title", c.title));
        grid.appendChild(colHead);
      });

      const contours = guideDoc?.contours || [];
      const contourEls = new Map();
      const contourBodies = new Map();
      const hasCols = cols.length > 0;
      const baseRowOffset = hasCols ? 2 : 1;

      // Create contour containers
      for (const c of contours) {
        const box = el(doc, "div", "na-guide-contour");
        box.dataset.contourId = c.id;
        box.dataset.naTone = normalizeTone(c.tone);
        if (c.parentContourId) box.dataset.parent = c.parentContourId;
        box.appendChild(el(doc, "span", "na-guide-contour-tag", c.title));
        const bodyGrid = el(doc, "div", "na-guide-contour-body");
        const innerCols = Math.max(1, c.colSpan ?? colCount);
        bodyGrid.style.gridTemplateColumns = `repeat(${innerCols}, minmax(12.5em, 1fr))`;
        box.appendChild(bodyGrid);
        contourEls.set(c.id, box);
        contourBodies.set(c.id, bodyGrid);
      }

      // Nest contours or attach top-level contours to main grid
      for (const c of contours) {
        const box = contourEls.get(c.id);
        if (c.parentContourId && contourBodies.has(c.parentContourId)) {
          const parentColSpan = Math.max(1, c.colSpan ?? 1);
          box.style.gridColumn = `${c.col ?? 1} / span ${parentColSpan}`;
          if (c.row) box.style.gridRow = `${c.row}`;
          contourBodies.get(c.parentContourId).appendChild(box);
        } else {
          const span = Math.max(1, c.colSpan ?? colCount);
          const colStart = clamp(c.col ?? 1, 1, colCount);
          box.style.gridColumn = `${colStart} / span ${Math.min(span, colCount - colStart + 1)}`;
          if (c.row) box.style.gridRow = `${c.row + baseRowOffset - 1}`;
          grid.appendChild(box);
        }
      }

      // Place nodes inside contours or directly on the grid
      for (const node of visibleNodes) {
        const card = buildNodeCard(node, sliceNodeSet);
        const targetBody = node.contourId && contourBodies.has(node.contourId) ? contourBodies.get(node.contourId) : grid;
        const cStart = node.colIndex ?? (node.col && colIndexById.has(node.col) ? colIndexById.get(node.col) : null);
        const cSpan = Math.max(1, node.colSpan ?? 1);
        if (cStart) {
          card.style.gridColumn = cSpan > 1 ? `${cStart} / span ${cSpan}` : `${cStart}`;
        }
        if (node.row) {
          const rowVal = targetBody === grid ? node.row + baseRowOffset - 1 : node.row;
          card.style.gridRow = `${rowVal}`;
        }
        targetBody.appendChild(card);
      }
    }

    const activeNode = visibleNodes.find((n) => n.id === activeNodeId) || null;
    renderInspector(activeNode);

    roUnbinds.push(observeResize(grid, () => redrawEdges()));
    for (const card of nodeElements.values()) {
      roUnbinds.push(observeResize(card, () => redrawEdges()));
    }

    const schedule = win.requestAnimationFrame || ((fn) => setTimeout(fn, 0));
    schedule(() => {
      if (disposed) return;
      if (refit) fitStage();
      redrawEdges();
    });
  }

  function selectView(viewId) {
    if (!viewId || viewId === activeViewId) return;
    activeViewId = viewId;
    activeFlowId = null;
    renderHeader();
    renderScene(true);
    callbacks.onViewChange?.(activeViewId);
  }

  function selectSlice(sliceId) {
    activeSliceId = sliceId || null;
    renderHeader();
    renderScene(false);
    callbacks.onSliceChange?.(activeSliceId);
  }

  function selectNode(nodeId, playAnimation = true) {
    const node = (guideDoc?.nodes || []).find((n) => n.id === nodeId);
    if (!node) return;
    activeNodeId = nodeId;
    for (const [id, elNode] of nodeElements.entries()) {
      elNode.classList.toggle("is-selected", id === nodeId);
    }
    renderInspector(node);
    if (playAnimation) {
      renderFxLayer(nodeId, true);
    } else {
      activeFlowId = null;
      renderSelectionRing(nodeId);
    }
    callbacks.onNodeSelect?.(nodeId);
  }

  function playFlow(id) {
    const target = id || activeNodeId;
    if (!target) return;
    renderFxLayer(target, true);
  }

  // Zoom / Pan handlers (plain mouse wheel zooms toward cursor; LMB drag pans)
  const onWheel = (ev) => {
    if (Math.abs(ev.deltaY) < 0.01) return;
    ev.preventDefault();
    zoomAt(ev.deltaY < 0 ? 1.12 : 1 / 1.12, ev.clientX, ev.clientY);
  };
  viewport.addEventListener("wheel", onWheel, { passive: false });

  const onDblClick = (ev) => {
    if (ev.target?.closest?.(".na-guide-node")) return;
    fitStage();
  };
  viewport.addEventListener("dblclick", onDblClick);

  const unbindPan = attachPointerDrag(viewport, {
    shouldStart: (ev) => !ev.target?.closest?.(".na-guide-node"),
    onStart: () => {
      viewport.classList.add("is-panning");
      return { startTx: tx, startTy: ty };
    },
    onMove: ({ totalDx, totalDy, context }) => {
      tx = context.startTx + totalDx;
      ty = context.startTy + totalDy;
      applyTransform();
    },
    onEnd: () => {
      viewport.classList.remove("is-panning");
    },
  });

  const unbindViewportRo = observeResize(viewport, () => redrawEdges());

  zoomOutBtn.addEventListener("click", () => zoomAt(1 / 1.15));
  zoomInBtn.addEventListener("click", () => zoomAt(1.15));
  zoomResetBtn.addEventListener("click", () => {
    scale = 1;
    tx = 24;
    ty = 20;
    applyTransform();
  });
  fitBtn.addEventListener("click", fitStage);
  replayBtn.addEventListener("click", () => playFlow(activeNodeId));
  inspectorToggleBtn.addEventListener("click", () => {
    inspectorCollapsed = !inspectorCollapsed;
    syncInspectorToggle();
    const schedule = win.requestAnimationFrame || ((fn) => setTimeout(fn, 0));
    schedule(() => {
      if (!disposed) redrawEdges();
    });
  });

  renderHeader();
  renderScene(true);

  return {
    update(nextDoc, nextOptions = {}) {
      const titleChanged = nextDoc?.title !== guideDoc?.title;
      if (nextOptions.labels) {
        labels = resolveLabels(nextOptions.labels, nextOptions);
        applyLabels();
      }
      guideDoc = nextDoc;
      if (nextOptions.viewId) activeViewId = nextOptions.viewId;
      else if (!(guideDoc?.views || []).some((v) => v.id === activeViewId)) activeViewId = guideDoc?.views?.[0]?.id || "default";
      if (nextOptions.sliceId !== undefined) activeSliceId = nextOptions.sliceId;
      else if (activeSliceId && !(guideDoc?.slices || []).some((s) => s.id === activeSliceId)) activeSliceId = guideDoc?.slices?.[0]?.id || null;
      activeFlowId = null;
      renderHeader();
      renderScene(Boolean(nextOptions.refit || titleChanged));
    },
    selectView,
    selectSlice,
    selectNode,
    playFlow,
    fit: fitStage,
    zoomBy: (factor) => zoomAt(factor),
    dispose() {
      disposed = true;
      clearFx();
      unbindObservers();
      unbindPan();
      unbindViewportRo();
      viewport.removeEventListener("wheel", onWheel);
      viewport.removeEventListener("dblclick", onDblClick);
      container.replaceChildren();
    },
  };
}
