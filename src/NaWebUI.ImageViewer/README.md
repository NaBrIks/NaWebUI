# NaWebUI.ImageViewer

Unified image viewer, always-grouped gallery, and synchronous 2-image comparator for **NaWebUI** (`net11.0`, Blazor Interactive Server RCL + standalone HTTP-safe ES module).

## Features

- **Unified camera math (`base + per-pane trim delta`):**
  - `ExactLock`: pixel-identical zoom & pan for differently processed versions of the same framed image with zero edge-clamp drift.
  - `CoupledWithTrim`: coupled zoom/pan with independent per-pane alignment (`Shift` + drag / wheel / arrows, or the dedicated `Trim B` toggle button).
- **5 viewing / comparison modes:** `Single`, `SideBySide` (with synchronized crosshair), `SplitWipe` (draggable vertical or horizontal curtain), `Overlay` (opacity slider + instant `Blink` / hold `Space`), and `Diff` (`mix-blend-mode: difference`).
- **Always-grouped gallery:** flat lists are 1 headerless group; supports pinned fixed groups and dynamic group-by switching via open segmented controls.
- **Zero-flicker decoding & crispness:** bounded `FrameCache` (`WeakRef` + LRU + `AbortController` + `img.decode()`), `Pixelated` toggle, alpha checkerboard preview, `90°` rotation, and synchronized SVG vector ROI overlays (`vector-effect="non-scaling-stroke"`).
- **Dual delivery:** Blazor RCL (`<NaImageViewer />`, `<NaImageViewerDialog />`) and standalone zero-dependency ES module (`mountImageViewer` from `core/js/na-image-viewer.mjs`).

## Usage

Include the stylesheet in your host page:

```html
<link rel="stylesheet" href="_content/NaWebUI.ImageViewer/css/na-image-viewer.css" />
```

Render the embedded viewer or modal lightbox dialog:

```razor
<NaImageViewer Items="@_items"
               @bind-SelectedAId="_selectedA"
               @bind-SelectedBId="_selectedB"
               @bind-CompareMode="_mode"
               @bind-SyncMode="_syncMode" />
```

## Keyboard Shortcuts

- `←` / `→` — previous / next image
- `+` / `−` — zoom in / out
- `0` — fit to viewport (preserves trim deltas)
- `1` — native 1:1 pixels
- `Space` (hold) — instant blink A/B in `Overlay` mode
- `Shift` + Arrow — 1 px trim nudge in `CoupledWithTrim` mode
- `Esc` — close modal dialog
