import assert from "node:assert/strict";
import test from "node:test";
import {
  assignGuidePorts,
  computePortPoint,
  pickPortSide,
  resolvePillPlacements,
  routeGuideEdge,
  validateGuideDocument,
} from "../../../core/js/na-guide.mjs";

test("pickPortSide resolves facing sides automatically and respects explicit overrides", () => {
  const left = { id: "a", x: 0, y: 0, w: 180, h: 80 };
  const right = { id: "b", x: 300, y: 0, w: 180, h: 80 };
  const below = { id: "c", x: 0, y: 200, w: 180, h: 80 };

  assert.deepEqual(pickPortSide(left, right), { fromSide: "right", toSide: "left" });
  assert.deepEqual(pickPortSide(left, below), { fromSide: "bottom", toSide: "top" });
  assert.deepEqual(pickPortSide(left, right, "top", "top"), { fromSide: "top", toSide: "top" });
});

test("computePortPoint spreads multiple ports cleanly along a card edge", () => {
  const rect = { x: 100, y: 50, w: 200, h: 100 };
  const p0 = computePortPoint(rect, "right", 0, 2);
  const p1 = computePortPoint(rect, "right", 1, 2);
  assert.equal(p0.x, 300);
  assert.equal(p1.x, 300);
  assert.ok(p0.y < p1.y);
  assert.ok(p0.y > rect.y && p1.y < rect.y + rect.h);
});

test("routeGuideEdge produces orthogonal obstacle-avoiding paths and curved Bezier paths", () => {
  const a = { id: "a", x: 0, y: 100, w: 160, h: 80 };
  const blocker = { id: "mid", x: 220, y: 90, w: 160, h: 100 };
  const b = { id: "b", x: 440, y: 100, w: 160, h: 80 };

  const ortho = routeGuideEdge(a, b, [a, blocker, b], { routing: "orthogonal" });
  assert.ok(ortho.d.startsWith("M "));
  assert.ok(ortho.d.includes("Q ") || ortho.d.includes("L "));
  // Verify intermediate segments stay outside the blocking card
  const insideBlocker = ortho.points.some(
    (p) => p.x > blocker.x + 1 && p.x < blocker.x + blocker.w - 1 && p.y > blocker.y + 1 && p.y < blocker.y + blocker.h - 1
  );
  assert.equal(insideBlocker, false);

  const curved = routeGuideEdge(a, b, [a, b], { routing: "curved" });
  assert.ok(curved.d.includes(" C "));
  assert.ok(Number.isFinite(curved.labelX) && Number.isFinite(curved.labelY));
});

test("routeGuideEdge aligns single facing same-row cards of different heights into a straight upper horizontal line", () => {
  const shortCard = { id: "s", x: 0, y: 20, w: 180, h: 180 };
  const tallCard = { id: "t", x: 220, y: 20, w: 180, h: 230 };
  const route = routeGuideEdge(shortCard, tallCard, [shortCard, tallCard], { routing: "orthogonal" });
  assert.equal(route.points.length, 2);
  assert.equal(route.start.y, route.end.y);
  assert.ok(route.start.y < shortCard.y + shortCard.h * 0.45, `Expected upper band y, got ${route.start.y}`);
});

test("pickPortSide prefers vertical ports for vertically separated cross-row diagonal edges", () => {
  const row2Col2 = { id: "a", x: 220, y: 280, w: 180, h: 160 };
  const row1Col3 = { id: "b", x: 440, y: 20, w: 180, h: 160 };
  assert.deepEqual(pickPortSide(row2Col2, row1Col3), { fromSide: "top", toSide: "bottom" });
});

test("assignGuidePorts spreads and orders multiple edges on the same side to avoid crossings", () => {
  const rects = new Map([
    ["srcTop", { id: "srcTop", x: 0, y: 0, w: 140, h: 80 }],
    ["srcBot", { id: "srcBot", x: 0, y: 200, w: 140, h: 80 }],
    ["dst", { id: "dst", x: 300, y: 100, w: 140, h: 100 }],
  ]);
  const edges = [
    { id: "e-bot", from: "srcBot", to: "dst", fromSide: "right", toSide: "left" },
    { id: "e-top", from: "srcTop", to: "dst", fromSide: "right", toSide: "left" },
  ];
  const assigned = assignGuidePorts(edges, rects);
  assert.equal(assigned.get("e-top").toCount, 2);
  assert.equal(assigned.get("e-bot").toCount, 2);
  assert.equal(assigned.get("e-top").toIndex, 0);
  assert.equal(assigned.get("e-bot").toIndex, 1);
});

test("routeGuideEdge avoids horizontal stub backtracking on tight 24px gap", () => {
  const left = { id: "l", x: 0, y: 0, w: 180, h: 90 };
  const right = { id: "r", x: 204, y: 36, w: 180, h: 90 };
  const route = routeGuideEdge(left, right, [left, right], { routing: "orthogonal", fromSide: "right", toSide: "left" });
  for (let i = 1; i < route.points.length; i++) {
    assert.ok(
      route.points[i].x >= route.points[i - 1].x - 0.5,
      `Expected monotonic X without stub overshoot hook (saw ${route.points[i - 1].x} -> ${route.points[i].x})`
    );
  }
});

test("resolvePillPlacements separates overlapping pills from cards and from each other", () => {
  const cards = [{ id: "c1", x: 100, y: 100, w: 140, h: 60 }];
  const pills = [
    { id: "p1", x: 170, y: 130, w: 80, h: 20, label: "first", tone: "blue" },
    { id: "p2", x: 170, y: 130, w: 80, h: 20, label: "second", tone: "amber" },
  ];
  const placed = resolvePillPlacements(pills, cards, { cardPadding: 4, pillPadding: 3 });
  assert.equal(placed.length, 2);

  const overlaps = (a, b) =>
    a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  for (const p of placed) {
    assert.equal(overlaps(p, cards[0]), false, `Pill ${p.id} must not overlap card`);
  }
  assert.equal(overlaps(placed[0], placed[1]), false, "Pills must not overlap each other");
});

test("validateGuideDocument reports missing node and edge references", () => {
  const ok = validateGuideDocument({
    views: [{ id: "v1", title: "V" }],
    nodes: [{ id: "n1", title: "N1" }, { id: "n2", title: "N2" }],
    edges: [{ id: "e1", from: "n1", to: "n2" }],
    flows: [{ id: "f1", triggerNodeId: "n1", targetNodeIds: ["n2"], steps: [{ edgeId: "e1" }] }],
  });
  assert.equal(ok.length, 0);

  const bad = validateGuideDocument({
    views: [{ id: "v1", title: "V" }],
    nodes: [{ id: "n1", title: "N1" }],
    edges: [{ id: "e1", from: "n1", to: "missing" }],
    flows: [{ id: "f1", triggerNodeId: "n1", targetNodeIds: ["ghost"], steps: [{ edgeId: "bad-edge" }] }],
  });
  assert.ok(bad.some((e) => e.code === "edge.to_missing"));
  assert.ok(bad.some((e) => e.code === "flow.target_missing"));
  assert.ok(bad.some((e) => e.code === "flow.edge_missing"));
});
