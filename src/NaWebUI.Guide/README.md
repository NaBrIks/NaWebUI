# NaWebUI.Guide

Interactive explanatory help guides for `.NET 11` Blazor Interactive Server and standalone ESM (`na-guide.mjs`).

## Key Features

- **Two-layer rendering:** HTML/CSS Grid cards with auto-wrapping text + transparent SVG overlay driven by `ResizeObserver` for obstacle-avoiding orthogonal or curved arrows and non-overlapping label pills.
- **Built-in layouts:** `Swimlanes` (columns, contours, nested contours) and `Orbit` (entry card -> ring slots -> exit card).
- **Extended categorical palette (`na-diagram-palette.css`):** 16 named hues x 3 variants (`soft`, `base`, `vivid`) derived with `color-mix(in srgb, ...)` against all 14 built-in themes.
- **Strict topology/flow separation:** `Flows` reference only existing `Node.Id` and `Edge.Id` (validated via `NaGuideValidator`).
- **Animations:** Marching-ants target ring (`.na-guide-target-ring`), animated path draw, and `<animateMotion>` comet with `prefers-reduced-motion: reduce` static fallback.
- **Fixed right inspector:** Badge, title, code, tinted impact callout, user bullet list, optional developer notes block, and bottom-pinned action links.

## CSS Assets

```html
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-diagram-palette.css" />
<link rel="stylesheet" href="_content/NaWebUI.Guide/css/na-guide.css" />
```

## Usage

```razor
<NaGuide Document="@_guideDoc" HeightPx="620" OnActionClick="HandleActionAsync" />
```
