import assert from "node:assert/strict";
import test from "node:test";
import {
  computeFloatingPosition,
  createLiveCommand,
  createNaId,
} from "../../../core/js/na-core.mjs";

test("createNaId works without crypto.randomUUID", () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  try {
    Object.defineProperty(globalThis, "crypto", {
      value: {
        getRandomValues(arr) {
          for (let i = 0; i < arr.length; i += 1) arr[i] = (i * 17 + 3) & 0xff;
          return arr;
        },
      },
      configurable: true,
    });
    const a = createNaId("tip");
    assert.match(a, /^tip-[0-9a-f]{16}$/);

    // Also test pure Math.random fallback when crypto is completely absent.
    Object.defineProperty(globalThis, "crypto", {
      value: undefined,
      configurable: true,
    });
    const b = createNaId("na");
    const c = createNaId("na");
    assert.match(b, /^na-/);
    assert.notEqual(b, c);
  } finally {
    if (originalDescriptor) {
      Object.defineProperty(globalThis, "crypto", originalDescriptor);
    }
  }
});

test("computeFloatingPosition enforces gap >= 32 and avoids 152x152 cursor box", () => {
  const anchor = { left: 200, top: 200, right: 260, bottom: 230, width: 60, height: 30 };
  const floating = { width: 120, height: 40 };
  const viewport = { width: 800, height: 600 };

  const withoutPointer = computeFloatingPosition(anchor, floating, viewport, { gap: 10 });
  assert.ok(
    anchor.top - (withoutPointer.top + floating.height) >= 32,
    `Expected gap >= 32, got ${anchor.top - (withoutPointer.top + floating.height)}`
  );

  // Place pointer near anchor so the 152x152 exclusion box covers the top/right area.
  const pointer = { x: 220, y: 210 };
  const cursorBox = {
    left: pointer.x - 24,
    top: pointer.y - 24,
    right: pointer.x - 24 + 152,
    bottom: pointer.y - 24 + 152,
  };
  const withPointer = computeFloatingPosition(anchor, floating, viewport, {
    gap: 32,
    margin: 12,
    pointer,
  });
  const tipBox = {
    left: withPointer.left,
    top: withPointer.top,
    right: withPointer.left + floating.width,
    bottom: withPointer.top + floating.height,
  };
  const overlaps =
    tipBox.left < cursorBox.right &&
    tipBox.right > cursorBox.left &&
    tipBox.top < cursorBox.bottom &&
    tipBox.bottom > cursorBox.top;
  assert.equal(overlaps, false, "Floating element must not overlap the 152x152 cursor box");
});

test("createLiveCommand throttles, allows single in-flight, and flushes final value", async () => {
  const sent = [];
  let active = 0;
  let maxActive = 0;

  const live = createLiveCommand(
    async (value) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      sent.push(value);
      await new Promise((resolve) => setTimeout(resolve, 25));
      active -= 1;
    },
    { intervalMs: 30 }
  );

  live.send(1);
  live.send(2);
  live.send(3);
  live.send(4);

  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(maxActive, 1, "Must never run more than one command in flight");
  assert.equal(sent[0], 1, "First value should dispatch immediately");
  assert.equal(sent[sent.length - 1], 4, "Final value must always be flushed");
  assert.ok(sent.length < 4, `Intermediate values should coalesce, got ${sent.length} calls`);
  assert.equal(live.isBusy(), false);
});
