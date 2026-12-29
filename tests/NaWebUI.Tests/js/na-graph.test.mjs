import assert from "node:assert/strict";
import test from "node:test";
import {
  chaikinClosed,
  closedCurveSvgPath,
  computeLayout,
  computePortAssignments,
  convexHull,
  getNodeShape,
  registerDockingStrategy,
  registerNodeShape,
  routeEdgePath,
} from "../../../core/js/na-graph.mjs";
import {
  findNearestSnapTarget,
  hitTestRegion,
  rectIntersectsBox,
} from "../../../core/js/na-graph-editor.mjs";

const MODES = ["layered", "radial", "grouped", "circular", "elastic"];

test("computeLayout supports all 5 modes and preserves pinned coordinates", () => {
  const nodes = [
    { id: "n1", group: "g1", x: 123, y: 456, pinned: true },
    { id: "n2", group: "g1" },
    { id: "n3", group: "g2" },
    { id: "n4", group: "g2" },
  ];
  const edges = [
    { from: "n1", to: "n2" },
    { from: "n2", to: "n3" },
    { from: "n3", to: "n4" },
  ];
  const regions = [
    { id: "g1", nodeIds: ["n1", "n2"] },
    { id: "g2", nodeIds: ["n3", "n4"] },
  ];

  for (const mode of MODES) {
    const result = computeLayout(nodes, edges, regions, mode);
    assert.equal(result.nodes.length, 4, `mode=${mode}`);
    assert.equal(result.positions.n1.x, 123, `pinned x must stay fixed in ${mode}`);
    assert.equal(result.positions.n1.y, 456, `pinned y must stay fixed in ${mode}`);
    for (const n of result.nodes) {
      assert.ok(Number.isFinite(n.x) && Number.isFinite(n.y), `non-finite position in ${mode}`);
    }
  }
});

test("convexHull, chaikinClosed, and closedCurveSvgPath produce smooth closed SVG contours", () => {
  const pts = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
    { x: 50, y: 50 }, // interior point
  ];
  const hull = convexHull(pts);
  assert.equal(hull.length, 4);

  const smooth = chaikinClosed(hull, 2);
  assert.equal(smooth.length, hull.length * 4);

  const path = closedCurveSvgPath(smooth);
  assert.ok(path.startsWith("M "));
  assert.ok(path.includes(" Q "));
  assert.ok(path.endsWith(" Z"));
});

test("routeEdgePath handles parallel fanning, self-loop, and obstacle avoidance", () => {
  const src = { id: "a", x: 0, y: 100, w: 120, h: 40 };
  const dst = { id: "b", x: 400, y: 100, w: 120, h: 40 };

  // Parallel fan
  const p0 = routeEdgePath(src, dst, [], 0, 2);
  const p1 = routeEdgePath(src, dst, [], 1, 2);
  assert.notEqual(p0.d, p1.d);
  assert.notEqual(p0.labelY, p1.labelY);
  assert.equal(p0.isSelfLoop, false);

  // Self-loop
  const selfLoop = routeEdgePath(src, src);
  assert.equal(selfLoop.isSelfLoop, true);
  assert.ok(selfLoop.d.startsWith("M "));
  assert.ok(selfLoop.d.includes(" C "));

  // Obstacle avoidance
  const obstacle = { x: 210, y: 90, w: 100, h: 60 };
  const clear = routeEdgePath(src, dst, []);
  const avoided = routeEdgePath(src, dst, [obstacle]);
  assert.equal(clear.hasObstacle, false);
  assert.equal(avoided.hasObstacle, true);
  assert.notEqual(clear.d, avoided.d);
  assert.ok(Math.abs(avoided.labelY - clear.labelY) > 20, "Edge should bow around obstacle");
});

test("elastic layout resolves zero overlaps when nodes have null coordinates", () => {
  const nodes = Array.from({ length: 8 }, (_, i) => ({
    id: `node-${i}`,
    label: `Node ${i}`,
    group: i < 4 ? "a" : "b",
    width: 156,
    height: 46,
    x: null,
    y: null,
    pinned: false,
  }));
  const edges = [
    { from: "node-0", to: "node-1" },
    { from: "node-1", to: "node-2" },
    { from: "node-1", to: "node-3" },
    { from: "node-2", to: "node-4" },
    { from: "node-3", to: "node-4" },
    { from: "node-4", to: "node-5" },
    { from: "node-4", to: "node-6" },
    { from: "node-5", to: "node-7" },
    { from: "node-6", to: "node-7" },
  ];
  const regions = [
    { id: "r1", nodeIds: ["node-2", "node-3", "node-4"] },
    { id: "r2", nodeIds: ["node-2", "node-3"] },
  ];
  const res = computeLayout(nodes, edges, regions, "elastic");
  for (let i = 0; i < res.nodes.length; i++) {
    for (let j = i + 1; j < res.nodes.length; j++) {
      const a = res.nodes[i];
      const b = res.nodes[j];
      const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      assert.ok(!(ox > 0 && oy > 0), `Overlap between ${a.id} and ${b.id}: ox=${ox}, oy=${oy}`);
    }
  }
});

test("computePortAssignments spreads, groups by-type, centers, and supports custom strategies", () => {
  const nodes = [
    { id: "s1", x: 0, y: 0, width: 120, height: 40 },
    { id: "s2", x: 0, y: 120, width: 120, height: 40 },
    { id: "s3", x: 0, y: 240, width: 120, height: 40 },
    { id: "dst", x: 300, y: 120, width: 120, height: 60 },
  ];
  const edges = [
    { id: "e1", from: "s1", to: "dst", status: "danger" },
    { id: "e2", from: "s2", to: "dst", status: "info" },
    { id: "e3", from: "s3", to: "dst", status: "danger" },
  ];

  // Spread: sorted monotonically by source Y with distinct attachment Y coordinates
  const spread = computePortAssignments(nodes, edges, "spread");
  const y1 = spread.get("e1").endAnchor.y;
  const y2 = spread.get("e2").endAnchor.y;
  const y3 = spread.get("e3").endAnchor.y;
  assert.ok(y1 < y2 && y2 < y3, `Expected y1 < y2 < y3, got ${y1}, ${y2}, ${y3}`);

  // By-type: danger edges grouped together, separated from info edge
  const byType = computePortAssignments(nodes, edges, "by-type");
  const dy1 = byType.get("e1").endAnchor.y;
  const dy2 = byType.get("e2").endAnchor.y;
  const dy3 = byType.get("e3").endAnchor.y;
  assert.notEqual(dy1, dy2);
  assert.notEqual(dy2, dy3);
  assert.ok(Math.abs(dy1 - dy3) < Math.abs(dy1 - dy2) || Math.abs(dy1 - dy3) < Math.abs(dy3 - dy2));

  // Center: all edges share center Y
  const center = computePortAssignments(nodes, edges, "center");
  assert.equal(center.get("e1").endAnchor.y, center.get("e2").endAnchor.y);
  assert.equal(center.get("e2").endAnchor.y, center.get("e3").endAnchor.y);

  // Custom strategy override on node
  registerDockingStrategy("test-fixed-top", (_node, _side, entries) => entries.map((entry) => ({ entry, offset: -0.35 })));
  const custom = computePortAssignments(
    nodes.map((n) => (n.id === "dst" ? { ...n, docking: "test-fixed-top" } : n)),
    edges,
    "spread",
  );
  assert.equal(custom.get("e1").endAnchor.offset, -0.35);
  assert.equal(custom.get("e2").endAnchor.offset, -0.35);
});

test("routeEdgePath supports straight and orthogonal routing modes", () => {
  const src = { id: "a", x: 0, y: 100, w: 120, h: 40 };
  const dst = { id: "b", x: 320, y: 180, w: 120, h: 40 };
  const straight = routeEdgePath(src, dst, [], 0, 1, { routing: "straight" });
  assert.ok(straight.d.startsWith("M ") && straight.d.includes(" L ") && !straight.d.includes(" C "));
  assert.equal(straight.routing, "straight");

  const ortho = routeEdgePath(src, dst, [], 0, 1, { routing: "orthogonal" });
  const lCount = (ortho.d.match(/ L /g) || []).length;
  assert.equal(lCount, 3, `Expected 3 segments in orthogonal path: ${ortho.d}`);
  assert.equal(ortho.routing, "orthogonal");
});

test("computePortAssignments 2-pass spread avoids X-crossings against by-type target", () => {
  const nodes = [
    { id: "src", x: 0, y: 120, width: 140, height: 46, docking: "spread" },
    { id: "dst", x: 300, y: 60, width: 140, height: 46, docking: "by-type" },
  ];
  const edges = [
    { id: "e-green", from: "src", to: "dst", status: "success" },
    { id: "e-blue", from: "src", to: "dst", status: "accent" },
  ];
  const assignments = computePortAssignments(nodes, edges, "spread");
  const g = assignments.get("e-green");
  const b = assignments.get("e-blue");
  assert.notEqual(g.startAnchor.y, b.startAnchor.y, "Output ports must be distinct");
  assert.notEqual(g.endAnchor.y, b.endAnchor.y, "Input ports must be distinct");
  assert.equal(
    g.startAnchor.y < b.startAnchor.y,
    g.endAnchor.y < b.endAnchor.y,
    `Lines crossed: green ${g.startAnchor.y}->${g.endAnchor.y}, blue ${b.startAnchor.y}->${b.endAnchor.y}`,
  );
});

test("node shapes compute true contour anchors, handles, and support custom registration", () => {
  const box = { x: 100, y: 100, w: 160, h: 80 };

  // Circle/ellipse: non-zero offset lies on the ellipse boundary, not on the rectangle edge
  const circle = getNodeShape("circle");
  const ca = circle.anchor(box, "right", 0.3);
  const cx = box.x + box.w * 0.5;
  const cy = box.y + box.h * 0.5;
  const ellipseErr = ((ca.x - cx) ** 2) / ((box.w * 0.5) ** 2) + ((ca.y - cy) ** 2) / ((box.h * 0.5) ** 2);
  assert.ok(Math.abs(ellipseErr - 1) < 1e-4, `Expected ellipse point, got error=${ellipseErr}`);
  assert.ok(ca.x < box.x + box.w, "Curved circle anchor should pull inward along x");
  assert.equal(circle.handles(box).length, 4);

  // Diamond: vertex at offset=0, slanted edge inward at offset!=0
  const diamond = getNodeShape("diamond");
  const d0 = diamond.anchor(box, "right", 0);
  assert.equal(d0.x, box.x + box.w);
  assert.equal(d0.y, cy);
  const d1 = diamond.anchor(box, "right", 0.25);
  assert.ok(d1.x < box.x + box.w && d1.y !== cy);
  assert.equal(diamond.handles(box).length, 4);

  // Trapezoid: slanted left/right legs inset at top
  const trap = getNodeShape("trapezoid");
  const tTop = trap.anchor(box, "right", -0.35);
  const tBot = trap.anchor(box, "right", 0.35);
  assert.ok(tTop.x < tBot.x, `Expected trapezoid right leg slanted outward downward: top.x=${tTop.x}, bot.x=${tBot.x}`);
  assert.equal(trap.handles(box).length, 4);

  // Pill: right end-cap curves inward on non-zero offset
  const pill = getNodeShape("pill");
  const pa = pill.anchor(box, "right", 0.3);
  assert.ok(pa.x < box.x + box.w);
  assert.equal(pill.handles(box).length, 4);

  // Custom shape registry
  registerNodeShape("test-hex", {
    anchor: (b, side, offset) => ({ x: b.x + b.w * 0.5, y: b.y, nx: 0, ny: -1, side, offset }),
    handles: (b) => [{ id: "n", side: "top", x: b.x + b.w * 0.5, y: b.y, nx: 0, ny: -1 }],
    hullPoints: (b, pad) => [{ x: b.x - pad, y: b.y - pad }],
  });
  const hexAnchor = getNodeShape("test-hex").anchor(box, "top", 0);
  assert.equal(hexAnchor.x, cx);
  assert.equal(getNodeShape("test-hex").handles(box).length, 1);

  // Mixed-shape port assignment keeps edges separated
  const mixedNodes = [
    { id: "c", x: 0, y: 100, width: 120, height: 60, shape: "circle" },
    { id: "d", x: 280, y: 90, width: 140, height: 80, shape: "diamond" },
  ];
  const mixedEdges = [
    { id: "m1", from: "c", to: "d" },
    { id: "m2", from: "c", to: "d" },
  ];
  const res = computePortAssignments(mixedNodes, mixedEdges, "spread");
  assert.notEqual(res.get("m1").startAnchor.y, res.get("m2").startAnchor.y);
  assert.notEqual(res.get("m1").endAnchor.y, res.get("m2").endAnchor.y);
});

test("na-graph-editor pure helpers handle magnetic snap, nested region hitTest, and marquee rects", () => {
  const candidates = [
    { node: { id: "a" }, handle: { id: "left", x: 100, y: 100 } },
    { node: { id: "b" }, handle: { id: "left", x: 118, y: 100 } },
  ];
  const snap = findNearestSnapTarget(112, 102, candidates, 24);
  assert.equal(snap?.node.id, "b");
  assert.equal(findNearestSnapTarget(200, 200, candidates, 24), null);

  const nodes = [
    { id: "n1", x: 100, y: 100, width: 100, height: 40 },
    { id: "n2", x: 300, y: 100, width: 100, height: 40 },
  ];
  const regions = [
    { id: "outer", nodeIds: ["n1", "n2"] },
    { id: "inner", nodeIds: ["n1"] },
  ];
  assert.equal(hitTestRegion(150, 120, regions, nodes, 20), "inner");
  assert.equal(hitTestRegion(350, 120, regions, nodes, 20), "outer");
  assert.equal(hitTestRegion(800, 800, regions, nodes, 20), null);

  assert.equal(rectIntersectsBox({ x: 0, y: 0, w: 50, h: 50 }, { x: 40, y: 40, w: 30, h: 30 }), true);
  assert.equal(rectIntersectsBox({ x: 0, y: 0, w: 20, h: 20 }, { x: 40, y: 40, w: 30, h: 30 }), false);
});

test("all 5 built-in shapes keep monotonic anchor ordering on every side", () => {
  const box = { x: 100, y: 100, w: 176, h: 84 };
  for (const name of ["rect", "circle", "diamond", "trapezoid", "pill"]) {
    const shape = getNodeShape(name);
    for (const side of ["left", "right"]) {
      const neg = shape.anchor(box, side, -0.3);
      const pos = shape.anchor(box, side, 0.3);
      assert.ok(neg.y < pos.y, `${name}.${side}: expected neg.y (${neg.y}) < pos.y (${pos.y})`);
    }
    for (const side of ["top", "bottom"]) {
      const neg = shape.anchor(box, side, -0.3);
      const pos = shape.anchor(box, side, 0.3);
      assert.ok(neg.x < pos.x, `${name}.${side}: expected neg.x (${neg.x}) < pos.x (${pos.x})`);
    }
  }
});
