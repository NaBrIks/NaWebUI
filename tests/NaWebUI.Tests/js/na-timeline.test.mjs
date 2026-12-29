import assert from "node:assert/strict";
import test from "node:test";
import {
  EventIndex,
  packSubLanes,
  snapToNearestEvent,
} from "../../../core/js/na-timeline.mjs";

test("EventIndex segment-tree overlap query returns matching intervals and respects lane filter", () => {
  const index = new EventIndex([
    { id: "a", laneId: "cam1", startMs: 100, endMs: 500 },
    { id: "b", laneId: "cam1", startMs: 200, endMs: 250 },
    { id: "c", laneId: "cam2", startMs: 400, endMs: 900 },
    { id: "d", laneId: "cam1", startMs: 1000, endMs: 1200 },
  ]);

  const hit = index.query(300, 450).map((e) => e.id).sort();
  assert.deepEqual(hit, ["a", "c"]);

  const cam1Only = index.query(300, 450, ["cam1"]).map((e) => e.id);
  assert.deepEqual(cam1Only, ["a"]);

  assert.deepEqual(index.query(600, 700).map((e) => e.id), ["c"]);
  assert.deepEqual(index.query(1300, 1500), []);
});

test("packSubLanes packs overlapping events into minimum non-overlapping lanes", () => {
  const packed = packSubLanes([
    { id: "1", startMs: 0, endMs: 100 },
    { id: "2", startMs: 50, endMs: 150 },
    { id: "3", startMs: 120, endMs: 200 },
    { id: "4", startMs: 160, endMs: 220 },
  ]);

  assert.equal(packed.subLaneCount, 2);
  const byId = new Map(packed.items.map((item) => [item.id, item.subLane]));
  assert.notEqual(byId.get("1"), byId.get("2"));
  assert.equal(byId.get("3"), byId.get("1"));
  assert.equal(byId.get("4"), byId.get("2"));
});

test("snapToNearestEvent snaps to closest event start/end within maxDeltaMs", () => {
  const events = [
    { id: "e1", startMs: 1000, endMs: 1500 },
    { id: "e2", startMs: 3000, endMs: 3200 },
    { id: "e3", startMs: 1990, endMs: 2010, snap: false },
  ];

  const nearEnd = snapToNearestEvent(events, 1580, 200);
  assert.ok(nearEnd);
  assert.equal(nearEnd.event.id, "e1");
  assert.equal(nearEnd.snappedMs, 1500);
  assert.equal(nearEnd.deltaMs, -80);

  const ignoredSnap = snapToNearestEvent(events, 2000, 100);
  assert.equal(ignoredSnap, null);

  const nearStart = snapToNearestEvent(events, 2940, 100);
  assert.ok(nearStart);
  assert.equal(nearStart.event.id, "e2");
  assert.equal(nearStart.snappedMs, 3000);
});
