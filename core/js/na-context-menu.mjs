// NaWebUI.Core — Centralized zero-dependency context menu engine (top-layer popover, keyboard nav,
// commandRegistry binding, checkbox/radio/submenu/header/separator, and custom renderItem).

import { computeFloatingPosition, renderNaIcon, t } from "./na-core.mjs";

const openStack = [];

/**
 * Resolves declarative menu items against an optional command registry and active i18n dictionary.
 * Pure helper (node:test compatible, no DOM required).
 */
export function resolveMenuItems(items = [], commandRegistry = null) {
  if (!Array.isArray(items)) return [];
  return items
    .filter(Boolean)
    .map((item) => {
      if (item.kind === "separator") return { kind: "separator" };
      const cmd = item.commandId && commandRegistry?.getCommand ? commandRegistry.getCommand(item.commandId) : null;
      const textKey = item.textKey ?? cmd?.textKey ?? null;
      const fallbackLabel = item.label ?? cmd?.label ?? item.commandId ?? "";
      const label = t(textKey, fallbackLabel);
      const kind = item.kind || (cmd?.kind === "toggle" ? "checkbox" : cmd?.kind === "radio" ? "radio" : "action");
      const checked = item.checked !== undefined ? Boolean(item.checked) : Boolean(cmd?.isChecked);
      const disabled = item.disabled !== undefined ? Boolean(item.disabled) : cmd ? cmd.isEnabled === false : false;
      const icon = item.icon !== undefined ? item.icon : cmd?.icon ?? null;
      const shortcut = item.shortcut !== undefined ? item.shortcut : cmd?.shortcut ?? null;
      const execute =
        typeof item.execute === "function"
          ? item.execute
          : cmd && commandRegistry?.execute
            ? (payload) => commandRegistry.execute(cmd.id, payload)
            : null;
      const children = Array.isArray(item.children) ? resolveMenuItems(item.children, commandRegistry) : null;
      return {
        ...item,
        kind,
        label,
        icon,
        shortcut,
        checked,
        disabled,
        keepOpen: item.keepOpen !== undefined ? Boolean(item.keepOpen) : kind === "checkbox",
        execute,
        children,
      };
    });
}

function hideLayer(entry) {
  if (!entry) return;
  const { el, cleanup } = entry;
  cleanup?.();
  if (typeof el.hidePopover === "function") {
    try {
      el.hidePopover();
    } catch {
      // Ignore if popover is already closed.
    }
  }
  el.remove();
  entry.onClose?.();
}

/** Closes all open context menu layers from innermost to root. */
export function closeContextMenu(fromDepth = 0) {
  while (openStack.length > fromDepth) {
    hideLayer(openStack.pop());
  }
}

function createCheckGlyph(doc, kind, checked) {
  const wrap = doc.createElement("span");
  wrap.className = "na-ctx-check";
  if (!checked) return wrap;
  const glyph = doc.createElement("i");
  glyph.className = kind === "radio" ? "ti ti-point-filled" : "ti ti-check";
  glyph.setAttribute("aria-hidden", "true");
  wrap.appendChild(glyph);
  return wrap;
}

/**
 * Opens a centralized, theme-aware top-layer context menu positioned safely inside the viewport.
 */
export function openContextMenu(options = {}) {
  const doc = options.doc || globalThis.document;
  if (!doc || !doc.body) return null;

  const depth = Number.isInteger(options.depth) ? options.depth : 0;
  closeContextMenu(depth);

  const items = resolveMenuItems(options.items || [], options.commandRegistry || null);
  const renderItem = typeof options.renderItem === "function" ? options.renderItem : null;
  const menu = doc.createElement("div");
  menu.className = "na-ctx-menu";
  menu.setAttribute("role", "menu");
  menu.tabIndex = -1;
  if (typeof menu.showPopover === "function") {
    menu.setAttribute("popover", "manual");
  }

  const focusables = [];
  let activeSubIndex = -1;

  const renderContents = () => {
    menu.innerHTML = "";
    focusables.length = 0;
    if (items.length === 0) {
      const empty = doc.createElement("div");
      empty.className = "na-ctx-empty";
      empty.textContent = t("na.menu.empty", "No actions available");
      menu.appendChild(empty);
      return;
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "separator") {
        const sep = doc.createElement("div");
        sep.className = "na-ctx-sep";
        sep.setAttribute("role", "separator");
        menu.appendChild(sep);
        continue;
      }
      if (item.kind === "header") {
        const head = doc.createElement("div");
        head.className = "na-ctx-head";
        head.textContent = item.label || "";
        menu.appendChild(head);
        continue;
      }

      if (renderItem) {
        const custom = renderItem(item, doc, { close: () => closeContextMenu(0), rerender: renderContents });
        if (custom) {
          menu.appendChild(custom);
          continue;
        }
      }

      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "na-ctx-item";
      btn.setAttribute("role", item.kind === "checkbox" ? "menuitemcheckbox" : item.kind === "radio" ? "menuitemradio" : "menuitem");
      if (item.kind === "checkbox" || item.kind === "radio") {
        btn.setAttribute("aria-checked", String(Boolean(item.checked)));
      }
      btn.disabled = Boolean(item.disabled);
      if (item.tooltip) btn.setAttribute("data-tooltip", String(item.tooltip));

      const check = createCheckGlyph(doc, item.kind, Boolean(item.checked));
      const iconWrap = doc.createElement("span");
      iconWrap.className = "na-ctx-icon";
      const renderedIcon = renderNaIcon(doc, item.icon);
      if (renderedIcon) iconWrap.appendChild(renderedIcon);

      const label = doc.createElement("span");
      label.className = "na-ctx-label";
      label.textContent = item.label || "";

      const right = doc.createElement("span");
      right.className = "na-ctx-shortcut";
      if (item.kind === "submenu" && item.children?.length) {
        const chev = doc.createElement("i");
        chev.className = "ti ti-chevron-right";
        chev.setAttribute("aria-hidden", "true");
        right.appendChild(chev);
      } else if (item.shortcut) {
        right.textContent = String(item.shortcut);
      }

      btn.append(check, iconWrap, label, right);

      const openSubmenu = () => {
        if (item.kind !== "submenu" || !item.children?.length || item.disabled) return;
        const rect = btn.getBoundingClientRect();
        activeSubIndex = i;
        openContextMenu({
          x: rect.right - 2,
          y: rect.top,
          items: item.children,
          commandRegistry: options.commandRegistry,
          renderItem,
          doc,
          depth: depth + 1,
        });
      };

      btn.addEventListener("pointerenter", () => {
        if (item.kind === "submenu") {
          openSubmenu();
        } else if (activeSubIndex !== -1) {
          closeContextMenu(depth + 1);
          activeSubIndex = -1;
        }
      });

      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (item.disabled) return;
        if (item.kind === "submenu") {
          openSubmenu();
          return;
        }
        if (item.kind === "checkbox") {
          item.checked = !item.checked;
        }
        void item.execute?.(item);
        if (item.keepOpen) {
          if (typeof item.getDisabled === "function") item.disabled = Boolean(item.getDisabled());
          renderContents();
          const idx = Math.min(i, focusables.length - 1);
          if (idx >= 0) focusables[idx]?.focus?.();
        } else {
          closeContextMenu(0);
        }
      });

      menu.appendChild(btn);
      if (!btn.disabled) focusables.push(btn);
    }
  };

  renderContents();
  doc.body.appendChild(menu);

  if (typeof menu.showPopover === "function") {
    try {
      menu.showPopover();
    } catch {
      // Fallback to fixed overlay positioning.
    }
  }

  const vw = globalThis.innerWidth || 1280;
  const vh = globalThis.innerHeight || 720;
  const mRect = menu.getBoundingClientRect();
  const anchorRect = options.anchorEl?.getBoundingClientRect?.() || {
    left: Number(options.x) || 0,
    right: Number(options.x) || 0,
    top: Number(options.y) || 0,
    bottom: Number(options.y) || 0,
    width: 0,
    height: 0,
  };
  const pos = computeFloatingPosition(
    anchorRect,
    { width: mRect.width || 200, height: mRect.height || 160 },
    { width: vw, height: vh },
    { gap: 2, margin: 8, preferred: ["right", "left", "bottom", "top"] },
  );
  menu.style.left = `${Math.round(pos.left)}px`;
  menu.style.top = `${Math.round(pos.top)}px`;

  const onOutsideDown = (ev) => {
    const clickedInsideAny = openStack.some((layer) => layer.el.contains(ev.target));
    if (!clickedInsideAny) closeContextMenu(0);
  };

  const onKeyDown = (ev) => {
    const active = doc.activeElement;
    const idx = focusables.indexOf(active);
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      closeContextMenu(depth);
    } else if (ev.key === "ArrowDown") {
      ev.preventDefault();
      if (focusables.length) focusables[(idx + 1 + focusables.length) % focusables.length].focus();
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      if (focusables.length) focusables[(idx - 1 + focusables.length) % focusables.length].focus();
    } else if (ev.key === "Home") {
      ev.preventDefault();
      focusables[0]?.focus();
    } else if (ev.key === "End") {
      ev.preventDefault();
      focusables[focusables.length - 1]?.focus();
    } else if (ev.key === "ArrowLeft" && depth > 0) {
      ev.preventDefault();
      closeContextMenu(depth);
    }
  };

  const onResize = () => closeContextMenu(0);

  if (depth === 0) {
    doc.addEventListener("pointerdown", onOutsideDown, true);
    globalThis.window?.addEventListener("resize", onResize);
  }
  menu.addEventListener("keydown", onKeyDown);

  const entry = {
    el: menu,
    onClose: options.onClose,
    cleanup: () => {
      menu.removeEventListener("keydown", onKeyDown);
      if (depth === 0) {
        doc.removeEventListener("pointerdown", onOutsideDown, true);
        globalThis.window?.removeEventListener("resize", onResize);
      }
    },
  };
  openStack.push(entry);
  menu.focus({ preventScroll: true });
  return () => closeContextMenu(depth);
}
