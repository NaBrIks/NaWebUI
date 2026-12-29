// Small modal <dialog> & popover positioning helpers used by NaWebUI.Core Blazor components.
import { computeFloatingPosition, loadI18nJson, setLocale } from "./na-core.mjs";

const loadedCoreLocales = new Set();

export async function syncLocale(lang) {
  const code = String(lang || "ru").trim().toLowerCase() || "ru";
  setLocale(code);
  if (loadedCoreLocales.has(code)) return;
  loadedCoreLocales.add(code);
  try {
    const url = new URL(`../i18n/${code}.json`, import.meta.url).href;
    const ok = await loadI18nJson(code, url);
    if (!ok) loadedCoreLocales.delete(code);
  } catch {
    loadedCoreLocales.delete(code);
  }
}

export function showModalDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.showModal === "function") {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
}

export function closeModalDialog(dialog) {
  if (!dialog) return;
  if (typeof dialog.close === "function" && dialog.open) {
    dialog.close();
  } else {
    dialog.removeAttribute("open");
  }
}

export function positionAppearanceMenu(detailsEl) {
  if (!detailsEl || !detailsEl.open) return;
  const summary = detailsEl.querySelector(":scope > summary");
  const panel = detailsEl.querySelector(":scope > .na-appearance-popover");
  if (!summary || !panel) return;
  const rect = summary.getBoundingClientRect();
  const pw = panel.offsetWidth || 280;
  const ph = panel.offsetHeight || 360;
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 768;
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

export function bindAppearanceMenu(detailsEl) {
  if (!detailsEl || detailsEl.__naBound) return () => {};
  const onToggle = () => {
    if (detailsEl.open) positionAppearanceMenu(detailsEl);
  };
  const onKeyDown = (event) => {
    if (event.key === "Escape" && detailsEl.open) {
      detailsEl.open = false;
      detailsEl.querySelector(":scope > summary")?.focus();
      event.stopPropagation();
    }
  };
  const onPointerDown = (event) => {
    if (detailsEl.open && !detailsEl.contains(event.target)) {
      detailsEl.open = false;
    }
  };
  const onResize = () => {
    if (detailsEl.open) positionAppearanceMenu(detailsEl);
  };
  detailsEl.addEventListener("toggle", onToggle);
  detailsEl.addEventListener("keydown", onKeyDown);
  document.addEventListener("pointerdown", onPointerDown, true);
  window.addEventListener("resize", onResize);
  const dispose = () => {
    detailsEl.removeEventListener("toggle", onToggle);
    detailsEl.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("pointerdown", onPointerDown, true);
    window.removeEventListener("resize", onResize);
    delete detailsEl.__naBound;
  };
  detailsEl.__naBound = dispose;
  return dispose;
}

export { computeFloatingPosition };
