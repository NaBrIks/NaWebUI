# NaWebUI.Tooltip

Declarative `data-tooltip` host for `.NET 11` Blazor Interactive Server.

- Enforces minimum `32px` clearance from anchor and large pointer cursors.
- Renders in top-layer `popover="manual"` inside the topmost open `<dialog>` so tooltips never clip.
- Clears stuck focus tooltips after mouse clicks and hides only the tooltip on `Escape` without closing open dialogs.
- Never uses native HTML `title` attributes.

Place `<NaTooltipHost />` once inside your root interactive layout.
