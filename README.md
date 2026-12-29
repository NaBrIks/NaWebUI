# NaWebUI

**English** · [Русский](README.ru.md)

A compact, high-density industrial UI component library for **`.NET 11` Blazor Interactive Server** and standalone **zero-dependency HTML/CSS/ESM** web interfaces — built from one shared design system, one headless JS core, and zero commercial UI dependencies.

![NaWebUI Gallery overview — command ribbon, compact table, inline graph, event timeline, 14 live themes, 5-token semantic status palette, and collapsible cheat sheet](docs/images/overview.png)

## Why NaWebUI

- **Two runtimes, one engine.** Every Blazor Razor Class Library wraps the same framework-free `core/css/*` and `core/js/*.mjs` modules — so an ASP.NET Core 11 control room and an embedded ESP32 web UI over plain `http://` share identical appearance, gestures, and localization.
- **Built for operators, not landing pages.** Single-row dense tables (`tabular-nums`, `HH:mm:ss`, fixed action grids), `100dvh` zero-scroll shells, zero toast/alert layout shifts (`<dialog>` confirmations only), and declarative `data-tooltip` hints kept `>= 32px` clear of the pointer.
- **Appearance along 4 independent axes.** Switch **14 built-in themes** (Light / Dark / Seasonal), **3 spacing densities** (`nano | mini | norm`), **6 font scales** (`xs`–`xxl`), and **3 panel boundary schemes** (`compact | rounded | square`) live without losing layout stability.
- **International by design.** Neutral keys + flat JSON dictionaries (`ru`, `en`, `de`, `fr`, `zh` bundled) synchronized across Blazor (`NaUiText`, `IStringLocalizer` hook) and standalone ESM (`t()`, `onLocaleChange`).
- **Ready for AI agents out of the box.** `NaWebUI.Core` packs `docs/llms.txt`, `ARCHITECTURE.md`, `I18N.md`, and `ui-principles.md` directly inside the `.nupkg`, alongside XML-docs and per-package `README.md` files. No extra MCP server or GitHub round-trip needed.
- **MIT-licensed & self-contained.** Tabler Icons subset bundled locally, zero external CDNs, zero bundler required.

---

## Components at a Glance

### Core, Themes, Shell & Tooltip (`NaWebUI.Core`, `NaWebUI.Tooltip`, `NaWebUI.Shell`)

`NaWebUI.Core` is the single owner of the 4-layer `--na-*` CSS token system (`primitives → semantic → themes/density → components`), `14` themes (every dark theme sets `color-scheme: dark` and keeps `--na-info-solid` visually distinct from `--na-accent-solid`), `5`-token semantic status groups (`fg`, `bg-subtle`, `border-subtle`, `solid`, `on-solid`), HTTP-safe `na-core.mjs` (no `crypto.randomUUID()` requirement), centralized command registry (`NaCommandRegistry` / `na-commands.mjs`), shared top-layer context menu (`na-context-menu.mjs`), multi-language JSON i18n, modal `<dialog>` confirmations (`NaConfirmService`), zero-shift `NaNotificationSlot`, and built-in help dock (`NaHelpDock` / `NaHelpButton`).

`NaWebUI.Tooltip` provides declarative `data-tooltip` hints in the top layer (`popover="manual"`) with `>= 32px` pointer clearance and automatic focus cleanup. `NaWebUI.Shell` delivers Direction A: a fixed `100dvh` classic shell with a collapsible sidebar (`210px ↔ 48px`), status bar, and `Settings` pinned below the divider.

> Shared static assets (`na-core.mjs`, `na-dialog.mjs`, `na-commands.mjs`, `na-context-menu.mjs`, `na-diagram-palette.css`) live **solely** in `NaWebUI.Core` so consumers using ASP.NET Core 11 `MapStaticAssets()` never hit duplicate asset collisions.

---

### Ribbon (`NaWebUI.Ribbon`)

Direction B: a composable, JSON-serializable command ribbon (`RibbonDocument`) with fixed expanded height (`--na-rk-panel-size`, `0px` vertical jump even on empty tabs), `Start` / `End` tab alignment, an isolated `HeaderContent` slot, explicit vertical column breaks (`StartNewColumn`), delegated context menus (`Shift+F10` / right-click), and automatic tab scrolling. Contextual tabs can be projected straight from `NaCommandRegistry` (as seen in the Graph screenshot below).

![NaWebUI.Ribbon Appearance tab — grouped Light, Dark, and Seasonal themes with vertical column breaks, independent Density, Font scale, Panel scheme, Tooltips, and Language controls](docs/images/ribbon.png)

---

### Data Table (`NaWebUI.Table`)

High-density single-row grid (`<NaDataTable<TItem> />`) built for operational monitoring: numeric and range filters (`>30`, `10..50`, duration ranges), `tabular-nums`, `HH:mm:ss` durations, `yyyy.MM.dd` dates, centered `×` resolution cells (`NaResolutionCell`), fixed CSS Grid action columns (`NaActionGrid`, zero `flex-wrap`), dual-mode column resizing (`border` adjusts pair, `Shift + border` adjusts left column independently), one-frame `fitColumns()`, column reordering, shared context-menu column picker, and `localStorage` layout persistence. Works identically in Blazor and standalone HTML/JS.

![NaWebUI.Table — 32 single-row records with fixed CSS Grid action columns, inline column filters, numeric alignment, and compact nano density](docs/images/table.png)

---

### Image Viewer & A/B Compare (`NaWebUI.ImageViewer`)

Unified viewer, always-grouped thumbnail gallery (flat list = one headerless group; live regrouping by `Model`, `Category`, `Status`, etc.), and synchronous A/B frame comparator with 5 modes: `Single`, `SideBySide`, `SplitWipe`, `Overlay+Blink`, and `Diff`. Supports both `ExactLock` (pixel-exact processed variants) and `CoupledWithTrim` (shared zoom/pan preserving relative offset & scale ratio, with `Shift`-trim on the secondary pane), frame `decode()` caching, and an SVG ROI overlay layer.

![NaWebUI.ImageViewer in Dark theme — grouped thumbnail strip on the left and synchronous Split Wipe A/B comparison with ROI overlays](docs/images/image-viewer.png)

---

### Interactive Graph (`NaWebUI.Graph`)

Zero-bundle SVG topology graph with 5 layouts (`Layered`, `Radial`, `Grouped`, `Circular`, `Elastic`), organic Chaikin contour regions with draggable Crown Pills, extensible shape registry (`rect`, `ellipse`, `diamond`, `trapezoid`, `pill`) with axis-ordered polygon docking, obstacle-avoiding Bezier / Straight / Orthogonal routing, glass/solid/text labels, `Soft` / `Fixed` / `Zoom` stroke scaling, 1-hop neighborhood focus, explicit layout save/restore, and `SVG` / `PNG` export. Editing features (floating connection handles, magnetic snap, `Ctrl+drag` region reparenting, marquee multi-select, group drag) load lazily via `na-graph-editor.mjs` only when `Editable = true`.

![NaWebUI.Graph in Emerald dark theme — contextual Ribbon tab, mixed node shapes (pill, rect, trapezoid, diamond, ellipse), Chaikin contour regions, and glass edge labels](docs/images/graph.png)

---

### Event Timeline (`NaWebUI.Timeline`)

DPR-aware Canvas multi-lane timeline powered by an `EventIndex` segment tree, automatic `sub-lanes` packing for overlapping intervals, nearest-event snapping, 2-tier UTC ruler, draggable 256-bin histogram range navigator, point markers, links, annotations, and synchronized frame inspection paired directly with `NaImageViewer`.

![NaWebUI.Timeline paired with NaImageViewer — multi-lane event tracks with sub-lane packing, vertical cursor line, histogram range navigator, and linked frame preview](docs/images/timeline.png)

---

### Interactive Guide (`NaWebUI.Guide`)

Structured visual help diagrams rendered in two crisp layers: HTML/CSS Grid cards paired with a `ResizeObserver`-driven SVG overlay that stays aligned across themes, densities, and CSS zoom. Supports `Swimlanes` and `Orbit` layouts, an extended `16×3` `color-mix()` categorical palette (`na-diagram-palette.css`), smart port picking and crossing-free port spreading, animated flow playback with marching-ants target rings (`prefers-reduced-motion` aware), and a fixed right inspector panel with action links.

![NaWebUI.Guide — 4-step Swimlanes diagram with HTML cards, SVG arrows, marching-ants active step highlight, Flow playback button, and right inspector panel](docs/images/guide.png)

---

### Standalone Embedded Controller Mode (`samples/NaWebUI.ControllerDemo`)

A complete standalone **HTML + CSS + ESM** dashboard communicating over HTTP, WebSocket, and SSE — zero Blazor, zero Vue, zero npm/webpack build step. Mounts `core/` directly under `/na/` and showcases the same Shell, Ribbon (Economy & Full variants), Table, Graph, Timeline, and ImageViewer engines running on a plain `http://` origin.

![NaWebUI.ControllerDemo — standalone HTML/CSS/ESM dashboard over HTTP/WS/SSE with live telemetry graph, RTOS tasks table, and echo testers](docs/images/controller-demo.png)

---

## Packages

| Package | Role |
|---|---|
| `NaWebUI.Core` | 4-layer CSS tokens, 14 themes, densities/font scales, Tabler Icons, `na-core.mjs`, `na-commands.mjs`, `na-context-menu.mjs`, i18n, `<dialog>` confirm, notification slot, help dock, **and bundled `docs/*`** |
| `NaWebUI.Tooltip` | Declarative top-layer `<NaTooltipHost />` (`data-tooltip`, `>= 32px` clearance) |
| `NaWebUI.Shell` | Direction A fixed `100dvh` classic shell (`<NaAppShell />`, `<NaNavBranch />`) |
| `NaWebUI.Ribbon` | Direction B command ribbon (`<NaRibbon />`, `RibbonDocument`, `StartNewColumn`, context menus) |
| `NaWebUI.Table` | Single-row `<NaDataTable<TItem> />`, `<NaActionGrid />`, `<NaResolutionCell />`, `Shift` resize |
| `NaWebUI.ImageViewer` | Grouped gallery & 5-mode synchronous A/B `<NaImageViewer />` / `<NaImageViewerDialog />` |
| `NaWebUI.Timeline` | Canvas multi-lane `<NaTimeline />` with `EventIndex` and histogram navigator |
| `NaWebUI.Graph` | SVG `<NaGraph />` with shape registry, Chaikin regions, routing, and lazy editor plugin |
| `NaWebUI.Guide` | Two-layer interactive help guides (`<NaGuide />`, validator, 16×3 palette) |

## Quick Start

### 1. Blazor Interactive Server (`.NET 11`)

```csharp
builder.Services.AddNaWebUICore(options =>
{
    options.StoragePrefix = "myapp.ui";
    options.DefaultTheme = "cream";
    options.DefaultDensity = NaDensity.Nano;
});
```

```html
<link rel="stylesheet" href="_content/NaWebUI.Core/icons/tabler-icons.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-primitives.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-semantic.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-themes.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-density.css" />
<link rel="stylesheet" href="_content/NaWebUI.Core/css/na-base.css" />
```

### 2. Standalone HTML / ESM (No Build Step)

Serve `core/` statically (for example at `/na/`) and import modules directly:

```js
import { createAppearanceController, loadI18nJson, t } from "/na/js/na-core.mjs";
import { initTooltips } from "/na/js/na-tooltip.mjs";
import { attachTable } from "/na/js/na-table.mjs";
```

### 3. Build, Test, and Run Demos

```powershell
# Sync core/ assets into RCL wwwroot folders (single ownership in NaWebUI.Core)
pwsh -NoProfile -ExecutionPolicy Bypass -File tools/Sync-CoreAssets.ps1

# Build and run unit tests (xUnit + node --test + i18n parity + asset sync checks)
dotnet build NaWebUI.slnx
dotnet test tests/NaWebUI.Tests/NaWebUI.Tests.csproj

# Run Playwright browser verification tests
dotnet test tests/NaWebUI.BrowserTests/NaWebUI.BrowserTests.csproj

# Run the Blazor Interactive Server gallery (http://127.0.0.1:5180)
dotnet run --project samples/NaWebUI.Gallery/NaWebUI.Gallery.csproj --urls http://127.0.0.1:5180

# Run the standalone HTML/CSS/ESM controller demo (http://127.0.0.1:5190)
dotnet run --project samples/NaWebUI.ControllerDemo/NaWebUI.ControllerDemo.csproj --urls http://127.0.0.1:5190
```

## For AI Agents

When a consuming project installs `NaWebUI.Core` from NuGet, everything an AI agent needs is already on disk inside the NuGet global cache — **no GitHub access or separate MCP server required**:

- `docs/llms.txt` — compact index of all 9 packages, CSS tokens, JS exports, and component contracts
- `docs/ARCHITECTURE.md` — 4-layer CSS system and headless architecture
- `docs/I18N.md` — localization guide (neutral keys, flat JSON dictionaries, Blazor & standalone JS)
- `docs/ui-principles.md` — density, icon, tooltip, dialog, and table invariants
- Per-package `README.md` and full XML documentation comments (`GenerateDocumentationFile=true`)

See [AGENTS.md](AGENTS.md) for contributor instructions inside this repository.

## Engineering Standards & License

- Shared engineering constitution: **[NaDevLaw](https://github.com/NaBrIks/NaDevLaw)**
- Third-party notices: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) (Tabler Icons subset, MIT)
- License: **[MIT](LICENSE)**
