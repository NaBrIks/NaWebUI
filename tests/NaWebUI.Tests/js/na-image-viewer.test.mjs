import assert from "node:assert/strict";
import test from "node:test";
import {
  applyPan,
  applyZoomAt,
  computePaneTransform,
  createCameraState,
  groupImages,
  mountImageViewer,
} from "../../../core/js/na-image-viewer.mjs";

const NATURAL = { width: 1000, height: 1000 };
const VIEWPORT = { width: 500, height: 500 };

test("ExactLock ignores trims completely", () => {
  const state = createCameraState({
    syncMode: "exact",
    base: { fit: false, scale: 1.5, panX: 20, panY: -10 },
    trims: {
      A: { dScale: 1.4, dx: 40, dy: -20 },
      B: { dScale: 0.7, dx: -80, dy: 55 },
    },
  });

  const tA = computePaneTransform(state, "A", NATURAL, VIEWPORT);
  const tB = computePaneTransform(state, "B", NATURAL, VIEWPORT);
  assert.equal(tA.scale, 1.5);
  assert.equal(tB.scale, 1.5);
  assert.equal(tA.tx, 20);
  assert.equal(tB.tx, 20);
  assert.equal(tA.ty, -10);
  assert.equal(tB.ty, -10);
});

test("CoupledWithTrim preserves relative offset and scale ratio across shared zoom and pan", () => {
  let state = createCameraState({
    syncMode: "coupled-trim",
    base: { fit: false, scale: 1.0, panX: 0, panY: 0 },
  });

  // Shift-adjust pane B trim only
  state = applyPan(state, 30, -15, "B", true, 1.0);
  state = applyZoomAt(state, 1.25, { x: 0, y: 0 }, "B", true, NATURAL, VIEWPORT);

  const beforeA = computePaneTransform(state, "A", NATURAL, VIEWPORT);
  const beforeB = computePaneTransform(state, "B", NATURAL, VIEWPORT);
  const ratioBefore = beforeB.scale / beforeA.scale;
  assert.ok(Math.abs(ratioBefore - 1.25) < 1e-6);
  assert.equal(beforeA.tx, 0);
  assert.equal(beforeA.ty, 0);
  assert.ok(beforeB.tx !== 0);

  // Subsequent shared zoom & pan
  state = applyZoomAt(state, 2.0, { x: 0, y: 0 }, "A", false, NATURAL, VIEWPORT);
  state = applyPan(state, 50, -40, "A", false, state.base.scale);

  const afterA = computePaneTransform(state, "A", NATURAL, VIEWPORT);
  const afterB = computePaneTransform(state, "B", NATURAL, VIEWPORT);
  assert.ok(Math.abs(afterB.scale / afterA.scale - ratioBefore) < 1e-6);
  assert.ok(Math.abs((afterB.tx - afterA.tx) - (beforeB.tx - beforeA.tx) * 2.0) < 1e-6);
  assert.ok(Math.abs((afterB.ty - afterA.ty) - (beforeB.ty - beforeA.ty) * 2.0) < 1e-6);
});

test("Shift trim only moves target pane", () => {
  const initial = createCameraState({
    syncMode: "coupled-trim",
    base: { fit: false, scale: 2.0, panX: 10, panY: 5 },
  });
  const updated = applyPan(initial, 40, -20, "B", true, initial.base.scale);
  assert.deepEqual(updated.trims.A, { dScale: 1, dx: 0, dy: 0 });
  assert.equal(updated.trims.B.dx, 20);
  assert.equal(updated.trims.B.dy, -10);
  assert.equal(updated.base.panX, 10);
  assert.equal(updated.base.panY, 5);
});

test("groupImages returns 1 headerless group when flat and sorted groups when dynamic", () => {
  const items = [
    { id: "1", model: "Beta", status: "ok" },
    { id: "2", model: "Alpha", status: "warn" },
    { id: "3", model: "Alpha", status: "ok" },
  ];

  const flat = groupImages(items, null, "All");
  assert.equal(flat.length, 1);
  assert.equal(flat[0].showHeader, false);
  assert.equal(flat[0].items.length, 3);

  const byModel = groupImages(items, { id: "model", field: "model" });
  assert.equal(byModel.length, 2);
  assert.equal(byModel[0].label, "Alpha");
  assert.equal(byModel[0].showHeader, true);
  assert.equal(byModel[0].items.length, 2);
  assert.equal(byModel[1].label, "Beta");
  assert.equal(byModel[1].items.length, 1);
});

test("mountImageViewer returns safe no-op handle when container is null", () => {
  const handle = mountImageViewer(null);
  assert.equal(typeof handle.update, "function");
  assert.equal(typeof handle.dispose, "function");
  assert.doesNotThrow(() => handle.update({}));
  assert.doesNotThrow(() => handle.dispose());
});
