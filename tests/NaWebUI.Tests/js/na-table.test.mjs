import assert from "node:assert/strict";
import test from "node:test";
import { calculateColumnResize, parseSortValue } from "../../../core/js/na-table.mjs";

test("calculateColumnResize preserves pair sum without Shift", () => {
  const start = [120, 180, 200];
  const res = calculateColumnResize(start, 0, 40, { shiftKey: false, minWidth: 44 });
  assert.equal(res.mode, "pair");
  assert.equal(res.widths[0] + res.widths[1], 300);
  assert.equal(res.widths[0], 160);
  assert.equal(res.widths[1], 140);
  assert.equal(res.widths[2], 200);
  assert.equal(res.tableWidth, 500);
});

test("calculateColumnResize clamps to minWidth in pair mode", () => {
  const res = calculateColumnResize([100, 100, 150], 0, -999, { shiftKey: false, minWidth: 44 });
  assert.equal(res.mode, "pair");
  assert.equal(res.widths[0], 44);
  assert.equal(res.widths[1], 156);
  assert.equal(res.widths[0] + res.widths[1], 200);
});

test("calculateColumnResize supports Shift single mode and last column mode", () => {
  const shifted = calculateColumnResize([120, 180, 200], 0, 50, { shiftKey: true, minWidth: 44 });
  assert.equal(shifted.mode, "single");
  assert.deepEqual(shifted.widths, [170, 180, 200]);
  assert.equal(shifted.tableWidth, 550);
  assert.equal(shifted.delta, 50);

  const last = calculateColumnResize([120, 180, 200], 2, -30, { shiftKey: false, minWidth: 44 });
  assert.equal(last.mode, "single");
  assert.deepEqual(last.widths, [120, 180, 170]);
  assert.equal(last.tableWidth, 470);
  assert.equal(last.delta, -30);

  const clamped = calculateColumnResize([60, 100], 0, -100, { shiftKey: true, minWidth: 44 });
  assert.equal(clamped.widths[0], 44);
  assert.equal(clamped.delta, -16);
});

test("parseSortValue handles resolution, duration, and number", () => {
  assert.equal(parseSortValue("1920 × 1080", "resolution"), 1920 * 1080);
  assert.equal(parseSortValue("640x480", "resolution"), 640 * 480);

  assert.equal(parseSortValue("01:02:03", "duration"), 3723);
  assert.equal(parseSortValue("1.00:00:10", "duration"), 86410);
  assert.equal(parseSortValue("05:30", "duration"), 330);

  assert.equal(parseSortValue("1 234,5", "number"), 1234.5);
  assert.equal(parseSortValue("42", "number"), 42);
  assert.equal(parseSortValue("—", "number"), null);
  assert.equal(parseSortValue("", "text"), null);
});
