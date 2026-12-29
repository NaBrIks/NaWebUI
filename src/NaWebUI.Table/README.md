# NaWebUI.Table

Dense single-row industrial data table for `.NET 11` Blazor Interactive Server and standalone pure HTML+JS applications.

## Features

- **Dense single-row typography:** fixed `var(--na-text-table)` font size across `nano`/`mini`/`norm` densities, `tabular-nums`, and ellipsis overflow.
- **Dual-mode `Shift` column resizing:**
  - Drag without `Shift`: resizes the adjacent pair `(col[i], col[i+1])` while keeping their combined width constant.
  - Drag with `Shift` (or on the last visible column): resizes only `col[i]` and updates total table width.
  - Switching `Shift` mid-drag updates the mode live.
  - Double-click resizer: auto-fits content width (header, filter row, and up to 200 body rows via `Range` + `scrollWidth`).
  - `Shift` + double-click: clears the manual width override.
- **One-frame `fitColumns()`:** includes `.na-dt-measuring` directly in `na-table.css` for reliable same-frame width measurement.
- **Fixed CSS Grid action columns:** `<NaActionGrid>` reserves fixed slots so row buttons never shift horizontally.
- **Resolution micro-grid:** `<NaResolutionCell>` keeps `Width × Height` aligned on a single vertical separator.
- **Built-in filtering & sorting:** `NaTableFilterEngine` (`text`, `select`, `boolean`, numeric expressions `n`, `>n`, `>=n`, `<n`, `<=n`, `min..max`, `date`, `duration`, `codec`, `resolution`) and `NaTableSorter`.
- **Column visibility menu:** right-click table header to toggle visible columns (protecting the last visible data column) or reset layout via top-layer `popover="auto"`.
- **Dual host support:** managed Blazor Interactive Server (`<NaDataTable>`) and standalone HTML+JS (`attachTable(table, { mode: "standalone", storageKey })`) via `_content/NaWebUI.Table/js/na-table.mjs`.
- **Layout persistence:** saved in `localStorage` under `na.dt.<storageKey>`.

## Blazor Usage

Include the stylesheet once in your layout:

```html
<link rel="stylesheet" href="_content/NaWebUI.Table/css/na-table.css" />
```

Render a table:

```razor
<NaDataTable TItem="MyRow" Items="@rows" StorageKey="my-rows" RowKey="r => r.Id">
    <NaDataTableColumn TItem="MyRow" Key="actions" Title="" Kind="NaColumnKind.None" IsActions="true" Width="56px">
        <Template Context="row">
            <NaActionGrid Columns="2">
                <button type="button" class="na-icon-btn" data-tooltip="Open"><i class="ti ti-eye" aria-hidden="true"></i></button>
                <span class="na-dt-action-slot"></span>
            </NaActionGrid>
        </Template>
    </NaDataTableColumn>
    <NaDataTableColumn TItem="MyRow" Key="name" Title="Name" Kind="NaColumnKind.Text" Stretch="true" Value="r => r.Name" />
    <NaDataTableColumn TItem="MyRow" Key="res" Title="Resolution" Kind="NaColumnKind.Resolution" Value="@(r => $"{r.W}×{r.H}")">
        <Template Context="row">
            <NaResolutionCell Width="row.W" Height="row.H" />
        </Template>
    </NaDataTableColumn>
</NaDataTable>
```
