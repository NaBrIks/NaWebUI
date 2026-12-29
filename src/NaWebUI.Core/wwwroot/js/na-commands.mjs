// NaWebUI.Core — Optional zero-dependency command registry, group metadata, abstract S/M/L sizing,
// mounted/focused context scopes (for contextual tabs like Word), and unified shortcut router.

import { t } from "./na-core.mjs";

const SIZE_ORDER = { s: 0, m: 1, l: 2 };

function normalizeShortcut(combo) {
  if (!combo) return "";
  return String(combo)
    .toLowerCase()
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean)
    .sort((a, b) => {
      const rank = (k) => (k === "ctrl" || k === "meta" ? 0 : k === "alt" ? 1 : k === "shift" ? 2 : 3);
      return rank(a) - rank(b) || a.localeCompare(b);
    })
    .join("+");
}

function eventToShortcut(ev) {
  const parts = [];
  if (ev.ctrlKey || ev.metaKey) parts.push("ctrl");
  if (ev.altKey) parts.push("alt");
  if (ev.shiftKey) parts.push("shift");
  const key = String(ev.key || "").toLowerCase();
  if (!["control", "meta", "alt", "shift"].includes(key)) {
    parts.push(key === " " ? "space" : key);
  }
  return parts.length > 0 ? normalizeShortcut(parts.join("+")) : "";
}

/**
 * Formats an informative tooltip string combining resolved description/label and shortcut.
 * Pure helper (node:test compatible).
 */
export function formatCommandTooltip(cmd) {
  if (!cmd) return "";
  const base = t(cmd.descriptionKey, cmd.description || t(cmd.textKey, cmd.label || cmd.id || ""));
  if (!cmd.shortcut) return base;
  return base ? `${base} (${cmd.shortcut})` : String(cmd.shortcut);
}

/**
 * Creates a lightweight command & context-scope registry shared across toolbars, ribbons, menus,
 * and keyboard shortcuts. Pure JS (node:test compatible, no DOM required except `attachShortcuts`).
 */
export function createCommandRegistry() {
  const groups = new Map();
  const commands = new Map();
  const mountedScopes = new Set();
  const listeners = new Set();
  let focusedScope = null;

  function emit() {
    for (const fn of listeners) fn();
  }

  function registerGroup(group) {
    if (!group || !group.id) return () => {};
    const id = String(group.id);
    const entry = {
      id,
      contextScope: group.contextScope ? String(group.contextScope) : null,
      textKey: group.textKey ?? null,
      label: group.label ?? id,
      icon: group.icon ?? null,
      order: Number.isFinite(group.order) ? Number(group.order) : 0,
      defaultTabKey: group.defaultTabKey ?? null,
    };
    groups.set(id, entry);
    emit();
    return () => {
      if (groups.get(id) === entry) {
        groups.delete(id);
        emit();
      }
    };
  }

  function registerCommand(cmd) {
    if (!cmd || !cmd.id) return () => {};
    const id = String(cmd.id);
    const rawSize = String(cmd.size || "m").toLowerCase();
    const entry = {
      id,
      groupId: cmd.groupId ? String(cmd.groupId) : null,
      contextScope: cmd.contextScope ? String(cmd.contextScope) : null,
      textKey: cmd.textKey ?? null,
      label: cmd.label ?? id,
      descriptionKey: cmd.descriptionKey ?? null,
      description: cmd.description ?? "",
      icon: cmd.icon ?? null,
      shortcut: cmd.shortcut ? String(cmd.shortcut) : null,
      size: Object.prototype.hasOwnProperty.call(SIZE_ORDER, rawSize) ? rawSize : "m",
      kind: cmd.kind === "toggle" || cmd.kind === "radio" ? cmd.kind : "action",
      order: Number.isFinite(cmd.order) ? Number(cmd.order) : 0,
      isChecked: Boolean(cmd.isChecked),
      isEnabled: cmd.isEnabled !== false,
      isDirty: Boolean(cmd.isDirty),
      execute: typeof cmd.execute === "function" ? cmd.execute : null,
    };
    commands.set(id, entry);
    emit();
    return () => {
      if (commands.get(id) === entry) {
        commands.delete(id);
        emit();
      }
    };
  }

  function setMountedScope(scope, active = true) {
    if (!scope) return;
    const key = String(scope);
    const changed = active ? !mountedScopes.has(key) : mountedScopes.has(key);
    if (active) mountedScopes.add(key);
    else {
      mountedScopes.delete(key);
      if (focusedScope === key) focusedScope = null;
    }
    if (changed) emit();
  }

  function setFocusedScope(scope) {
    const next = scope ? String(scope) : null;
    if (next === focusedScope) return;
    focusedScope = next;
    emit();
  }

  function getActiveScopes() {
    return {
      mounted: [...mountedScopes],
      focused: focusedScope,
    };
  }

  function getGroups(scope = undefined) {
    return [...groups.values()]
      .filter((g) => scope === undefined || g.contextScope === scope)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  }

  function getCommands(scope = undefined) {
    return [...commands.values()]
      .filter((c) => scope === undefined || c.contextScope === scope)
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  }

  function getCommand(id) {
    return id ? commands.get(String(id)) || null : null;
  }

  async function execute(id, payload = undefined) {
    const cmd = getCommand(id);
    if (!cmd || cmd.isEnabled === false || typeof cmd.execute !== "function") return false;
    await cmd.execute(payload);
    emit();
    return true;
  }

  function subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function resolveShortcut(combo) {
    const norm = normalizeShortcut(combo);
    if (!norm) return null;
    const matches = [...commands.values()].filter(
      (c) => c.shortcut && c.isEnabled !== false && normalizeShortcut(c.shortcut) === norm,
    );
    if (matches.length === 0) return null;
    if (focusedScope) {
      const inFocus = matches.find((c) => c.contextScope === focusedScope);
      if (inFocus) return inFocus;
    }
    const inMounted = matches.find((c) => c.contextScope && mountedScopes.has(c.contextScope));
    if (inMounted) return inMounted;
    return matches.find((c) => !c.contextScope) || null;
  }

  function attachShortcuts(target = globalThis.document) {
    if (!target || typeof target.addEventListener !== "function") return () => {};
    const onKeyDown = (ev) => {
      const tag = ev.target?.tagName?.toLowerCase?.() || "";
      if (tag === "input" || tag === "textarea" || tag === "select" || ev.target?.isContentEditable) return;
      if (target.querySelector?.("dialog[open]")) return;
      const combo = eventToShortcut(ev);
      const cmd = resolveShortcut(combo);
      if (!cmd) return;
      ev.preventDefault();
      void execute(cmd.id);
    };
    target.addEventListener("keydown", onKeyDown);
    return () => target.removeEventListener("keydown", onKeyDown);
  }

  return {
    registerGroup,
    registerCommand,
    setMountedScope,
    setFocusedScope,
    getActiveScopes,
    getGroups,
    getCommands,
    getCommand,
    formatCommandTooltip,
    execute,
    resolveShortcut,
    subscribe,
    attachShortcuts,
    notify: emit,
  };
}
