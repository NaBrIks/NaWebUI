// NaWebUI.Graph — Optional zero-dependency graph editor plugin.
// Imported lazily only when editing is enabled; keeps core viewer lean and read-only by default.

function fmt(n) {
  return Number.isFinite(n) ? (Math.round(n * 100) / 100).toString() : "0";
}

/**
 * Returns the nearest handle candidate within `radius` model pixels, or `null`.
 * Pure helper (node:test compatible, no DOM required).
 */
export function findNearestSnapTarget(x, y, candidates = [], radius = 24) {
  const maxD = Math.max(0, Number(radius) || 24);
  let best = null;
  let bestDist = maxD;
  for (const c of candidates) {
    if (!c || !c.handle) continue;
    const d = Math.hypot(x - c.handle.x, y - c.handle.y);
    if (d <= bestDist) {
      bestDist = d;
      best = { node: c.node, handle: c.handle, dist: d };
    }
  }
  return best;
}

/**
 * Returns the smallest-area region whose padded member bounds contain `(x, y)`, or `null`.
 * Pure helper (node:test compatible, no DOM required).
 */
export function hitTestRegion(x, y, regions = [], nodes = [], pad = 28) {
  const byId = new Map(nodes.map((n) => [String(n.id), n]));
  let bestId = null;
  let bestArea = Infinity;
  for (const r of regions) {
    const ids = Array.isArray(r.nodeIds) ? r.nodeIds : [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let count = 0;
    for (const nid of ids) {
      const n = byId.get(String(nid));
      if (!n) continue;
      minX = Math.min(minX, n.x - pad);
      minY = Math.min(minY, n.y - pad);
      maxX = Math.max(maxX, n.x + (n.width ?? n.w ?? 156) + pad);
      maxY = Math.max(maxY, n.y + (n.height ?? n.h ?? 46) + pad);
      count += 1;
    }
    if (count === 0) continue;
    if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
      const area = (maxX - minX) * (maxY - minY);
      if (area < bestArea) {
        bestArea = area;
        bestId = String(r.id);
      }
    }
  }
  return bestId;
}

/**
 * Returns `true` when axis-aligned rectangles `rect` and `box` intersect.
 * Pure helper (node:test compatible, no DOM required).
 */
export function rectIntersectsBox(rect, box) {
  const rx1 = Math.min(rect.x, rect.x + rect.w);
  const ry1 = Math.min(rect.y, rect.y + rect.h);
  const rx2 = Math.max(rect.x, rect.x + rect.w);
  const ry2 = Math.max(rect.y, rect.y + rect.h);
  return rx2 >= box.x && rx1 <= box.x + box.w && ry2 >= box.y && ry1 <= box.y + box.h;
}

/**
 * Creates a pluggable interactive editor plugin for `NaGraph`:
 * - floating connection handles ("шарики") with magnetic snapping & live `canConnect` validation
 * - `Ctrl + drag` node reparenting across Chaikin regions with live drop-target highlight
 * - `Ctrl + click` multi-selection & `Shift + drag` marquee box selection + group dragging
 * - `Delete` / `Backspace` removal callback & `Escape` cancellation
 */
export function createGraphEditor(options = {}) {
  const allowConnect = options.allowConnect !== false;
  const allowReparent = options.allowReparent !== false;
  const allowMultiSelect = options.allowMultiSelect !== false;
  const allowDelete = options.allowDelete !== false;
  const alwaysShowHandles = Boolean(options.alwaysShowHandles);
  const snapRadius = Math.max(8, Number(options.snapRadius) || 24);
  const defaultEdgeType = String(options.defaultEdgeType || "data");
  const defaultEdgeStatus = String(options.defaultEdgeStatus || "accent");
  const canConnect = typeof options.canConnect === "function" ? options.canConnect : (fromNode, toNode) => fromNode.id !== toNode.id;
  const onEdgeCreate = typeof options.onEdgeCreate === "function" ? options.onEdgeCreate : null;
  const onConnectToEmpty = typeof options.onConnectToEmpty === "function" ? options.onConnectToEmpty : null;
  const onNodeRegionChange = typeof options.onNodeRegionChange === "function" ? options.onNodeRegionChange : null;
  const onDeleteSelection = typeof options.onDeleteSelection === "function" ? options.onDeleteSelection : null;

  return function attach(host) {
    const { root, svg, layers, state, nodeEls, edgeEls, regionEls, getNodeShape, clientToModel, el, hooks } = host;
    const localDisposers = [];
    const handleDisposers = [];
    let activeDraft = null;
    let activeMarquee = null;
    let activeReparent = null;

    root.classList.add("is-editable");
    if (alwaysShowHandles) root.classList.add("is-handles-always");

    function clearHandleListeners() {
      while (handleDisposers.length) handleDisposers.pop()();
      for (const entry of nodeEls.values()) {
        entry.group.querySelectorAll(".na-gv-handles").forEach((g) => g.remove());
      }
    }

    function clearConnectVisuals() {
      root.classList.remove("is-connecting");
      for (const entry of nodeEls.values()) {
        entry.group.classList.remove("is-connect-valid", "is-connect-invalid");
      }
      activeDraft?.wire?.remove();
      activeDraft?.ring?.remove();
      activeDraft = null;
    }

    function cancelMarquee() {
      activeMarquee?.rectEl?.remove();
      activeMarquee = null;
    }

    function clearDropTargets() {
      for (const entry of regionEls.values()) {
        entry.group.classList.remove("is-drop-target", "is-detach-source");
      }
    }

    function updateReparentBadge(badge, node, text, mode) {
      if (!badge) return;
      const w = Math.max(88, String(text).length * 6.8 + 20);
      badge.rect.setAttribute("x", fmt(-w * 0.5));
      badge.rect.setAttribute("width", fmt(w));
      badge.label.textContent = text;
      badge.group.classList.toggle("is-attach", mode === "attach");
      badge.group.classList.toggle("is-detach", mode === "detach");
      badge.group.setAttribute("transform", `translate(${fmt(node.x + node.width * 0.5)}, ${fmt(node.y - 20)})`);
    }

    function createReparentBadge(node) {
      const group = el("g", { class: "na-gv-reparent-badge" });
      const rect = el("rect", { x: "-48", y: "-10", width: "96", height: "20", rx: "10", class: "na-gv-reparent-pill" });
      const label = el("text", { x: "0", y: "3.5", "text-anchor": "middle", class: "na-gv-reparent-text" });
      group.append(rect, label);
      layers.overlay.appendChild(group);
      return { group, rect, label };
    }

    function cancelActiveReparent() {
      if (!activeReparent) return;
      const { node, ox, oy, badge } = activeReparent;
      node.x = ox;
      node.y = oy;
      nodeEls.get(node.id)?.group.setAttribute("transform", `translate(${fmt(ox)}, ${fmt(oy)})`);
      nodeEls.get(node.id)?.group.classList.remove("is-reparenting");
      badge?.group?.remove();
      clearDropTargets();
      activeReparent.cancelled = true;
      activeReparent = null;
      host.updateEdgesGeometry();
      host.updateAllRegionsGeometry();
    }

    function computeWorldHandles(node) {
      const shape = getNodeShape(node.shape);
      const local = typeof shape.handles === "function"
        ? shape.handles({ x: 0, y: 0, w: node.width, h: node.height })
        : [
            { id: "top", side: "top", x: node.width * 0.5, y: 0, nx: 0, ny: -1 },
            { id: "right", side: "right", x: node.width, y: node.height * 0.5, nx: 1, ny: 0 },
            { id: "bottom", side: "bottom", x: node.width * 0.5, y: node.height, nx: 0, ny: 1 },
            { id: "left", side: "left", x: 0, y: node.height * 0.5, nx: -1, ny: 0 },
          ];
      return local.map((h) => ({ ...h, x: node.x + h.x, y: node.y + h.y }));
    }

    function startWireDraft(ev, fromNode, fromHandle) {
      ev.stopPropagation();
      ev.preventDefault();
      clearConnectVisuals();

      const startX = fromNode.x + fromHandle.x;
      const startY = fromNode.y + fromHandle.y;
      const wire = el("path", { class: "na-gv-draft-wire" });
      const ring = el("circle", { class: "na-gv-snap-ring", r: "8", display: "none" });
      layers.overlay.append(wire, ring);
      root.classList.add("is-connecting");

      const candidates = [];
      for (const targetNode of state.nodes) {
        const ok = Boolean(canConnect(fromNode, targetNode, fromHandle));
        const tEntry = nodeEls.get(targetNode.id);
        if (tEntry) {
          tEntry.group.classList.toggle("is-connect-valid", ok);
          tEntry.group.classList.toggle("is-connect-invalid", !ok);
        }
        if (ok) {
          for (const h of computeWorldHandles(targetNode)) {
            candidates.push({ node: targetNode, handle: h });
          }
        }
      }

      activeDraft = { fromNode, fromHandle, startX, startY, wire, ring, candidates, snapped: null };

      const updateWire = (mx, my) => {
        if (!activeDraft) return;
        const snap = findNearestSnapTarget(mx, my, activeDraft.candidates, snapRadius);
        activeDraft.snapped = snap;
        const ex = snap ? snap.handle.x : mx;
        const ey = snap ? snap.handle.y : my;
        const dist = Math.max(24, Math.hypot(ex - startX, ey - startY) * 0.32);
        const c1x = startX + (fromHandle.nx || 0) * dist;
        const c1y = startY + (fromHandle.ny || 0) * dist;
        const c2x = ex + (snap ? snap.handle.nx || 0 : 0) * dist;
        const c2y = ey + (snap ? snap.handle.ny || 0 : 0) * dist;
        wire.setAttribute("d", `M ${fmt(startX)} ${fmt(startY)} C ${fmt(c1x)} ${fmt(c1y)}, ${fmt(c2x)} ${fmt(c2y)}, ${fmt(ex)} ${fmt(ey)}`);
        if (snap) {
          ring.setAttribute("cx", fmt(snap.handle.x));
          ring.setAttribute("cy", fmt(snap.handle.y));
          ring.removeAttribute("display");
        } else {
          ring.setAttribute("display", "none");
        }
      };

      const onMove = (moveEv) => {
        const pt = clientToModel(moveEv.clientX, moveEv.clientY);
        updateWire(pt.x, pt.y);
      };

      const onUp = (upEv) => {
        globalThis.window?.removeEventListener("pointermove", onMove);
        globalThis.window?.removeEventListener("pointerup", onUp);
        if (!activeDraft) return;
        const snap = activeDraft.snapped;
        const pt = clientToModel(upEv.clientX, upEv.clientY);
        clearConnectVisuals();
        if (snap) {
          onEdgeCreate?.({
            from: fromNode.id,
            to: snap.node.id,
            fromPort: fromHandle.id,
            toPort: snap.handle.id,
            defaultType: defaultEdgeType,
            defaultStatus: defaultEdgeStatus,
          });
        } else {
          onConnectToEmpty?.({
            fromNodeId: fromNode.id,
            fromPort: fromHandle.id,
            x: Math.round(pt.x * 100) / 100,
            y: Math.round(pt.y * 100) / 100,
          });
        }
      };

      updateWire(startX, startY);
      globalThis.window?.addEventListener("pointermove", onMove);
      globalThis.window?.addEventListener("pointerup", onUp);
    }

    function renderHandles() {
      clearHandleListeners();
      if (!allowConnect) return;
      for (const entry of nodeEls.values()) {
        const { node, group } = entry;
        const shape = getNodeShape(node.shape);
        const defs = typeof shape.handles === "function"
          ? shape.handles({ x: 0, y: 0, w: node.width, h: node.height })
          : [];
        if (defs.length === 0) continue;
        const layer = el("g", { class: "na-gv-handles" });
        for (const h of defs) {
          const dot = el("circle", {
            cx: fmt(h.x),
            cy: fmt(h.y),
            r: "4.5",
            class: "na-gv-handle",
            "data-port-id": h.id,
            "data-tooltip": `Протянуть связь от порта (${h.id})`,
          });
          const onDown = (ev) => startWireDraft(ev, node, h);
          dot.addEventListener("pointerdown", onDown);
          handleDisposers.push(() => dot.removeEventListener("pointerdown", onDown));
          layer.appendChild(dot);
        }
        group.appendChild(layer);
      }
    }

    function onNodeClick(payload) {
      if (!allowMultiSelect) return false;
      const { node, event } = payload;
      if (!(event?.ctrlKey || event?.metaKey)) return false;
      const nextNodes = new Set(state.selectedNodeIds);
      if (nextNodes.has(node.id)) nextNodes.delete(node.id);
      else nextNodes.add(node.id);
      host.setSelection({
        nodeIds: [...nextNodes],
        edgeIds: [...state.selectedEdgeIds],
        regionId: null,
        focused: nextNodes.has(node.id) ? { kind: "node", id: node.id } : null,
      }, true);
      return true;
    }

    function onEdgeClick(payload) {
      if (!allowMultiSelect) return false;
      const { edge, event } = payload;
      if (!(event?.ctrlKey || event?.metaKey)) return false;
      const nextEdges = new Set(state.selectedEdgeIds);
      if (nextEdges.has(edge.id)) nextEdges.delete(edge.id);
      else nextEdges.add(edge.id);
      host.setSelection({
        nodeIds: [...state.selectedNodeIds],
        edgeIds: [...nextEdges],
        regionId: null,
        focused: nextEdges.has(edge.id) ? { kind: "edge", id: edge.id } : null,
      }, true);
      return true;
    }

    function beforeNodeDrag(dragCtx) {
      const { node, event } = dragCtx;
      if (allowReparent && (event.ctrlKey || event.metaKey)) {
        const oldRegion = state.regions.find((r) => r.nodeIds.includes(node.id));
        const badge = createReparentBadge(node);
        const repCtx = {
          mode: "reparent",
          node,
          ox: node.x,
          oy: node.y,
          oldRegionId: oldRegion ? oldRegion.id : null,
          targetRegionId: oldRegion ? oldRegion.id : null,
          badge,
          cancelled: false,
        };
        dragCtx.custom = repCtx;
        activeReparent = repCtx;
        nodeEls.get(node.id)?.group.classList.add("is-reparenting");
        // Immediately detach the dragged node visually so the old region contour shrinks right away.
        host.updateAllRegionsGeometry(node.id);
        updateReparentBadge(badge, node, oldRegion ? oldRegion.label : "Вне регионов", oldRegion ? "neutral" : "detach");
        return;
      }
      if (state.selectedNodeIds.size > 1 && state.selectedNodeIds.has(node.id)) {
        const groupMembers = [];
        for (const nid of state.selectedNodeIds) {
          const entry = nodeEls.get(nid);
          if (entry) groupMembers.push({ node: entry.node, group: entry.group, ox: entry.node.x, oy: entry.node.y });
        }
        dragCtx.custom = { mode: "group", members: groupMembers };
      }
    }

    function onNodeDragMove({ node, dx, dy, context }) {
      const custom = context.custom;
      if (!custom) return false;

      if (custom.mode === "reparent") {
        if (custom.cancelled) return true;
        node.x = context.ox + dx;
        node.y = context.oy + dy;
        nodeEls.get(node.id)?.group.setAttribute("transform", `translate(${fmt(node.x)}, ${fmt(node.y)})`);
        const otherNodes = state.nodes.filter((n) => n.id !== node.id);
        const cx = node.x + node.width * 0.5;
        const cy = node.y + node.height * 0.5;
        const targetRegionId = hitTestRegion(cx, cy, state.regions, otherNodes, 28);
        custom.targetRegionId = targetRegionId;
        for (const [rid, entry] of regionEls) {
          entry.group.classList.toggle("is-drop-target", rid === targetRegionId && rid !== custom.oldRegionId);
          entry.group.classList.toggle("is-detach-source", Boolean(custom.oldRegionId) && rid === custom.oldRegionId && targetRegionId !== custom.oldRegionId);
        }
        const targetRegion = targetRegionId ? state.regions.find((r) => r.id === targetRegionId) : null;
        if (targetRegion && targetRegionId !== custom.oldRegionId) {
          updateReparentBadge(custom.badge, node, `+ ${targetRegion.label}`, "attach");
        } else if (!targetRegion && custom.oldRegionId) {
          updateReparentBadge(custom.badge, node, "Вне регионов", "detach");
        } else if (targetRegion) {
          updateReparentBadge(custom.badge, node, targetRegion.label, "neutral");
        } else {
          updateReparentBadge(custom.badge, node, "Вне регионов", "neutral");
        }
        host.updateEdgesGeometry();
        host.updateAllRegionsGeometry(node.id);
        return true;
      }

      if (custom.mode === "group") {
        for (const m of custom.members) {
          m.node.x = m.ox + dx;
          m.node.y = m.oy + dy;
          m.group.setAttribute("transform", `translate(${fmt(m.node.x)}, ${fmt(m.node.y)})`);
        }
        host.updateEdgesGeometry();
        host.updateAllRegionsGeometry();
        return true;
      }
      return false;
    }

    function onNodeDragEnd({ node, context }) {
      const custom = context.custom;
      if (!custom) return false;

      if (custom.mode === "reparent") {
        custom.badge?.group?.remove();
        if (activeReparent === custom) activeReparent = null;
        nodeEls.get(node.id)?.group.classList.remove("is-reparenting");
        clearDropTargets();
        if (custom.cancelled) return true;
        const { oldRegionId, targetRegionId } = custom;
        if (oldRegionId !== targetRegionId) {
          for (const r of state.regions) {
            r.nodeIds = r.nodeIds.filter((id) => id !== node.id);
            if (r.id === targetRegionId) r.nodeIds.push(node.id);
          }
          onNodeRegionChange?.({ nodeId: node.id, oldRegionId, newRegionId: targetRegionId });
        }
        host.updateAllRegionsGeometry();
        host.onNodeMove?.(node.id, node.x, node.y);
        return true;
      }

      if (custom.mode === "group") {
        for (const m of custom.members) {
          m.node.pinned = true;
          const pin = nodeEls.get(m.node.id)?.pinDot;
          if (pin) pin.removeAttribute("display");
          host.onNodeMove?.(m.node.id, m.node.x, m.node.y);
        }
        return true;
      }
      return false;
    }

    function onCanvasPointerDown({ event }) {
      if (!allowMultiSelect || !event.shiftKey) return false;
      event.preventDefault();
      cancelMarquee();
      const start = clientToModel(event.clientX, event.clientY);
      const rectEl = el("rect", { class: "na-gv-marquee", x: fmt(start.x), y: fmt(start.y), width: "0", height: "0" });
      layers.overlay.appendChild(rectEl);
      activeMarquee = { start, current: start, rectEl };

      const onMove = (ev) => {
        if (!activeMarquee) return;
        const cur = clientToModel(ev.clientX, ev.clientY);
        activeMarquee.current = cur;
        const rx = Math.min(start.x, cur.x);
        const ry = Math.min(start.y, cur.y);
        const rw = Math.abs(cur.x - start.x);
        const rh = Math.abs(cur.y - start.y);
        rectEl.setAttribute("x", fmt(rx));
        rectEl.setAttribute("y", fmt(ry));
        rectEl.setAttribute("width", fmt(rw));
        rectEl.setAttribute("height", fmt(rh));
      };

      const onUp = () => {
        globalThis.window?.removeEventListener("pointermove", onMove);
        globalThis.window?.removeEventListener("pointerup", onUp);
        if (!activeMarquee) return;
        const { start: s, current: c } = activeMarquee;
        cancelMarquee();
        const rect = { x: Math.min(s.x, c.x), y: Math.min(s.y, c.y), w: Math.abs(c.x - s.x), h: Math.abs(c.y - s.y) };
        if (rect.w < 4 && rect.h < 4) return;
        const nodeIds = state.nodes
          .filter((n) => rectIntersectsBox(rect, { x: n.x, y: n.y, w: n.width, h: n.height }))
          .map((n) => n.id);
        const nodeIdSet = new Set(nodeIds);
        const edgeIds = edgeEls
          .filter((e) => nodeIdSet.has(e.edge.from) && nodeIdSet.has(e.edge.to))
          .map((e) => e.edge.id);
        host.setSelection({ nodeIds, edgeIds, regionId: null }, true);
      };

      globalThis.window?.addEventListener("pointermove", onMove);
      globalThis.window?.addEventListener("pointerup", onUp);
      return true;
    }

    function onKeyDown(ev) {
      const tag = ev.target?.tagName?.toLowerCase?.() || "";
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (ev.key === "Escape") {
        if (activeReparent) {
          cancelActiveReparent();
          ev.preventDefault();
          return;
        }
        if (activeDraft) {
          clearConnectVisuals();
          ev.preventDefault();
          return;
        }
        if (activeMarquee) {
          cancelMarquee();
          ev.preventDefault();
          return;
        }
        if (state.selectedNodeIds.size > 0 || state.selectedEdgeIds.size > 0 || state.selectedRegionId) {
          host.setSelection({ nodeIds: [], edgeIds: [], regionId: null, focused: null }, true);
        }
        return;
      }
      if (allowDelete && (ev.key === "Delete" || ev.key === "Backspace")) {
        if (state.selectedNodeIds.size === 0 && state.selectedEdgeIds.size === 0) return;
        ev.preventDefault();
        onDeleteSelection?.({
          nodeIds: [...state.selectedNodeIds],
          edgeIds: [...state.selectedEdgeIds],
        });
      }
    }

    const pushHook = (name, fn) => {
      hooks[name].push(fn);
      localDisposers.push(() => {
        const idx = hooks[name].indexOf(fn);
        if (idx >= 0) hooks[name].splice(idx, 1);
      });
    };

    pushHook("onRender", renderHandles);
    pushHook("onNodeClick", onNodeClick);
    pushHook("onEdgeClick", onEdgeClick);
    pushHook("beforeNodeDrag", beforeNodeDrag);
    pushHook("onNodeDragMove", onNodeDragMove);
    pushHook("onNodeDragEnd", onNodeDragEnd);
    pushHook("onCanvasPointerDown", onCanvasPointerDown);

    root.addEventListener("keydown", onKeyDown);
    svg.addEventListener("keydown", onKeyDown);
    localDisposers.push(() => {
      root.removeEventListener("keydown", onKeyDown);
      svg.removeEventListener("keydown", onKeyDown);
    });

    renderHandles();

    return () => {
      cancelActiveReparent();
      clearConnectVisuals();
      cancelMarquee();
      clearDropTargets();
      clearHandleListeners();
      root.classList.remove("is-editable", "is-handles-always");
      while (localDisposers.length) localDisposers.pop()();
    };
  };
}

/** Convenience helper to attach the graph editor plugin to a mounted `NaGraph` instance. */
export function attachGraphEditor(graph, options = {}) {
  return graph.use(createGraphEditor(options));
}
