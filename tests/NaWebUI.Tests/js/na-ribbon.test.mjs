import assert from "node:assert/strict";
import test from "node:test";
import { attach, dispose, nextTabIndex } from "../../../core/js/na-ribbon.mjs";

test("nextTabIndex handles horizontal, vertical, Home, End, and wrap-around", () => {
  // Horizontal
  assert.equal(nextTabIndex(0, "ArrowRight", 3, false), 1);
  assert.equal(nextTabIndex(2, "ArrowRight", 3, false), 0);
  assert.equal(nextTabIndex(0, "ArrowLeft", 3, false), 2);
  assert.equal(nextTabIndex(1, "ArrowDown", 3, false), -1);

  // Vertical
  assert.equal(nextTabIndex(0, "ArrowDown", 3, true), 1);
  assert.equal(nextTabIndex(2, "ArrowDown", 3, true), 0);
  assert.equal(nextTabIndex(0, "ArrowUp", 3, true), 2);
  assert.equal(nextTabIndex(1, "ArrowRight", 3, true), -1);

  // Home / End / Invalid
  assert.equal(nextTabIndex(2, "Home", 4, false), 0);
  assert.equal(nextTabIndex(0, "End", 4, true), 3);
  assert.equal(nextTabIndex(-1, "ArrowRight", 3, false), -1);
  assert.equal(nextTabIndex(0, "ArrowRight", 0, false), -1);
});

test("attach skips [data-na-rk-header] tabs and works without ResizeObserver/MutationObserver", () => {
  const prevRO = globalThis.ResizeObserver;
  const prevMO = globalThis.MutationObserver;
  delete globalThis.ResizeObserver;
  delete globalThis.MutationObserver;

  try {
    const createMockTab = (id, inHeader = false) => {
      const state = { focused: false, clicked: false };
      return {
        state,
        dataset: { naRkTab: id },
        closest(selector) {
          if (selector === "[data-na-rk-root]") return root;
          if (selector === "[role=tab]") return this;
          if (selector === "[role=tablist]") return list;
          if (selector === "[data-na-rk-header]") return inHeader ? headerSlot : null;
          return null;
        },
        focus() {
          state.focused = true;
        },
        click() {
          state.clicked = true;
        },
      };
    };

    const headerSlot = {};
    const list = { classList: { contains: (c) => c === "na-rk-tabs" } };
    const tabA = createMockTab("a", false);
    const tabHeader = createMockTab("hdr", true);
    const tabB = createMockTab("b", false);
    const allTabs = [tabA, tabHeader, tabB];

    const rootListeners = new Map();
    const docListeners = new Map();
    const doc = {
      addEventListener(type, fn) {
        docListeners.set(type, fn);
      },
      removeEventListener(type) {
        docListeners.delete(type);
      },
    };

    const root = {
      ownerDocument: doc,
      dataset: { naRkRoot: "rk-1", naRkEditing: "false" },
      matches() {
        return false;
      },
      querySelector() {
        return null;
      },
      querySelectorAll(selector) {
        if (selector === ".na-rk-tabs [data-na-rk-tab]") return allTabs;
        return [];
      },
      addEventListener(type, fn) {
        rootListeners.set(type, fn);
      },
      removeEventListener(type) {
        rootListeners.delete(type);
      },
    };

    attach(root, null);
    const onKeyDown = rootListeners.get("keydown");
    assert.equal(typeof onKeyDown, "function");

    // ArrowRight from tabA skips tabHeader and activates tabB.
    let prevented = false;
    onKeyDown({
      key: "ArrowRight",
      target: tabA,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      preventDefault() {
        prevented = true;
      },
    });
    assert.equal(prevented, true);
    assert.equal(tabHeader.state.focused, false);
    assert.equal(tabHeader.state.clicked, false);
    assert.equal(tabB.state.focused, true);
    assert.equal(tabB.state.clicked, true);

    // Pressing ArrowRight inside [data-na-rk-header] is ignored completely.
    prevented = false;
    tabA.state.focused = false;
    onKeyDown({
      key: "ArrowRight",
      target: tabHeader,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      preventDefault() {
        prevented = true;
      },
    });
    assert.equal(prevented, false);
    assert.equal(tabA.state.focused, false);

    dispose(root);
    assert.equal(rootListeners.size, 0);
  } finally {
    if (prevRO !== undefined) globalThis.ResizeObserver = prevRO;
    if (prevMO !== undefined) globalThis.MutationObserver = prevMO;
  }
});
