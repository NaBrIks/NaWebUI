// NaWebUI.Ribbon interaction controller & standalone renderer
// Zero external dependencies, HTTP-safe, guarded for headless node:test.
import { createNaId } from "../../NaWebUI.Core/js/na-core.mjs";

const instances = new WeakMap();
const catalogType = "application/x-nawebui-ribbon-catalog-v1";
const localType = "application/x-nawebui-ribbon-local-v1";

/**
 * Populates drag-and-drop payload for external catalog items dragged onto the ribbon.
 */
export function setExternalDrag(event, scope, item) {
  if (!event?.dataTransfer || !scope || typeof item?.actionKey !== "string") return false;
  event.dataTransfer.setData(catalogType, JSON.stringify({ scope, item }));
  event.dataTransfer.effectAllowed = "copy";
  return true;
}

/**
 * Pure keyboard tab navigation helper. Handles ArrowLeft/Right (horizontal),
 * ArrowUp/Down (vertical), Home, and End with wrap-around.
 */
export function nextTabIndex(index, key, count, vertical) {
  if (count <= 0 || index < 0) return -1;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  if (key === (vertical ? "ArrowDown" : "ArrowRight")) return (index + 1) % count;
  if (key === (vertical ? "ArrowUp" : "ArrowLeft")) return (index + count - 1) % count;
  return -1;
}

const findNode = (root, id) =>
  [...(root?.querySelectorAll?.("[data-na-rk-node]") ?? [])].find(
    (element) => element.dataset.naRkNode === id && element.closest("[data-na-rk-root]") === root
  );

/**
 * Restores keyboard focus to a ribbon node (or the active tab as fallback).
 */
export function focusNode(root, id) {
  if (!root) return;
  const element = findNode(root, id);
  const target = element?.matches?.("button, a, input, select")
    ? element
    : element?.querySelector?.("button:not(:disabled), a, input:not(:disabled), select:not(:disabled)");
  (target ?? root.querySelector?.("[role=tab][aria-selected=true]"))?.focus?.();
}

/**
 * Opens and viewport-clamps the ribbon placement edit dialog next to its anchor node.
 */
export function openMenu(root, menu, id) {
  const anchor = findNode(root, id);
  if (!anchor || !menu?.isConnected) return;
  if (!menu.open && typeof menu.show === "function") menu.show();
  const rect = anchor.getBoundingClientRect();
  const win = root.ownerDocument?.defaultView ?? globalThis.window;
  const bounds = menu.getBoundingClientRect();
  const vw = win?.innerWidth ?? 1024;
  const vh = win?.innerHeight ?? 768;
  menu.style.left = `${Math.max(6, Math.min(rect.left, vw - bounds.width - 6))}px`;
  menu.style.top = `${Math.max(6, Math.min(rect.bottom + 3, vh - bounds.height - 6))}px`;
  menu.querySelector?.("input, button:not(:disabled)")?.focus?.();
}

function insertionAt(node, x, y, vertical) {
  const rect = node.getBoundingClientRect();
  const sibling = node.nextElementSibling ?? node.previousElementSibling;
  const siblingRect = sibling?.getBoundingClientRect();
  const stacked = vertical || (node.dataset.naRkKind === "item" && siblingRect?.left === rect.left);
  const after = stacked ? y >= (rect.top + rect.bottom) / 2 : x >= (rect.left + rect.right) / 2;
  return {
    element: node,
    parent: node.dataset.naRkParent,
    before: (after ? node.nextElementSibling : node)?.dataset.naRkNode ?? null,
    marker: `${after ? "after" : "before"}-${stacked ? "block" : "inline"}`,
  };
}

function readExternal(transfer, scope) {
  if (!scope) return null;
  try {
    const payload = JSON.parse(transfer.getData(catalogType));
    const item = payload?.item;
    if (
      payload?.scope !== scope ||
      typeof item?.actionKey !== "string" ||
      !item.actionKey.length ||
      item.actionKey.length > 512
    ) {
      return null;
    }
    return {
      actionKey: item.actionKey,
      title: typeof item.title === "string" ? item.title.slice(0, 120) : null,
      iconKey: typeof item.iconKey === "string" ? item.iconKey.slice(0, 120) : null,
      size: [1, 2, 3].includes(item.size) ? item.size : 2,
    };
  } catch {
    return null;
  }
}

/**
 * Attaches drag/drop, hover tab switch, keyboard tab navigation (skipping [data-na-rk-header]),
 * context menu / Shift+F10 forwarding, and ResizeObserver/MutationObserver active-tab reveal
 * with scroll reset on tab switch.
 */
export function attach(root, receiver = null) {
  dispose(root);
  if (!root || typeof root.addEventListener !== "function") return;
  const doc = root.ownerDocument ?? globalThis.document;
  const belongs = (element) => element?.closest?.("[data-na-rk-root]") === root;
  const vertical = () => !!root.matches?.(".na-rk-left, .na-rk-right");
  const editing = () => root.dataset?.naRkEditing === "true";

  let drag;
  let marker;
  let hover;
  let hoverTimer;
  let lastActiveTab;

  const invoke = (method, ...args) => {
    if (!receiver || typeof receiver.invokeMethodAsync !== "function") return Promise.resolve();
    return receiver.invokeMethodAsync(method, ...args).catch((error) => {
      if (globalThis.console?.error) {
        globalThis.console.error("Failed to dispatch ribbon action.", error);
      }
    });
  };

  const clearMarker = () => {
    marker?.removeAttribute?.("data-na-rk-marker");
    marker = undefined;
  };
  const clearHover = () => {
    clearTimeout(hoverTimer);
    hover = undefined;
  };
  const reset = () => {
    drag = undefined;
    clearMarker();
    clearHover();
  };

  const revealActiveTab = () => {
    const tab = root.querySelector?.('.na-rk-tab[aria-selected="true"]');
    if (!tab) return;
    const tabs = tab.parentElement;
    if (tabs && typeof tabs.getBoundingClientRect === "function" && typeof tab.getBoundingClientRect === "function") {
      const bounds = tabs.getBoundingClientRect();
      const item = tab.getBoundingClientRect();
      if (vertical()) {
        if (item.top < bounds.top) tabs.scrollTop += item.top - bounds.top;
        else if (item.bottom > bounds.bottom) tabs.scrollTop += item.bottom - bounds.bottom;
      } else {
        if (item.left < bounds.left) tabs.scrollLeft += item.left - bounds.left;
        else if (item.right > bounds.right) tabs.scrollLeft += item.right - bounds.right;
      }
    }

    const tabId = tab.dataset?.naRkTab;
    if (tabId !== undefined && lastActiveTab !== tabId) {
      lastActiveTab = tabId;
      const panel = root.querySelector?.(".na-rk-panel");
      if (panel) {
        panel.scrollLeft = 0;
        panel.scrollTop = 0;
      }
    }
  };

  const dragstart = (event) => {
    reset();
    if (!editing() || !event.dataTransfer) return;
    const source = event.target?.closest?.("[draggable=true]");
    if (!source) return;
    if (belongs(source)) {
      const node = source.closest("[data-na-rk-node]");
      if (!node) return;
      drag = { id: node.dataset.naRkNode, kind: node.dataset.naRkKind };
      event.dataTransfer.setData(localType, root.dataset.naRkRoot);
      event.dataTransfer.effectAllowed = "move";
    } else if (
      root.dataset.naRkExternalScope &&
      source.dataset?.ribbonCatalogScope === root.dataset.naRkExternalScope
    ) {
      setExternalDrag(event, root.dataset.naRkExternalScope, { actionKey: source.dataset.ribbonCatalog });
    }
  };

  const targetAt = (event, kind) => {
    if (!belongs(event.target)) return null;
    const tab = event.target.closest("[data-na-rk-tab]");
    const group = event.target.closest("[data-na-rk-kind=group]");
    const node = event.target.closest("[data-na-rk-kind=item]");
    if (tab) {
      if (kind === "tab") return insertionAt(tab, event.clientX, event.clientY, vertical());
      const parent =
        kind === "group" ? (tab.dataset.naRkTabAdd === "true" ? tab.dataset.naRkTab : null) : tab.dataset.naRkTabGroup;
      return parent ? { element: tab, parent, before: null, marker: "end" } : null;
    }
    if (kind === "group") return group ? insertionAt(group, event.clientX, event.clientY, vertical()) : null;
    if (kind !== "item") return null;
    const target = event.target.closest("[data-na-rk-target]");
    if (!target) return null;
    return node && node.dataset.naRkParent === target.dataset.naRkTarget
      ? insertionAt(node, event.clientX, event.clientY, vertical())
      : { element: target, parent: target.dataset.naRkTarget, before: null, marker: "end" };
  };

  const isExternal = (event) =>
    root.dataset.naRkExternalScope && event.dataTransfer?.types?.includes(catalogType);

  const dragover = (event) => {
    if (!editing() || !event.dataTransfer) return;
    const external = isExternal(event);
    if (!drag && !external) return;
    const target = targetAt(event, drag?.kind ?? "item");
    clearMarker();
    if (!target || (drag && (target.before === drag.id || target.element.dataset.naRkNode === drag.id))) {
      clearHover();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = drag ? "move" : "copy";
    marker = target.element;
    marker.dataset.naRkMarker = target.marker;
    const tab = target.element.dataset.naRkTab;
    if (external && tab && target.element.getAttribute("aria-selected") !== "true") {
      if (hover !== tab) {
        clearHover();
        hover = tab;
        hoverTimer = setTimeout(() => void invoke("RibbonHoverTab", tab), 350);
      }
    } else {
      clearHover();
    }
    const scroller = event.target.closest?.(".na-rk-panel, .na-rk-tabs");
    if (scroller) {
      const rect = scroller.getBoundingClientRect();
      const coordinate = vertical() ? event.clientY : event.clientX;
      const [start, end] = vertical() ? [rect.top, rect.bottom] : [rect.left, rect.right];
      const delta = coordinate < start + 22 ? -10 : coordinate > end - 22 ? 10 : 0;
      if (delta) scroller.scrollBy(vertical() ? 0 : delta, vertical() ? delta : 0);
    }
  };

  const drop = (event) => {
    if (!editing() || !event.dataTransfer || (!drag && !isExternal(event))) return;
    const target = targetAt(event, drag?.kind ?? "item");
    if (!target || !target.parent) {
      reset();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (
      drag &&
      event.dataTransfer.getData(localType) === root.dataset.naRkRoot &&
      target.before !== drag.id &&
      target.element.dataset.naRkNode !== drag.id
    ) {
      void invoke("RibbonMove", drag.id, target.parent, target.before);
    } else if (!drag) {
      const item = readExternal(event.dataTransfer, root.dataset.naRkExternalScope);
      if (item) void invoke("RibbonDrop", item, target.parent, target.before);
    }
    reset();
  };

  const dragleave = (event) => {
    if (!belongs(event.relatedTarget)) {
      clearMarker();
      clearHover();
    }
  };

  const keydown = (event) => {
    if (!belongs(event.target) || event.altKey || event.ctrlKey || event.metaKey) return;
    const menu = event.target.closest?.(".na-rk-menu[open]");
    if (menu && event.key === "Escape") {
      event.preventDefault();
      menu.close?.();
      return;
    }
    const node = event.target.closest?.("[data-na-rk-node]");
    if (editing() && node && (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey))) {
      event.preventDefault();
      const bounds = node.getBoundingClientRect();
      void invoke("RibbonMenu", node.dataset.naRkNode, bounds.left, bounds.bottom);
      return;
    }
    const tab = event.target.closest?.("[role=tab]");
    if (!tab || tab.closest?.("[data-na-rk-header]")) return;
    const list = tab.closest?.("[role=tablist]");
    if (!list) return;
    const tabs = list.classList?.contains("na-rk-tabs")
      ? [...(root.querySelectorAll?.(".na-rk-tabs [data-na-rk-tab]") ?? [])].filter(
          (el) => belongs(el) && !el.closest?.("[data-na-rk-header]")
        )
      : [...(list.querySelectorAll?.("[role=tab]") ?? [])].filter((el) => !el.closest?.("[data-na-rk-header]"));
    const index = nextTabIndex(tabs.indexOf(tab), event.key, tabs.length, vertical());
    if (index < 0) return;
    event.preventDefault();
    tabs[index].focus?.();
    tabs[index].click?.();
  };

  const pointerdown = (event) => {
    const menu = root.querySelector?.(".na-rk-menu[open]");
    if (menu && !menu.contains(event.target)) menu.close?.();
    const error = root.querySelector?.(".na-rk-error[open]");
    if (error && !error.contains(event.target)) error.open = false;
  };

  doc?.addEventListener?.("dragstart", dragstart, true);
  doc?.addEventListener?.("dragend", reset, true);
  doc?.addEventListener?.("pointerdown", pointerdown, true);
  root.addEventListener("dragover", dragover);
  root.addEventListener("dragleave", dragleave);
  root.addEventListener("drop", drop);
  root.addEventListener("keydown", keydown);

  const RO = doc?.defaultView?.ResizeObserver ?? globalThis.ResizeObserver;
  const MO = doc?.defaultView?.MutationObserver ?? globalThis.MutationObserver;
  const resizeObserver = typeof RO === "function" ? new RO(() => revealActiveTab()) : null;
  const mutationObserver = typeof MO === "function" ? new MO(() => revealActiveTab()) : null;
  resizeObserver?.observe(root);
  mutationObserver?.observe(root, {
    subtree: true,
    attributes: true,
    attributeFilter: ["aria-selected"],
  });
  revealActiveTab();

  instances.set(root, () => {
    doc?.removeEventListener?.("dragstart", dragstart, true);
    doc?.removeEventListener?.("dragend", reset, true);
    doc?.removeEventListener?.("pointerdown", pointerdown, true);
    root.removeEventListener("dragover", dragover);
    root.removeEventListener("dragleave", dragleave);
    root.removeEventListener("drop", drop);
    root.removeEventListener("keydown", keydown);
    resizeObserver?.disconnect();
    mutationObserver?.disconnect();
    reset();
  });
}

/**
 * Detaches all event listeners and observers registered for the ribbon root.
 */
export function dispose(root) {
  instances.get(root)?.();
  instances.delete(root);
}

function normalizeTablerIcon(icon) {
  if (!icon || typeof icon !== "string") return "";
  const trimmed = icon.trim();
  if (trimmed.startsWith("ti ")) return trimmed;
  if (trimmed.startsWith("ti-")) return `ti ${trimmed}`;
  return `ti ti-${trimmed}`;
}

function buildStandaloneItem(doc, item, parentId, onCommand) {
  const size = [1, 2, 3].includes(item.size) ? item.size : 2;
  const wrapper = doc.createElement("div");
  wrapper.className = `na-rk-item na-rk-size-${size}${item.startNewColumn ? " na-rk-col-break" : ""}`;
  wrapper.dataset.naRkNode = item.id;
  wrapper.dataset.naRkParent = parentId;
  wrapper.dataset.naRkKind = "item";

  const showLabel = item.showLabel !== false;
  const tooltip = item.tooltip || (showLabel ? "" : item.title || "");

  if (item.kind === "separator") {
    const sep = doc.createElement("div");
    sep.className = "na-rk-separator";
    sep.setAttribute("role", "separator");
    sep.setAttribute("aria-orientation", "vertical");
    wrapper.appendChild(sep);
    return wrapper;
  }

  if (item.kind === "status") {
    const span = doc.createElement("span");
    span.className = "na-rk-action na-rk-status";
    if (tooltip) span.setAttribute("data-tooltip", tooltip);
    appendItemInner(doc, span, item, showLabel);
    wrapper.appendChild(span);
    return wrapper;
  }

  const btn = doc.createElement("button");
  btn.type = "button";
  btn.className = showLabel ? "na-rk-action" : "na-rk-action na-rk-icon-only";
  btn.disabled = !!item.disabled;
  if (item.title) btn.setAttribute("aria-label", item.title);
  if (tooltip) btn.setAttribute("data-tooltip", tooltip);
  if (item.kind === "toggle" || item.checked) {
    btn.setAttribute("aria-pressed", item.checked ? "true" : "false");
  }
  btn.addEventListener("click", () => onCommand?.(item.id, item));
  appendItemInner(doc, btn, item, showLabel);
  wrapper.appendChild(btn);
  return wrapper;
}

function appendItemInner(doc, el, item, showLabel) {
  if (item.icon) {
    const icon = doc.createElement("i");
    icon.className = `na-rk-icon-font ${normalizeTablerIcon(item.icon)}`;
    icon.setAttribute("aria-hidden", "true");
    el.appendChild(icon);
  }
  const label = doc.createElement("span");
  label.className = showLabel ? "na-rk-label" : "na-rk-sr-only";
  label.textContent = item.title || "";
  el.appendChild(label);
}

/**
 * Mounts a pure HTML+JS command ribbon without Blazor (for standalone controller apps).
 * Supports tabs with Start/End alignment, headerContent, groups, actions, active-tab highlight,
 * and onCommand(id) callback.
 */
export function mountStandaloneRibbon(container, config = {}) {
  const doc = container?.ownerDocument ?? globalThis.document;
  if (!container || !doc?.createElement) {
    return { setActiveTab() {}, setCollapsed() {}, getActiveTab: () => null, dispose() {} };
  }

  const instanceId = createNaId("na-rk");
  const orientation = ["left", "right"].includes(config.orientation) ? config.orientation : "top";
  const tabs = Array.isArray(config.tabs) ? config.tabs : [];
  const leading = Array.isArray(config.leading) ? config.leading : [];
  const trailing = Array.isArray(config.trailing) ? config.trailing : [];
  const onCommand = typeof config.onCommand === "function" ? config.onCommand : null;
  const onTabChange = typeof config.onTabChange === "function" ? config.onTabChange : null;

  let activeTabId = config.activeTabId ?? tabs[0]?.id ?? null;
  let collapsed = !!config.collapsed;
  const panelled = !!config.panelled;

  const header = doc.createElement("header");
  header.dataset.naRkRoot = instanceId;
  header.setAttribute("aria-label", config.ariaLabel || "Command ribbon");

  // Build headerContent slot once so tab switches preserve live DOM nodes, listeners, and open menus.
  let headerSlot = null;
  if (config.headerContent !== undefined && config.headerContent !== null) {
    headerSlot = doc.createElement("div");
    headerSlot.className = "na-rk-header-content";
    headerSlot.dataset.naRkHeader = "true";
    if (typeof config.headerContent === "function") {
      config.headerContent(headerSlot);
    } else if (typeof config.headerContent === "string") {
      headerSlot.innerHTML = config.headerContent;
    } else {
      headerSlot.appendChild(config.headerContent);
    }
  }

  const syncRootClass = () => {
    header.className =
      `na-rk-ribbon na-rk-${orientation}` +
      (collapsed ? " na-rk-collapsed" : "") +
      (panelled ? " na-rk-panelled" : "");
  };

  const render = () => {
    syncRootClass();
    header.innerHTML = "";

    const leadingEl = doc.createElement("div");
    leadingEl.className = "na-rk-leading";
    for (const item of leading) {
      leadingEl.appendChild(buildStandaloneItem(doc, item, "ribbon.leading", onCommand));
    }
    header.appendChild(leadingEl);

    const caption = doc.createElement("div");
    caption.className = "na-rk-caption";

    const renderTabGroup = (alignment) => {
      const list = tabs.filter((t) => (t.alignment === "end" ? "end" : "start") === alignment);
      if (list.length === 0) return;
      const nav = doc.createElement("nav");
      nav.className = alignment === "end" ? "na-rk-tabs na-rk-tabs-end" : "na-rk-tabs";
      nav.setAttribute("role", "tablist");
      nav.setAttribute("aria-orientation", orientation === "top" ? "horizontal" : "vertical");

      for (const tab of list) {
        const btn = doc.createElement("button");
        const selected = tab.id === activeTabId;
        btn.type = "button";
        btn.className = "na-rk-tab";
        btn.setAttribute("role", "tab");
        btn.dataset.naRkTab = tab.id;
        btn.dataset.naRkNode = tab.id;
        btn.dataset.naRkAlign = alignment;
        btn.setAttribute("aria-selected", selected ? "true" : "false");
        btn.tabIndex = selected ? 0 : -1;
        btn.textContent = tab.title || "";
        btn.addEventListener("click", () => {
          if (activeTabId === tab.id && !collapsed) return;
          activeTabId = tab.id;
          collapsed = false;
          render();
          onTabChange?.(tab.id);
        });
        nav.appendChild(btn);
      }
      caption.appendChild(nav);
    };

    renderTabGroup("start");
    renderTabGroup("end");

    const tools = doc.createElement("div");
    tools.className = "na-rk-caption-tools";
    if (trailing.length > 0) {
      const trailingEl = doc.createElement("div");
      trailingEl.className = "na-rk-trailing";
      for (const item of trailing) {
        trailingEl.appendChild(buildStandaloneItem(doc, item, "ribbon.trailing", onCommand));
      }
      tools.appendChild(trailingEl);
    }
    if (headerSlot) {
      tools.appendChild(headerSlot);
    }
    caption.appendChild(tools);
    header.appendChild(caption);

    const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0] ?? null;
    if (!collapsed && activeTab) {
      const panel = doc.createElement("div");
      panel.className = "na-rk-panel";
      panel.id = `${instanceId}-panel`;
      panel.setAttribute("role", "tabpanel");

      for (const group of activeTab.groups ?? []) {
        const sec = doc.createElement("section");
        sec.className = "na-rk-group";
        sec.setAttribute("aria-label", group.title || "");
        sec.dataset.naRkNode = group.id;
        sec.dataset.naRkParent = activeTab.id;
        sec.dataset.naRkKind = "group";

        const items = doc.createElement("div");
        items.className = "na-rk-group-items";
        for (const item of group.items ?? []) {
          items.appendChild(buildStandaloneItem(doc, item, group.id, onCommand));
        }
        sec.appendChild(items);

        if (group.title) {
          const lbl = doc.createElement("span");
          lbl.className = "na-rk-group-label";
          lbl.textContent = group.title;
          sec.appendChild(lbl);
        }
        panel.appendChild(sec);
      }
      header.appendChild(panel);
    }
  };

  container.innerHTML = "";
  container.appendChild(header);
  render();
  attach(header, null);

  return {
    getActiveTab: () => activeTabId,
    setActiveTab(id) {
      if (!tabs.some((t) => t.id === id)) return;
      activeTabId = id;
      collapsed = false;
      render();
      onTabChange?.(id);
    },
    setCollapsed(next) {
      collapsed = !!next;
      render();
    },
    dispose() {
      dispose(header);
      header.remove();
    },
  };
}
