// NaWebUI.Shell standalone & Blazor helper (zero-dependency, HTTP-safe, node:test compatible)
import { pushDismissLayer } from "../../NaWebUI.Core/js/na-core.mjs";

/**
 * Reads persisted sidebar collapsed state from localStorage safely.
 * @param {string} storagePrefix
 * @returns {boolean}
 */
export function readMenuState(storagePrefix = "na.ui") {
  try {
    return globalThis.localStorage?.getItem(`${storagePrefix}.menu`) === "collapsed";
  } catch {
    return false;
  }
}

/**
 * Writes sidebar collapsed state to localStorage safely.
 * @param {string} storagePrefix
 * @param {boolean} collapsed
 */
export function writeMenuState(storagePrefix = "na.ui", collapsed = false) {
  try {
    globalThis.localStorage?.setItem(`${storagePrefix}.menu`, collapsed ? "collapsed" : "expanded");
  } catch {
    // Storage may be unavailable in restricted browsing contexts.
  }
}

function positionPopover(detailsEl, doc) {
  const win = doc?.defaultView ?? globalThis.window;
  const summary = detailsEl.querySelector(":scope > summary");
  const panel = detailsEl.querySelector(":scope > .na-appearance-popover");
  if (!summary || !panel || !win) return;
  const rect = summary.getBoundingClientRect();
  const pw = panel.offsetWidth || 280;
  const ph = panel.offsetHeight || 360;
  const vw = win.innerWidth || 1024;
  const vh = win.innerHeight || 768;
  let left = Math.round(rect.right - pw);
  if (left < 8) left = Math.round(rect.left);
  if (left + pw > vw - 8) left = Math.max(8, vw - pw - 8);
  let top = Math.round(rect.bottom + 4);
  if (top + ph > vh - 8 && rect.top - ph - 4 >= 8) {
    top = Math.round(rect.top - ph - 4);
  } else if (top + ph > vh - 8) {
    top = Math.max(8, vh - ph - 8);
  }
  panel.style.left = `${left}px`;
  panel.style.top = `${top}px`;
}

function bindAppearanceDetails(detailsEl, doc) {
  if (!detailsEl || detailsEl.__naShellAppearanceBound) return () => {};
  const win = doc?.defaultView ?? globalThis.window;
  let popDismiss = null;

  const closeMenu = () => {
    if (!detailsEl.open) return;
    detailsEl.open = false;
    if (popDismiss) {
      popDismiss();
      popDismiss = null;
    }
    detailsEl.querySelector(":scope > summary")?.focus?.();
  };

  const onToggle = () => {
    if (detailsEl.open) {
      positionPopover(detailsEl, doc);
      if (!popDismiss) {
        popDismiss = pushDismissLayer(() => {
          if (!detailsEl.open) return false;
          closeMenu();
          return true;
        }, doc);
      }
    } else if (popDismiss) {
      popDismiss();
      popDismiss = null;
    }
  };

  const onPointerDown = (event) => {
    if (detailsEl.open && !detailsEl.contains(event.target)) {
      detailsEl.open = false;
      if (popDismiss) {
        popDismiss();
        popDismiss = null;
      }
    }
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape" && detailsEl.open) {
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
    }
  };

  const onResize = () => {
    if (detailsEl.open) positionPopover(detailsEl, doc);
  };

  detailsEl.addEventListener("toggle", onToggle);
  detailsEl.addEventListener("keydown", onKeyDown);
  doc?.addEventListener?.("pointerdown", onPointerDown, true);
  win?.addEventListener?.("resize", onResize);

  const dispose = () => {
    detailsEl.removeEventListener("toggle", onToggle);
    detailsEl.removeEventListener("keydown", onKeyDown);
    doc?.removeEventListener?.("pointerdown", onPointerDown, true);
    win?.removeEventListener?.("resize", onResize);
    if (popDismiss) {
      popDismiss();
      popDismiss = null;
    }
    delete detailsEl.__naShellAppearanceBound;
  };
  detailsEl.__naShellAppearanceBound = dispose;
  return dispose;
}

/**
 * Initializes sidebar collapse persistence and standalone .na-appearance Escape/outside-click handling.
 * @param {HTMLElement | null} root Shell root element (.na-shell).
 * @param {object} [options] Configuration options.
 * @param {string} [options.storagePrefix="na.ui"] localStorage key prefix.
 * @param {boolean} [options.bindToggle=true] Attach click handler to [data-na-shell-toggle].
 * @param {boolean} [options.bindAppearance=true] Bind Escape and outside-click on .na-appearance.
 * @param {(collapsed: boolean) => void} [options.onToggle] Optional state callback.
 */
export function initShell(root, options = {}) {
  const storagePrefix = options.storagePrefix || "na.ui";
  const bindToggle = options.bindToggle !== false;
  const bindAppearance = options.bindAppearance !== false;
  const onToggle = typeof options.onToggle === "function" ? options.onToggle : null;
  const doc = root?.ownerDocument ?? globalThis.document;

  let collapsed = readMenuState(storagePrefix);
  const cleanups = [];

  const applyCollapsed = (next, persist = false) => {
    collapsed = !!next;
    if (root?.classList) {
      root.classList.toggle("na-menu-collapsed", collapsed);
    }
    const toggleBtn = root?.querySelector?.("[data-na-shell-toggle]");
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-expanded", String(!collapsed));
      const icon = toggleBtn.querySelector("i.ti");
      if (icon?.classList) {
        icon.classList.toggle("ti-layout-sidebar-left-expand", collapsed);
        icon.classList.toggle("ti-layout-sidebar-left-collapse", !collapsed);
      }
    }
    if (persist) {
      writeMenuState(storagePrefix, collapsed);
    }
    if (onToggle) onToggle(collapsed);
  };

  if (bindToggle && root) {
    applyCollapsed(collapsed, false);
    const toggleBtn = root.querySelector?.("[data-na-shell-toggle]");
    if (toggleBtn && typeof toggleBtn.addEventListener === "function") {
      const handler = () => applyCollapsed(!collapsed, true);
      toggleBtn.addEventListener("click", handler);
      cleanups.push(() => toggleBtn.removeEventListener("click", handler));
    }
  }

  if (bindAppearance && root && typeof root.querySelectorAll === "function") {
    for (const details of root.querySelectorAll(".na-appearance")) {
      cleanups.push(bindAppearanceDetails(details, doc));
    }
  }

  return {
    isCollapsed: () => collapsed,
    setCollapsed(next) {
      applyCollapsed(next, true);
    },
    toggle() {
      applyCollapsed(!collapsed, true);
    },
    dispose() {
      while (cleanups.length > 0) {
        const fn = cleanups.pop();
        fn?.();
      }
    },
  };
}
