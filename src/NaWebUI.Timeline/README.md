# NaWebUI.Timeline

Zero-dependency multi-lane Canvas event timeline for Blazor Interactive Server and standalone HTML/JS applications.

## Features

- Segment-tree / sorted interval index (`EventIndex`) for fast overlapping queries in `[startMs, endMs]`.
- Greedy non-overlapping sub-lane packing (`packSubLanes`).
- Closest-event binary snap (`snapToNearestEvent`).
- DPR-aware Canvas rendering with 2-tier time ruler, lane label column, interval bars, point markers (`circle`, `square`, `diamond`, `triangle`), inter-lane links (`bezier` / `orthogonal`), and vertical annotations (`under-events` / `over-events`).
- Separate ruler vs body interaction: drag ruler to scrub inspection cursor, wheel ruler to pan horizontally, drag body to pan horizontally, wheel body to zoom around pointer timestamp.
- Bottom 256-bin logarithmic histogram range navigator with draggable viewport window and left/right edge handles.
- Reactive theme and density reading from Layer 2 `--na-*` tokens.

## Stylesheet

```html
<link rel="stylesheet" href="_content/NaWebUI.Timeline/css/na-timeline.css" />
```

## Blazor Usage

```razor
<NaTimeline Title="Line telemetry"
            Lanes="@_lanes"
            Events="@_events"
            Links="@_links"
            Annotations="@_annotations"
            HeightPx="320"
            OnInspect="HandleInspect" />
```
