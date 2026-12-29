# NaWebUI.Graph

Zero-dependency interactive SVG node/edge graph for Blazor Interactive Server and standalone HTML/JS applications.

## Features

- Five deterministic automatic layouts (`Layered`, `Radial`, `Grouped`, `Circular`, `Elastic`) respecting pinned node coordinates.
- Organic Chaikin contour membranes (`convexHull`, `chaikinClosed`, `closedCurveSvgPath`) with draggable Crown Pill headers that move all member nodes together.
- Obstacle-avoiding cubic Bezier edge routing (`routeEdgePath`) with automatic side port selection, parallel edge fanning, self-loops, and `markerUnits="userSpaceOnUse"` arrowheads.
- Single `<g>` SVG camera with pointer-anchored wheel zoom, drag pan, `fitToView`, and 3 stroke-scale modes (`Soft`, `Fixed`, `Zoom`).
- 1-hop neighbor focus/isolation on node click.
- Clean standalone SVG and 2x PNG export with resolved Layer 2 `--na-*` theme colors.

## Stylesheet

```html
<link rel="stylesheet" href="_content/NaWebUI.Graph/css/na-graph.css" />
```

## Blazor Usage

```razor
<NaGraph Title="Service topology"
         Nodes="@_nodes"
         Edges="@_edges"
         Regions="@_regions"
         Layout="NaGraphLayoutKind.Layered"
         StrokeScale="NaGraphStrokeScale.Soft"
         HeightPx="420"
         OnNodeSelect="HandleNodeSelect" />
```
