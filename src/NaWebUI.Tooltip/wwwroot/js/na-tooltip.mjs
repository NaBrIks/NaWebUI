// NaWebUI Custom Tooltip Engine (data-tooltip, >= 32px clearance, focus/blur cleanup, top-layer popover)
import { computeFloatingPosition, createNaId, topmostOpenDialog } from "../../NaWebUI.Core/js/na-core.mjs";

const GLOBAL_STATE_KEY = "__naTooltipControllerV1";

/**
 * Idempotently initializes the declarative `data-tooltip` engine on the given document.
 * Guarantees >= 32px pointer/anchor clearance, no stuck tooltip on mouse click blur/leave,
 * and Escape hides only the tooltip without closing an open <dialog>.
 */
export function initTooltips(options = {}) {
  const doc = options.document ?? globalThis.document;
  if (!doc || !doc.body) return null;
  if (doc[GLOBAL_STATE_KEY]) return doc[GLOBAL_STATE_KEY];

  const gap = Math.max(32, options.gap ?? 32);
  const hoverDelayMs = options.hoverDelayMs ?? 180;
  const tooltip = doc.createElement("div");
  tooltip.id = createNaId("na-tip");
  tooltip.className = "na-tooltip";
  tooltip.setAttribute("role", "tooltip");
  tooltip.setAttribute("popover", "manual");
  tooltip.hidden = true;
  doc.body.appendChild(tooltip);

  let active = null;
  let hovered = null;
  let focused = null;
  let dismissed = null;
  let keyboardMode = false;
  let pointer = null;
  let hoverTimer = null;
  let focusTimer = null;
  let rafId = null;

  function tooltipsEnabledFor(el) {
    const scope = el?.closest?.("[data-na-tooltips]");
    if (scope && scope.getAttribute("data-na-tooltips") === "false") return false;
    return doc.documentElement?.dataset?.naTooltips !== "false";
  }

  function findSource(target) {
    if (!target || typeof target.closest !== "function") return null;
    const el = target.closest("[data-tooltip]");
    if (!el) return null;
    const text = el.getAttribute("data-tooltip");
    if (!text || !text.trim()) return null;
    return el;
  }

  function isAllowedInCurrentDialog(el) {
    const top = topmostOpenDialog(doc);
    if (!top) return true;
    return top.contains(el);
  }

  function mountHostFor(el) {
    return el?.closest?.("dialog[open]") || el?.closest?.(".na-shell") || doc.body;
  }

  function hide() {
    if (hoverTimer) { clearTimeout(hoverTimer); hoverTimer = null; }
    if (focusTimer) { clearTimeout(focusTimer); focusTimer = null; }
    if (active) {
      const prev = active.getAttribute("aria-describedby");
      if (prev === tooltip.id) {
        active.removeAttribute("aria-describedby");
      } else if (prev) {
        const parts = prev.split(/\s+/).filter((p) => p && p !== tooltip.id);
        if (parts.length) active.setAttribute("aria-describedby", parts.join(" "));
        else active.removeAttribute("aria-describedby");
      }
    }
    active = null;
    tooltip.style.maxHeight = "";
    if (!tooltip.hidden) {
      try {
        if (typeof tooltip.hidePopover === "function" && tooltip.matches(":popover-open")) {
          tooltip.hidePopover();
        }
      } catch {
        // Ignore if popover state already closed during dialog teardown.
      }
      tooltip.hidden = true;
    }
  }

  function position() {
    if (!active || !active.isConnected || !active.getClientRects().length) {
      hide();
      return;
    }
    const rect = active.getBoundingClientRect();
    const tipRect = tooltip.getBoundingClientRect();
    const win = doc.defaultView || globalThis;
    const pos = computeFloatingPosition(
      rect,
      { width: tipRect.width || 160, height: tipRect.height || 32 },
      { width: win.innerWidth || 1024, height: win.innerHeight || 768 },
      { gap, margin: 12, pointer }
    );
    tooltip.style.left = `${pos.left}px`;
    tooltip.style.top = `${pos.top}px`;
    if (pos.maxHeight !== null) {
      tooltip.style.maxHeight = `${pos.maxHeight}px`;
    } else {
      tooltip.style.maxHeight = "";
    }
  }

  function show(el) {
    if (!el || !el.isConnected || !tooltipsEnabledFor(el) || !isAllowedInCurrentDialog(el)) {
      hide();
      return;
    }
    const text = el.getAttribute("data-tooltip");
    if (!text || !text.trim()) {
      hide();
      return;
    }
    if (dismissed === el) return;

    const host = mountHostFor(el);
    if (tooltip.parentElement !== host) {
      try {
        if (typeof tooltip.hidePopover === "function" && tooltip.matches(":popover-open")) {
          tooltip.hidePopover();
        }
      } catch {
        // Ignore prior popover state on re-parenting.
      }
      host.appendChild(tooltip);
    }

    if (active && active !== el) {
      hide();
    }

    active = el;
    tooltip.textContent = text;
    tooltip.hidden = false;
    try {
      if (typeof tooltip.showPopover === "function" && !tooltip.matches(":popover-open")) {
        tooltip.showPopover();
      }
    } catch {
      // Fallback to fixed z-index positioning when Popover API is unavailable.
    }

    const prevDesc = el.getAttribute("aria-describedby");
    if (!prevDesc) {
      el.setAttribute("aria-describedby", tooltip.id);
    } else if (!prevDesc.split(/\s+/).includes(tooltip.id)) {
      el.setAttribute("aria-describedby", `${prevDesc} ${tooltip.id}`);
    }
    position();
  }

  function scheduleShow(el, delayMs, isFocus) {
    if (isFocus) {
      if (focusTimer) clearTimeout(focusTimer);
      focusTimer = setTimeout(() => {
        focusTimer = null;
        if (focused === el) show(el);
      }, delayMs);
    } else {
      if (hoverTimer) clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        hoverTimer = null;
        if (hovered === el) show(el);
      }, delayMs);
    }
  }

  const onPointerOver = (event) => {
    pointer = { x: event.clientX, y: event.clientY };
    const src = findSource(event.target);
    if (src === hovered) return;
    hovered = src;
    dismissed = null;
    if (!src) {
      if (!focused) hide();
      return;
    }
    scheduleShow(src, active ? 40 : hoverDelayMs, false);
  };

  const onPointerOut = (event) => {
    if (!hovered) return;
    const next = findSource(event.relatedTarget);
    if (next === hovered) return;
    hovered = null;
    if (hoverTimer) { clearTimeout(hoverTimer); hoverTimer = null; }
    if (active && active !== focused) {
      hide();
    }
  };

  const onPointerMove = (event) => {
    pointer = { x: event.clientX, y: event.clientY };
    if (!active || rafId !== null) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      if (active) position();
    });
  };

  const onPointerDown = () => {
    keyboardMode = false;
    focused = null;
    dismissed = null;
    hide();
  };

  const onKeyDown = (event) => {
    if (event.key === "Escape" && active) {
      dismissed = active;
      hide();
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (!["Shift", "Control", "Alt", "Meta"].includes(event.key)) {
      keyboardMode = true;
    }
  };

  const onFocusIn = (event) => {
    if (!keyboardMode) {
      focused = null;
      return;
    }
    const src = findSource(event.target);
    focused = src;
    dismissed = null;
    if (src) scheduleShow(src, 0, true);
  };

  const onFocusOut = (event) => {
    const next = findSource(event.relatedTarget);
    focused = next;
    if (!focused && !hovered) {
      hide();
    }
  };

  const onScroll = (event) => {
    if (event.target === tooltip) return;
    if (active) hide();
  };

  const onDialogClose = () => {
    hovered = null;
    focused = null;
    hide();
  };

  const onWindowBlur = () => {
    hovered = null;
    focused = null;
    hide();
  };

  const onWindowResize = () => {
    if (active) position();
  };

  const win = doc.defaultView || globalThis;
  doc.addEventListener("pointerover", onPointerOver, true);
  doc.addEventListener("pointerout", onPointerOut, true);
  doc.addEventListener("pointermove", onPointerMove, true);
  doc.addEventListener("pointerdown", onPointerDown, true);
  doc.addEventListener("keydown", onKeyDown, true);
  doc.addEventListener("focusin", onFocusIn, true);
  doc.addEventListener("focusout", onFocusOut, true);
  doc.addEventListener("scroll", onScroll, true);
  doc.addEventListener("close", onDialogClose, true);
  win.addEventListener("blur", onWindowBlur);
  win.addEventListener("resize", onWindowResize);

  const MO = win.MutationObserver ?? globalThis.MutationObserver;
  let observer = null;
  if (typeof MO === "function") {
    observer = new MO(() => {
      if (active && (!active.isConnected || !tooltipsEnabledFor(active))) {
        hide();
      }
    });
    observer.observe(doc.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-tooltip", "data-na-tooltips", "open"],
    });
  }

  const controller = {
    hide,
    refresh() {
      if (active) position();
    },
    dispose() {
      hide();
      if (observer) observer.disconnect();
      doc.removeEventListener("pointerover", onPointerOver, true);
      doc.removeEventListener("pointerout", onPointerOut, true);
      doc.removeEventListener("pointermove", onPointerMove, true);
      doc.removeEventListener("pointerdown", onPointerDown, true);
      doc.removeEventListener("keydown", onKeyDown, true);
      doc.removeEventListener("focusin", onFocusIn, true);
      doc.removeEventListener("focusout", onFocusOut, true);
      doc.removeEventListener("scroll", onScroll, true);
      doc.removeEventListener("close", onDialogClose, true);
      win.removeEventListener("blur", onWindowBlur);
      win.removeEventListener("resize", onWindowResize);
      tooltip.remove();
      delete doc[GLOBAL_STATE_KEY];
    },
  };

  doc[GLOBAL_STATE_KEY] = controller;
  return controller;
}
