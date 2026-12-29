import assert from "node:assert/strict";
import test from "node:test";
import { NA_LOCALES, getLocale, registerI18n, setLocale, setTextResolver, t } from "../../../core/js/na-core.mjs";
import { createCommandRegistry, formatCommandTooltip } from "../../../core/js/na-commands.mjs";
import { resolveMenuItems } from "../../../core/js/na-context-menu.mjs";

test("i18n supports neutral keys, arbitrary locales, and custom resolver", () => {
  const prev = getLocale();
  try {
    registerI18n("de", { "na.test.save": "Speichern" });
    setLocale("de");
    assert.equal(t("na.test.save", "Save"), "Speichern");
    assert.equal(t("na.test.missing", "Fallback"), "Fallback");

    setTextResolver((k) => (k === "na.test.save" ? "Custom Save" : ""));
    assert.equal(t("na.test.save", "Save"), "Custom Save");
    assert.equal(t("na.test.missing", "Fallback"), "Fallback");
  } finally {
    setTextResolver(null);
    setLocale(prev);
  }
});

test("createCommandRegistry manages groups, S/M/L sizes, scopes, shortcuts, and execution", async () => {
  const reg = createCommandRegistry();
  let calls = 0;

  reg.registerGroup({ id: "g.main", contextScope: "graph", textKey: "na.graph.grp", label: "Graph", order: 1 });
  const offScope = reg.registerCommand({
    id: "graph.save",
    groupId: "g.main",
    contextScope: "graph",
    label: "Save",
    description: "Save layout",
    shortcut: "Ctrl+S",
    size: "l",
    order: 1,
    execute: () => { calls += 1; },
  });
  reg.registerCommand({
    id: "app.save",
    label: "App Save",
    shortcut: "Ctrl+S",
    size: "m",
    execute: () => { calls += 100; },
  });

  // Without graph mounted, shortcut falls back to global app.save
  assert.equal(reg.resolveShortcut("Ctrl+S")?.id, "app.save");
  assert.equal(formatCommandTooltip(reg.getCommand("graph.save")), "Save layout (Ctrl+S)");

  // Mounting & focusing graph prioritizes scoped command
  reg.setMountedScope("graph", true);
  reg.setFocusedScope("graph");
  assert.equal(reg.resolveShortcut("ctrl+s")?.id, "graph.save");
  assert.equal(reg.getCommand("graph.save").size, "l");

  assert.equal(await reg.execute("graph.save"), true);
  assert.equal(calls, 1);

  offScope();
  assert.equal(reg.getCommand("graph.save"), null);
  reg.setMountedScope("graph", false);
  assert.equal(reg.getActiveScopes().focused, null);
});

test("resolveMenuItems binds commandId, preserves keepOpen on checkboxes, and resolves i18n labels", () => {
  const reg = createCommandRegistry();
  reg.registerCommand({
    id: "cmd.toggle",
    kind: "toggle",
    label: "Grid",
    shortcut: "G",
    isChecked: true,
    execute: () => {},
  });

  const resolved = resolveMenuItems(
    [
      { kind: "header", label: "View" },
      { commandId: "cmd.toggle" },
      { kind: "separator" },
      { id: "opt", kind: "checkbox", label: "Col A", checked: false },
    ],
    reg,
  );

  assert.equal(resolved[0].kind, "header");
  assert.equal(resolved[1].kind, "checkbox");
  assert.equal(resolved[1].checked, true);
  assert.equal(resolved[1].shortcut, "G");
  assert.equal(resolved[1].keepOpen, true);
  assert.equal(resolved[2].kind, "separator");
  assert.equal(resolved[3].keepOpen, true);
});

test("built-in 5 locales (ru, en, de, fr, zh) resolve core strings", () => {
  assert.deepEqual(
    NA_LOCALES.map((l) => l.id),
    ["ru", "en", "de", "fr", "zh"],
  );
  const prev = getLocale();
  try {
    for (const loc of NA_LOCALES) {
      setLocale(loc.id);
      const val = t("na.graph.save", "MISSING");
      assert.notEqual(val, "MISSING", `Missing na.graph.save for locale ${loc.id}`);
      assert.ok(val.length > 0);
    }
  } finally {
    setLocale(prev);
  }
});
