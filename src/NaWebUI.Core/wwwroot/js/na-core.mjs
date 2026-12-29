// NaWebUI Zero-Dependency JS Core (HTTP-safe, no bundler required, node:test compatible)

let fallbackSeq = 0;

/**
 * Generates an HTTP-safe unique DOM/ARIA identifier without relying on crypto.randomUUID().
 * Works on plain http:// controller origins where secure-context APIs may be unavailable.
 */
export function createNaId(prefix = "na") {
  const safePrefix = String(prefix || "na").replace(/[^a-zA-Z0-9_-]/g, "");
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    const bytes = new Uint8Array(8);
    cryptoObj.getRandomValues(bytes);
    let hex = "";
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, "0");
    }
    return `${safePrefix}-${hex}`;
  }
  fallbackSeq += 1;
  const ts = Date.now().toString(36);
  const rnd = Math.floor(Math.random() * 0xffffffff).toString(36);
  return `${safePrefix}-${ts}-${rnd}-${fallbackSeq}`;
}

function rectsOverlap(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * Computes a viewport-clamped floating position with at least `gap` (>= 32px) clearance
 * and avoidance of an enlarged pointer cursor exclusion box (152x152 around pointer).
 */
export function computeFloatingPosition(anchorRect, floatingSize, viewport, options = {}) {
  const margin = Math.max(4, options.margin ?? 12);
  const gap = Math.max(32, options.gap ?? 32);
  const vw = Math.max(100, viewport?.width ?? 1024);
  const vh = Math.max(100, viewport?.height ?? 768);
  const w = Math.max(0, floatingSize?.width ?? 0);
  const h = Math.max(0, floatingSize?.height ?? 0);
  const pointer = options.pointer ?? null;

  const cursorBox = pointer
    ? {
        left: pointer.x - 24,
        top: pointer.y - 24,
        right: pointer.x - 24 + 152,
        bottom: pointer.y - 24 + 152,
      }
    : null;

  const clampX = (x) => Math.max(margin, Math.min(vw - w - margin, x));
  const clampY = (y) => Math.max(margin, Math.min(vh - h - margin, y));

  const belowY = cursorBox
    ? Math.max(anchorRect.bottom + gap, cursorBox.bottom + margin)
    : anchorRect.bottom + gap;
  const rightX = cursorBox
    ? Math.max(anchorRect.right + gap, cursorBox.right + margin)
    : anchorRect.right + gap;

  const centerX = clampX(anchorRect.left + (anchorRect.width - w) / 2);
  const centerY = clampY(anchorRect.top + (anchorRect.height - h) / 2);

  const candidates = [
    { side: "top", left: centerX, top: anchorRect.top - gap - h },
    { side: "bottom", left: centerX, top: belowY },
    { side: "left", left: anchorRect.left - gap - w, top: centerY },
    { side: "right", left: rightX, top: centerY },
  ];

  const fits = (pos) => {
    const inside =
      pos.left >= margin &&
      pos.top >= margin &&
      pos.left + w <= vw - margin &&
      pos.top + h <= vh - margin;
    if (!inside) return false;
    if (!cursorBox) return true;
    const box = { left: pos.left, top: pos.top, right: pos.left + w, bottom: pos.top + h };
    return !rectsOverlap(box, cursorBox);
  };

  for (const c of candidates) {
    if (fits(c)) {
      return { left: Math.round(c.left), top: Math.round(c.top), side: c.side, maxHeight: null };
    }
  }

  // Try viewport corners avoiding the large cursor box.
  const corners = [
    { side: "corner-tr", left: vw - w - margin, top: margin },
    { side: "corner-tl", left: margin, top: margin },
    { side: "corner-br", left: vw - w - margin, top: vh - h - margin },
    { side: "corner-bl", left: margin, top: vh - h - margin },
  ];
  for (const c of corners) {
    if (fits(c)) {
      return { left: Math.round(c.left), top: Math.round(c.top), side: c.side, maxHeight: null };
    }
  }

  // Last resort: clamp inside viewport and report maxHeight if pointer is present.
  let top = clampY(anchorRect.top - gap - h);
  let maxHeight = null;
  if (cursorBox) {
    const spaceAbove = cursorBox.top - margin - margin;
    const spaceBelow = vh - margin - (cursorBox.bottom + margin);
    if (spaceAbove >= spaceBelow && spaceAbove >= 80) {
      maxHeight = Math.floor(spaceAbove);
      top = Math.max(margin, cursorBox.top - margin - Math.min(h, maxHeight));
    } else if (spaceBelow >= 80) {
      maxHeight = Math.floor(spaceBelow);
      top = Math.min(vh - margin - 80, cursorBox.bottom + margin);
    }
  }
  return {
    left: Math.round(clampX(centerX)),
    top: Math.round(top),
    side: "clamped",
    maxHeight,
  };
}

/**
 * Returns the topmost open modal/non-modal <dialog> in document order, or null.
 */
export function topmostOpenDialog(doc = globalThis.document) {
  if (!doc || typeof doc.querySelectorAll !== "function") return null;
  const dialogs = doc.querySelectorAll("dialog[open]");
  return dialogs.length > 0 ? dialogs[dialogs.length - 1] : null;
}

const dismissStack = [];
let dismissListenerBound = false;

function handleGlobalDismissKey(event) {
  if (event.key !== "Escape" || dismissStack.length === 0) return;
  const top = dismissStack[dismissStack.length - 1];
  if (top && typeof top.onDismiss === "function") {
    const handled = top.onDismiss(event);
    if (handled !== false) {
      event.preventDefault();
      event.stopPropagation();
    }
  }
}

/**
 * Registers a LIFO Escape dismissal layer. Returns an unregister function.
 */
export function pushDismissLayer(onDismiss, doc = globalThis.document) {
  if (!dismissListenerBound && doc && typeof doc.addEventListener === "function") {
    doc.addEventListener("keydown", handleGlobalDismissKey, true);
    dismissListenerBound = true;
  }
  const entry = { onDismiss };
  dismissStack.push(entry);
  return () => {
    const idx = dismissStack.indexOf(entry);
    if (idx >= 0) dismissStack.splice(idx, 1);
  };
}

/**
 * Unified pointer-capture drag controller with live Shift/Ctrl modifier forwarding
 * and optional keyboard arrow stepping. Returns a dispose function.
 */
export function attachPointerDrag(element, handlers = {}) {
  if (!element || typeof element.addEventListener !== "function") {
    return () => {};
  }
  let state = null;

  const onPointerDown = (event) => {
    if (handlers.button !== undefined && event.button !== handlers.button) return;
    if (handlers.button === undefined && event.button !== 0) return;
    if (typeof handlers.shouldStart === "function" && !handlers.shouldStart(event)) return;

    event.preventDefault();
    if (typeof element.setPointerCapture === "function") {
      try {
        element.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic pointer events without an active pointer ID.
      }
    }
    state = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      context: handlers.onStart
        ? handlers.onStart({
            x: event.clientX,
            y: event.clientY,
            shiftKey: !!event.shiftKey,
            ctrlKey: !!event.ctrlKey,
            altKey: !!event.altKey,
            event,
          })
        : undefined,
    };
  };

  const onPointerMove = (event) => {
    if (!state || event.pointerId !== state.pointerId) return;
    const dx = event.clientX - state.lastX;
    const dy = event.clientY - state.lastY;
    const totalDx = event.clientX - state.startX;
    const totalDy = event.clientY - state.startY;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    if (typeof handlers.onMove === "function") {
      handlers.onMove({
        x: event.clientX,
        y: event.clientY,
        dx,
        dy,
        totalDx,
        totalDy,
        shiftKey: !!event.shiftKey,
        ctrlKey: !!event.ctrlKey,
        altKey: !!event.altKey,
        context: state.context,
        event,
      });
    }
  };

  const finish = (event) => {
    if (!state) return;
    const current = state;
    state = null;
    if (typeof handlers.onEnd === "function") {
      handlers.onEnd({
        totalDx: event ? event.clientX - current.startX : 0,
        totalDy: event ? event.clientY - current.startY : 0,
        shiftKey: !!event?.shiftKey,
        ctrlKey: !!event?.ctrlKey,
        context: current.context,
        event,
      });
    }
  };

  const onKeyDown = (event) => {
    if (typeof handlers.onKeyStep !== "function") return;
    if (
      event.key === "ArrowLeft" ||
      event.key === "ArrowRight" ||
      event.key === "ArrowUp" ||
      event.key === "ArrowDown" ||
      event.key === "Home" ||
      event.key === "End"
    ) {
      handlers.onKeyStep({
        key: event.key,
        shiftKey: !!event.shiftKey,
        ctrlKey: !!event.ctrlKey,
        event,
      });
    }
  };

  element.addEventListener("pointerdown", onPointerDown);
  element.addEventListener("pointermove", onPointerMove);
  element.addEventListener("pointerup", finish);
  element.addEventListener("pointercancel", finish);
  element.addEventListener("lostpointercapture", finish);
  if (typeof handlers.onKeyStep === "function") {
    element.addEventListener("keydown", onKeyDown);
  }

  return () => {
    element.removeEventListener("pointerdown", onPointerDown);
    element.removeEventListener("pointermove", onPointerMove);
    element.removeEventListener("pointerup", finish);
    element.removeEventListener("pointercancel", finish);
    element.removeEventListener("lostpointercapture", finish);
    if (typeof handlers.onKeyStep === "function") {
      element.removeEventListener("keydown", onKeyDown);
    }
  };
}

/**
 * Safe ResizeObserver wrapper (no-op in headless Node environments without ResizeObserver).
 */
export function observeResize(target, callback) {
  if (!target || typeof callback !== "function") return () => {};
  const RO =
    target.ownerDocument?.defaultView?.ResizeObserver ?? globalThis.ResizeObserver;
  if (typeof RO !== "function") return () => {};
  const observer = new RO((entries) => callback(entries));
  observer.observe(target);
  return () => observer.disconnect();
}

/**
 * Copies text to clipboard with a plain-HTTP fallback via a hidden textarea.
 */
export async function copyTextToClipboard(text, doc = globalThis.document) {
  const value = String(text ?? "");
  const nav = globalThis.navigator;
  if (nav?.clipboard && typeof nav.clipboard.writeText === "function" && globalThis.isSecureContext) {
    try {
      await nav.clipboard.writeText(value);
      return true;
    } catch {
      // Fall through to legacy textarea copy on denied clipboard permissions.
    }
  }
  if (!doc || typeof doc.createElement !== "function" || !doc.body) return false;
  const textarea = doc.createElement("textarea");
  textarea.value = value;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  doc.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = typeof doc.execCommand === "function" && doc.execCommand("copy");
  } finally {
    textarea.remove();
  }
  return ok;
}

/**
 * Coalesces rapid live control updates (e.g., RGB/PWM sliders) to at most one in-flight request
 * and at most one dispatch per `intervalMs` (default 100ms = 10 Hz), always flushing the final value.
 */
export function createLiveCommand(sendFn, options = {}) {
  const intervalMs = Math.max(16, options.intervalMs ?? 100);
  const onError = typeof options.onError === "function" ? options.onError : null;
  let timer = null;
  let inFlight = false;
  let hasPending = false;
  let pendingValue = undefined;
  let lastSentAt = 0;

  async function pump() {
    if (inFlight || !hasPending) return;
    const now = Date.now();
    const wait = intervalMs - (now - lastSentAt);
    if (wait > 0) {
      if (!timer) {
        timer = setTimeout(() => {
          timer = null;
          void pump();
        }, wait);
      }
      return;
    }

    const value = pendingValue;
    hasPending = false;
    pendingValue = undefined;
    inFlight = true;
    lastSentAt = Date.now();
    try {
      await sendFn(value);
    } catch (error) {
      if (onError) onError(error, value);
    } finally {
      inFlight = false;
      if (hasPending) {
        void pump();
      }
    }
  }

  return {
    send(value) {
      pendingValue = value;
      hasPending = true;
      void pump();
    },
    async flush() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (hasPending && !inFlight) {
        lastSentAt = 0;
        await pump();
      }
    },
    cancel() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      hasPending = false;
      pendingValue = undefined;
    },
    isBusy() {
      return inFlight || hasPending;
    },
  };
}

/**
 * Full 14-theme catalog metadata for standalone HTML/JS appearance menus.
 */
export const NA_THEMES = [
  { id: "light", family: "light", ru: "Светлая", en: "Light", icon: "ti ti-sun" },
  { id: "cream", family: "light", ru: "Кремовая", en: "Cream", icon: "ti ti-ice-cream" },
  { id: "paper", family: "light", ru: "Бумага", en: "Paper", svg: "file-text.svg" },
  { id: "control", family: "light", ru: "Диспетчерская", en: "Control", svg: "device-desktop-analytics.svg" },
  { id: "office", family: "light", ru: "Офис", en: "Office", svg: "building-skyscraper.svg" },
  { id: "dark", family: "dark", ru: "Тёмная", en: "Dark", icon: "ti ti-moon" },
  { id: "emerald", family: "dark", ru: "Изумрудная", en: "Emerald", icon: "ti ti-trees" },
  { id: "cosmos", family: "dark", ru: "Космос", en: "Cosmos", svg: "planet.svg" },
  { id: "terminal", family: "dark", ru: "Терминал", en: "Terminal", svg: "terminal-2.svg" },
  { id: "blueprint", family: "dark", ru: "Чертёж", en: "Blueprint", svg: "ruler-measure.svg" },
  { id: "spring", family: "seasonal", ru: "Весна", en: "Spring", svg: "flower.svg" },
  { id: "summer", family: "seasonal", ru: "Лето", en: "Summer", svg: "sun.svg" },
  { id: "autumn", family: "seasonal", ru: "Осень", en: "Autumn", svg: "leaf.svg" },
  { id: "winter", family: "seasonal", ru: "Зима", en: "Winter", svg: "snowflake.svg" },
];

export const NA_DENSITIES = [
  { id: "nano", ru: "Ультракомпактная", en: "Nano", icon: "ti ti-baseline-density-small" },
  { id: "mini", ru: "Компактная", en: "Mini", icon: "ti ti-baseline-density-medium" },
  { id: "norm", ru: "Обычная", en: "Norm", icon: "ti ti-baseline-density-large" },
];

export const NA_PANEL_SCHEMES = [
  { id: "compact", ru: "Слитно", en: "Compact" },
  { id: "rounded", ru: "Скруглённые", en: "Rounded" },
  { id: "square", ru: "Прямые", en: "Square" },
];

export const NA_LOCALES = [
  { id: "ru", label: "RU", name: "Русский" },
  { id: "en", label: "EN", name: "English" },
  { id: "de", label: "DE", name: "Deutsch" },
  { id: "fr", label: "FR", name: "Français" },
  { id: "zh", label: "ZH", name: "中文" },
];

export const NA_FONT_SCALES = [
  { id: "xs", ru: "Мелкий (12 px)", en: "XS (12 px)" },
  { id: "sm", ru: "Компактный (13 px)", en: "SM (13 px)" },
  { id: "md", ru: "Обычный (14 px)", en: "MD (14 px)" },
  { id: "lg", ru: "Крупный (16 px)", en: "LG (16 px)" },
  { id: "xl", ru: "Очень крупный (24 px)", en: "XL (24 px)" },
  { id: "xxl", ru: "Максимальный (32 px)", en: "XXL (32 px)" },
];

export const NA_COMPONENT_HELP = {
  table: {
    key: "na-table",
    titleRu: "Таблица NaDataTable",
    titleEn: "NaDataTable Grid",
    sections: [
      {
        titleRu: "Жесты мыши",
        titleEn: "Mouse gestures",
        items: [
          { keys: "Drag border", ru: "Соседняя пара столбцов", en: "Resize adjacent column pair" },
          { keys: "Shift + border", ru: "Только левый столбец", en: "Resize left column only" },
          { keys: "DblClick border", ru: "Автоширина по содержимому", en: "Auto-fit column to content" },
          { keys: "Shift + DblClick", ru: "Сброс ширины столбца", en: "Reset manual column width" },
          { keys: "Drag header", ru: "Перестановка столбцов", en: "Reorder columns" },
          { keys: "Right-click th", ru: "Меню видимых столбцов", en: "Column visibility menu" },
        ],
      },
      {
        titleRu: "Фильтры и клавиши",
        titleEn: "Filters & keyboard",
        items: [
          { keys: ">30 / 10..50", ru: "Числовые операторы и диапазоны", en: "Numeric operators and ranges" },
          { keys: "00:10:00..01:00:00", ru: "Диапазон длительности", en: "Duration range filter" },
          { keys: "Enter", ru: "Открыть карточку строки", en: "Open focused row details" },
        ],
      },
    ],
  },
  imageViewer: {
    key: "na-image-viewer",
    titleRu: "Просмотрщик NaImageViewer",
    titleEn: "NaImageViewer Compare",
    sections: [
      {
        titleRu: "Жесты мыши",
        titleEn: "Mouse gestures",
        items: [
          { keys: "Ctrl + wheel", ru: "Масштаб к курсору", en: "Zoom toward cursor" },
          { keys: "Wheel / Drag", ru: "Панорамирование сцены", en: "Pan active canvas" },
          { keys: "Shift + wheel", ru: "Подстройка масштаба B (Trim)", en: "Trim B relative scale" },
          { keys: "Shift + drag", ru: "Сдвиг B относительно A (Trim)", en: "Trim B relative pan offset" },
        ],
      },
      {
        titleRu: "Клавиатура",
        titleEn: "Keyboard",
        items: [
          { keys: "Space", ru: "Мгновенное переключение A/B (Blink)", en: "Instant A/B blink toggle" },
          { keys: "Left / Right", ru: "Предыдущий / следующий кадр", en: "Previous / next frame" },
          { keys: "Escape", ru: "Закрыть полноэкранный диалог", en: "Close fullscreen dialog" },
        ],
      },
    ],
  },
  timeline: {
    key: "na-timeline",
    titleRu: "Таймлайн NaTimeline",
    titleEn: "NaTimeline Events",
    sections: [
      {
        titleRu: "Жесты мыши",
        titleEn: "Mouse gestures",
        items: [
          { keys: "Drag ruler", ru: "Скраббинг и синхронизация кадра", en: "Scrub time and sync frame" },
          { keys: "Ctrl + wheel", ru: "Масштабирование оси времени", en: "Zoom time axis" },
          { keys: "Drag plot", ru: "Сдвиг окна просмотра", en: "Pan visible window" },
          { keys: "Drag handles", ru: "Срез диапазона в гистограмме", en: "Adjust histogram range window" },
          { keys: "Click event", ru: "Выбор события и привязка кадра", en: "Select event and jump frame" },
        ],
      },
    ],
  },
  graph: {
    key: "na-graph",
    titleRu: "Граф NaGraph",
    titleEn: "NaGraph Topology",
    sections: [
      {
        titleRu: "Жесты мыши",
        titleEn: "Mouse gestures",
        items: [
          { keys: "Drag node", ru: "Переместить и закрепить узел", en: "Drag and pin node" },
          { keys: "Drag pill", ru: "Сдвиг всего региона Chaikin", en: "Drag entire Chaikin region" },
          { keys: "Wheel", ru: "Масштабирование холста", en: "Zoom SVG canvas" },
          { keys: "Click node / edge", ru: "Фокус и выделение элемента", en: "Focus and select element" },
          { keys: "Click canvas", ru: "Сбросить выделение", en: "Clear active selection" },
        ],
      },
      {
        titleRu: "Режим редактора",
        titleEn: "Editor mode",
        items: [
          { keys: "Drag handle", ru: "Протянуть новую связь между узлами", en: "Draft new connection between nodes" },
          { keys: "Ctrl + drag", ru: "Перенести узел в / из региона", en: "Reparent node into / out of region" },
          { keys: "Ctrl + click", ru: "Мультивыделение узлов и связей", en: "Multi-select nodes and edges" },
          { keys: "Shift + drag", ru: "Рамка выделения на холсте", en: "Marquee box selection on canvas" },
          { keys: "Delete / Esc", ru: "Удалить выделение / отменить жест", en: "Delete selection / cancel gesture" },
        ],
      },
    ],
  },
  ribbon: {
    key: "na-ribbon",
    titleRu: "Лента NaRibbon",
    titleEn: "NaRibbon",
    sections: [
      {
        titleRu: "Управление",
        titleEn: "Controls",
        items: [
          { keys: "Shift + F10", ru: "Контекстное меню ленты", en: "Open ribbon context menu" },
          { keys: "Right-click", ru: "Меню вкладки или группы", en: "Tab or group context menu" },
          { keys: "Left / Right", ru: "Навигация между вкладками", en: "Navigate between tabs" },
        ],
      },
    ],
  },
  shell: {
    key: "na-shell",
    titleRu: "Оболочка NaAppShell",
    titleEn: "NaAppShell",
    sections: [
      {
        titleRu: "Навигация",
        titleEn: "Navigation",
        items: [
          { keys: "Classic / Ribbon", ru: "Переключение режима оболочки", en: "Switch Classic or Ribbon mode" },
          { keys: "Footer slot", ru: "Журнал событий в диалоге", en: "On-demand event log dialog" },
          { keys: "Esc", ru: "Закрыть модальный dialog", en: "Dismiss modal dialog" },
        ],
      },
    ],
  },
};

/**
 * Renders structured component help entries into a target container for standalone HTML+JS apps.
 */
export function renderComponentHelp(container, keys = [], lang = "ru") {
  if (!container?.ownerDocument?.createElement) return;
  const doc = container.ownerDocument;
  const ru = lang !== "en";
  container.replaceChildren();
  for (const key of keys) {
    const def = NA_COMPONENT_HELP[key];
    if (!def) continue;
    const wrap = doc.createElement("div");
    wrap.className = "na-help-content";
    const title = doc.createElement("div");
    title.className = "na-help-component-title";
    title.textContent = ru ? def.titleRu : def.titleEn;
    wrap.appendChild(title);
    for (const sec of def.sections) {
      const secEl = doc.createElement("div");
      secEl.className = "na-help-section";
      const secTitle = doc.createElement("div");
      secTitle.className = "na-help-section-title";
      secTitle.textContent = ru ? sec.titleRu : sec.titleEn;
      secEl.appendChild(secTitle);
      for (const item of sec.items) {
        const row = doc.createElement("div");
        row.className = "na-help-row";
        const kbd = doc.createElement("kbd");
        kbd.className = "na-kbd";
        kbd.textContent = item.keys;
        const desc = doc.createElement("span");
        desc.className = "na-help-desc";
        desc.textContent = ru ? item.ru : item.en;
        row.append(kbd, desc);
        secEl.appendChild(row);
      }
      wrap.appendChild(secEl);
    }
    container.appendChild(wrap);
  }
}

/**
 * Persists and applies theme, density, panelScheme, tooltips, and language for standalone HTML+JS UIs.
 */
export function createAppearanceController(options = {}) {
  const prefix = options.storagePrefix || "na.ui";
  const root = options.root || globalThis.document?.documentElement;
  const storage = globalThis.localStorage;
  const read = (k, def) => {
    try {
      const v = storage?.getItem(`${prefix}.${k}`);
      return v ?? def;
    } catch {
      return def;
    }
  };
  const write = (k, val) => {
    try {
      storage?.setItem(`${prefix}.${k}`, String(val));
    } catch {
      // Storage may be blocked in restricted browsing contexts.
    }
  };

  const state = {
    theme: read("theme", options.defaults?.theme ?? "cream"),
    density: read("density", options.defaults?.density ?? "nano"),
    fontScale: read("fontScale", options.defaults?.fontScale ?? "md"),
    panelScheme: read("panelScheme", options.defaults?.panelScheme ?? "compact"),
    tooltips: read("tooltips", String(options.defaults?.tooltips ?? true)) !== "false",
    language: read("language", options.defaults?.language ?? "ru"),
  };

  const listeners = new Set();

  function apply() {
    setLocale(state.language);
    if (!root) return;
    root.dataset.naTheme = state.theme;
    root.dataset.naDensity = state.density;
    root.dataset.naFontScale = state.fontScale;
    root.dataset.naPanelScheme = state.panelScheme;
    root.dataset.naTooltips = String(state.tooltips);
    root.dataset.naLang = state.language;
  }

  function emit() {
    apply();
    for (const fn of listeners) fn({ ...state });
  }

  apply();

  return {
    getState: () => ({ ...state }),
    setTheme(theme) { state.theme = theme; write("theme", theme); emit(); },
    setDensity(density) { state.density = density; write("density", density); emit(); },
    setFontScale(scale) { state.fontScale = ["xs", "sm", "md", "lg", "xl", "xxl"].includes(scale) ? scale : "md"; write("fontScale", state.fontScale); emit(); },
    setPanelScheme(scheme) { state.panelScheme = scheme; write("panelScheme", scheme); emit(); },
    setTooltips(enabled) { state.tooltips = !!enabled; write("tooltips", state.tooltips); emit(); },
    setLanguage(lang) {
      const code = String(lang || "ru").trim().toLowerCase() || "ru";
      state.language = code;
      write("language", code);
      setLocale(code);
      emit();
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

// Lightweight neutral i18n dictionary (key -> flat JSON object per locale) + optional custom resolver.
const i18nDicts = new Map([
  ["ru", {
    "na.graph.ctx.focus": "Фокус 1-hop",
    "na.graph.ctx.unpin": "Открепить узел",
    "na.graph.ctx.canvas": "Граф",
    "na.graph.fit": "Вписать в окно",
    "na.graph.save": "Сохранить раскладку",
    "na.graph.reset": "Сбросить раскладку",
    "na.graph.routing.curved": "Кривые",
    "na.graph.routing.straight": "Прямые",
    "na.graph.routing.orthogonal": "Ортогональные",
    "na.table.columns": "Видимые столбцы",
    "na.table.resetLayout": "Сбросить раскладку",
    "na.menu.empty": "Нет доступных действий",
  }],
  ["en", {
    "na.graph.ctx.focus": "Focus 1-hop",
    "na.graph.ctx.unpin": "Unpin node",
    "na.graph.ctx.canvas": "Graph",
    "na.graph.fit": "Fit to view",
    "na.graph.save": "Save layout",
    "na.graph.reset": "Reset layout",
    "na.graph.routing.curved": "Curved",
    "na.graph.routing.straight": "Straight",
    "na.graph.routing.orthogonal": "Orthogonal",
    "na.table.columns": "Visible columns",
    "na.table.resetLayout": "Reset layout",
    "na.menu.empty": "No actions available",
  }],
  ["de", {
    "na.graph.ctx.focus": "1-Hop-Fokus",
    "na.graph.ctx.unpin": "Knoten lösen",
    "na.graph.ctx.canvas": "Graph",
    "na.graph.fit": "Einpassen",
    "na.graph.save": "Layout speichern",
    "na.graph.reset": "Layout zurücksetzen",
    "na.graph.routing.curved": "Gebogen",
    "na.graph.routing.straight": "Gerade",
    "na.graph.routing.orthogonal": "Orthogonal",
    "na.table.columns": "Sichtbare Spalten",
    "na.table.resetLayout": "Layout zurücksetzen",
    "na.menu.empty": "Keine Aktionen verfügbar",
  }],
  ["fr", {
    "na.graph.ctx.focus": "Focus 1 saut",
    "na.graph.ctx.unpin": "Détacher le nœud",
    "na.graph.ctx.canvas": "Graphe",
    "na.graph.fit": "Ajuster à la vue",
    "na.graph.save": "Enregistrer",
    "na.graph.reset": "Réinitialiser",
    "na.graph.routing.curved": "Courbes",
    "na.graph.routing.straight": "Droites",
    "na.graph.routing.orthogonal": "Orthogonales",
    "na.table.columns": "Colonnes visibles",
    "na.table.resetLayout": "Réinitialiser la disposition",
    "na.menu.empty": "Aucune action disponible",
  }],
  ["zh", {
    "na.graph.ctx.focus": "聚焦一跳邻域",
    "na.graph.ctx.unpin": "取消固定节点",
    "na.graph.ctx.canvas": "拓扑图",
    "na.graph.fit": "适应窗口",
    "na.graph.save": "保存布局",
    "na.graph.reset": "重置布局",
    "na.graph.routing.curved": "曲线",
    "na.graph.routing.straight": "直线",
    "na.graph.routing.orthogonal": "正交",
    "na.table.columns": "可见列",
    "na.table.resetLayout": "重置布局",
    "na.menu.empty": "无可用操作",
  }],
]);
let currentLocale = "ru";
let customTextResolver = null;
const localeListeners = new Set();

export function onLocaleChange(fn) {
  if (typeof fn !== "function") return () => {};
  localeListeners.add(fn);
  return () => localeListeners.delete(fn);
}

export function registerI18n(locale, dict) {
  if (!locale || !dict || typeof dict !== "object") return;
  const code = String(locale).trim().toLowerCase();
  const existing = i18nDicts.get(code) || {};
  i18nDicts.set(code, { ...existing, ...dict });
  if (code === currentLocale) {
    for (const fn of localeListeners) fn(currentLocale);
  }
}

export function setLocale(locale) {
  if (!locale) return;
  const next = String(locale).trim().toLowerCase();
  if (next === currentLocale) return;
  currentLocale = next;
  for (const fn of localeListeners) fn(currentLocale);
}

export function getLocale() {
  return currentLocale;
}

export async function loadI18nJson(locale, url) {
  if (!locale || !url || typeof globalThis.fetch !== "function") return false;
  const resp = await fetch(url, { cache: "no-cache" });
  if (!resp.ok) return false;
  const dict = await resp.json();
  registerI18n(locale, dict);
  return true;
}

export function syncLocaleFromDocument() {
  const lang = globalThis.document?.documentElement?.dataset?.naLang;
  if (lang) setLocale(lang);
}

export function setTextResolver(fn) {
  customTextResolver = typeof fn === "function" ? fn : null;
}

export function t(key, fallback = "") {
  const k = key == null ? "" : String(key);
  const fb = fallback || k;
  if (customTextResolver && k) {
    const resolved = customTextResolver(k, fb);
    if (resolved != null && resolved !== "") return String(resolved);
  }
  if (k) {
    const active = i18nDicts.get(currentLocale);
    if (active && Object.prototype.hasOwnProperty.call(active, k)) return active[k];
    const en = i18nDicts.get("en");
    if (en && Object.prototype.hasOwnProperty.call(en, k)) return en[k];
  }
  return fb;
}

/**
 * Renders a polymorphic icon descriptor (`"ti-foo"`, `"ti ti-foo"`, `{ css }`, `{ src, tint }`, or `{ svg }`)
 * into a lightweight DOM element shared across menus, ribbons, and toolbars.
 */
export function renderNaIcon(doc, icon) {
  if (!doc || !icon) return null;
  if (typeof icon === "string") {
    const cls = icon.trim();
    if (!cls) return null;
    const i = doc.createElement("i");
    i.className = cls.startsWith("ti ") ? cls : `ti ${cls}`;
    i.setAttribute("aria-hidden", "true");
    return i;
  }
  if (typeof icon !== "object") return null;
  if (icon.css) {
    const i = doc.createElement("i");
    const cls = String(icon.css).trim();
    i.className = cls.startsWith("ti ") ? cls : `ti ${cls}`;
    i.setAttribute("aria-hidden", "true");
    return i;
  }
  if (icon.src) {
    if (icon.tint !== false) {
      const span = doc.createElement("span");
      span.className = "na-icon-mask";
      span.style.setProperty("--na-icon-src", `url("${String(icon.src).replace(/"/g, '\\"')}")`);
      span.setAttribute("aria-hidden", "true");
      return span;
    }
    const img = doc.createElement("img");
    img.className = "na-icon-img";
    img.src = String(icon.src);
    img.alt = "";
    img.setAttribute("aria-hidden", "true");
    return img;
  }
  if (icon.svg) {
    const span = doc.createElement("span");
    span.className = "na-icon-svg";
    span.setAttribute("aria-hidden", "true");
    span.innerHTML = String(icon.svg);
    return span;
  }
  return null;
}

/**
 * Prevents accidental browser page zooming (`Ctrl + Wheel`, `Ctrl + +/-/=/0`) outside
 * elements marked with `[data-na-zoom-surface]`. Returns a disposer function.
 */
export function installBrowserZoomGuard(target = globalThis.document, options = {}) {
  if (!target || typeof target.addEventListener !== "function") return () => {};
  const selector = options.surfaceSelector || "[data-na-zoom-surface]";
  const onWheel = (ev) => {
    if (!(ev.ctrlKey || ev.metaKey)) return;
    if (ev.target?.closest?.(selector)) return;
    ev.preventDefault();
  };
  const onKeyDown = (ev) => {
    if (!(ev.ctrlKey || ev.metaKey)) return;
    const k = ev.key;
    if (k === "+" || k === "-" || k === "=" || k === "_" || k === "0") {
      if (ev.target?.closest?.(selector)) return;
      ev.preventDefault();
    }
  };
  target.addEventListener("wheel", onWheel, { passive: false });
  target.addEventListener("keydown", onKeyDown, { passive: false });
  return () => {
    target.removeEventListener("wheel", onWheel);
    target.removeEventListener("keydown", onKeyDown);
  };
}
