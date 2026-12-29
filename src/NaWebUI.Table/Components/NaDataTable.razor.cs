using System.Text.Json;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.JSInterop;
using NaWebUI.Core;

namespace NaWebUI.Table;

/// <summary>
/// Dense single-row industrial data table with dual-mode Shift column resizing,
/// fixed CSS Grid action columns, filtering, sorting, and column layout persistence.
/// </summary>
/// <typeparam name="TItem">Row item type.</typeparam>
public partial class NaDataTable<TItem> : ComponentBase, IAsyncDisposable
{
    private static readonly JsonSerializerOptions LayoutJsonOptions = new(JsonSerializerDefaults.Web);

    [Inject] private IJSRuntime Js { get; set; } = default!;
    [Inject] private IServiceProvider Services { get; set; } = default!;
    /// <summary>When <c>true</c>, registers <see cref="NaTableHelp.Default"/> with <see cref="NaHelpRegistry"/> while mounted.</summary>
    [Parameter] public bool RegisterHelp { get; set; } = true;
    /// <summary>Optional cascading UI language code (<c>ru</c> or <c>en</c>) used when <see cref="Text"/> is not specified.</summary>
    [CascadingParameter(Name = "Language")] public string? Language { get; set; }
    /// <summary>In-memory row collection displayed by the table.</summary>
    [Parameter] public IEnumerable<TItem>? Items { get; set; }
    /// <summary>Optional asynchronous loader invoked on mount and via <see cref="RefreshAsync"/>.</summary>
    [Parameter] public Func<CancellationToken, Task<IReadOnlyList<TItem>>>? LoadItems { get; set; }
    /// <summary>Shows or hides the inline per-column filter row.</summary>
    [Parameter] public bool ShowFilters { get; set; } = true;
    /// <summary>Enables Blazor row virtualization for large datasets with uniform row height.</summary>
    [Parameter] public bool Virtualize { get; set; }
    /// <summary>Estimated row height in pixels when <see cref="Virtualize"/> is enabled.</summary>
    [Parameter] public float VirtualItemSize { get; set; } = 26f;
    /// <summary>Optional persistence key storing column layout under <c>na.dt.&lt;StorageKey&gt;</c>.</summary>
    [Parameter] public string? StorageKey { get; set; }
    /// <summary>Selector returning a stable key for each row item.</summary>
    [Parameter] public Func<TItem, object>? RowKey { get; set; }
    /// <summary>Optional callback returning extra CSS class name(s) for each row.</summary>
    [Parameter] public Func<TItem, string?>? RowClass { get; set; }
    /// <summary>Key of the currently selected row (compared with <see cref="RowKey"/> or the row instance).</summary>
    [Parameter] public object? SelectedRowKey { get; set; }
    /// <summary>Raised when a row is clicked or activated with the <c>Enter</c> key.</summary>
    [Parameter] public EventCallback<TItem> OnRowClick { get; set; }
    /// <summary>Raised when a row is double-clicked.</summary>
    [Parameter] public EventCallback<TItem> OnRowDoubleClick { get; set; }
    /// <summary>Displays the inline create button in the first actions column header.</summary>
    [Parameter] public bool CanCreate { get; set; }
    /// <summary>Disables the inline create button when <see cref="CanCreate"/> is enabled.</summary>
    [Parameter] public bool CreateDisabled { get; set; }
    /// <summary>Accessible label for the inline create button.</summary>
    [Parameter] public string? CreateLabel { get; set; }
    /// <summary>Tooltip displayed on the inline create button.</summary>
    [Parameter] public string? CreateTooltip { get; set; }
    /// <summary>Raised when the inline create button is clicked.</summary>
    [Parameter] public EventCallback OnCreate { get; set; }
    /// <summary>Optional localized UI text overrides.</summary>
    [Parameter] public NaDataTableText? Text { get; set; }
    /// <summary>Optional column key sorted automatically on initial render.</summary>
    [Parameter] public string? DefaultSortKey { get; set; }
    /// <summary>Initial sort direction applied to <see cref="DefaultSortKey"/>.</summary>
    [Parameter] public NaSortDirection DefaultSortDirection { get; set; } = NaSortDirection.None;
    /// <summary>Optional extra CSS class name(s) appended to the <c>&lt;table&gt;</c> element.</summary>
    [Parameter] public string? TableClass { get; set; }
    /// <summary>Column declarations (<see cref="NaDataTableColumn{TItem}"/>).</summary>
    [Parameter] public RenderFragment? ChildContent { get; set; }
    /// <summary>Optional footer row fragment receiving the visible column count.</summary>
    [Parameter] public RenderFragment<int>? FooterRow { get; set; }

    private ElementReference _tableElement;
    private IJSObjectReference? _jsModule;
    private IJSObjectReference? _controller;
    private DotNetObjectReference<NaDataTable<TItem>>? _dotNetRef;
    private IDisposable? _helpRegistration;
    private bool _jsInitialized, _disposed, _loading, _hasLoaded, _initialLoadTriggered, _userSorted, _hasCustomVisibility;
    private CancellationTokenSource? _loadCts;
    private readonly List<NaDataTableColumn<TItem>> _columns = [];
    private readonly List<string> _columnOrder = [];
    private readonly Dictionary<string, int> _customWidths = new(StringComparer.Ordinal);
    private readonly HashSet<string> _hiddenColumns = new(StringComparer.Ordinal);
    private readonly Dictionary<NaDataTableColumn<TItem>, string> _filters = [];
    private string? _draggingColumnKey, _dragOverColumnKey;
    private NaDataTableColumn<TItem>? _sortColumn;
    private NaSortDirection _sortDirection;
    private IReadOnlyList<TItem>? _loadedItems;

    private NaDataTableText EffectiveText => Text ?? NaDataTableText.ForLanguage(Language);

    /// <inheritdoc />
    protected override void OnInitialized()
    {
        if (RegisterHelp && Services.GetService(typeof(NaHelpRegistry)) is NaHelpRegistry registry) _helpRegistration = registry.Register(NaTableHelp.Default);
    }

    /// <inheritdoc />
    protected override async Task OnParametersSetAsync()
    {
        if (LoadItems is not null && !_initialLoadTriggered)
        {
            _initialLoadTriggered = true;
            await RefreshAsync();
        }
    }

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || _columns.Count == 0 || _jsInitialized) return;
        _jsInitialized = true;
        try
        {
            _jsModule = await Js.InvokeAsync<IJSObjectReference>("import", "./_content/NaWebUI.Table/js/na-table.mjs");
            if (_disposed)
            {
                await NaJsInterop.DisposeSafeAsync(_jsModule);
                _jsModule = null;
                return;
            }
            if (!string.IsNullOrWhiteSpace(StorageKey))
            {
                var saved = await _jsModule.InvokeAsync<string?>("loadLayout", StorageKey);
                if (!string.IsNullOrWhiteSpace(saved))
                {
                    ApplyLayoutJson(saved);
                    StateHasChanged();
                }
            }
            _dotNetRef = DotNetObjectReference.Create(this);
            var text = EffectiveText;
            _controller = await _jsModule.InvokeAsync<IJSObjectReference>("attachTable", _tableElement, new
            {
                mode = "managed",
                storageKey = StorageKey,
                dotNetRef = _dotNetRef,
                columnsMenuTitle = text.ColumnsMenuTitle,
                resetLayoutText = text.ResetLayout
            });
        }
        catch (Exception ex) when (IsJsTeardown(ex))
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(NaDataTable<TItem>));
        }
    }

    /// <summary>Reloads rows from <see cref="LoadItems"/> (when configured) and refreshes table column sizing.</summary>
    public async Task RefreshAsync()
    {
        if (_disposed) return;
        if (LoadItems is not null)
        {
            _loadCts?.Cancel();
            _loadCts?.Dispose();
            var cts = new CancellationTokenSource();
            _loadCts = cts;
            _loading = true;
            await InvokeAsync(StateHasChanged);
            try
            {
                var result = await LoadItems(cts.Token);
                if (!cts.IsCancellationRequested && !_disposed)
                {
                    _loadedItems = result;
                    _hasLoaded = true;
                }
            }
            catch (OperationCanceledException) when (cts.IsCancellationRequested)
            {
                // Replaced by a newer refresh call or disposed.
            }
            finally
            {
                if (ReferenceEquals(_loadCts, cts) && !_disposed)
                {
                    _loading = false;
                    await InvokeAsync(StateHasChanged);
                }
            }
        }
        await InvokeControllerVoidAsync("refresh");
    }

    /// <summary>Resets column order, manual widths, and visibility back to their declared defaults.</summary>
    public async Task ResetLayoutAsync()
    {
        _columnOrder.Clear();
        _customWidths.Clear();
        _hiddenColumns.Clear();
        _hasCustomVisibility = false;
        foreach (var column in _columns.Where(static c => c.HiddenByDefault))
        {
            _filters.Remove(column);
            if (_sortColumn == column)
            {
                _sortColumn = null;
                _sortDirection = NaSortDirection.None;
            }
        }
        if (_jsModule is not null && !string.IsNullOrWhiteSpace(StorageKey))
        {
            try
            {
                await _jsModule.InvokeVoidAsync("clearLayout", StorageKey);
            }
            catch (Exception ex) when (IsJsTeardown(ex))
            {
                NaJsInterop.HandleDisconnect(ex, null, "clearLayout");
            }
        }
        StateHasChanged();
        await InvokeControllerVoidAsync("refresh");
    }

    /// <summary>Called from JavaScript when a single column width is updated (Shift-drag or last column).</summary>
    /// <param name="key">Column key.</param>
    /// <param name="widthPx">New width in pixels.</param>
    [JSInvokable]
    public async Task OnColumnResized(string key, int widthPx)
    {
        if (_disposed || string.IsNullOrWhiteSpace(key)) return;
        _customWidths[key] = Math.Clamp(widthPx, 42, 1600);
        await SaveLayoutAsync();
    }

    /// <summary>Called from JavaScript when an adjacent pair resize updates multiple column widths.</summary>
    /// <param name="widths">Map of column keys to pixel widths.</param>
    [JSInvokable]
    public async Task OnColumnsResized(Dictionary<string, int> widths)
    {
        if (_disposed || widths is not { Count: > 0 }) return;
        var changed = false;
        foreach (var (key, widthPx) in widths)
        {
            if (string.IsNullOrWhiteSpace(key)) continue;
            _customWidths[key] = Math.Clamp(widthPx, 42, 1600);
            changed = true;
        }
        if (changed) await SaveLayoutAsync();
    }

    /// <summary>Called from JavaScript when a manual width override is cleared via Shift+double-click.</summary>
    /// <param name="key">Column key.</param>
    [JSInvokable]
    public async Task OnColumnWidthReset(string key)
    {
        if (_disposed || string.IsNullOrWhiteSpace(key)) return;
        if (_customWidths.Remove(key))
        {
            await SaveLayoutAsync();
            StateHasChanged();
        }
    }

    /// <summary>Called from JavaScript when the user requests a full layout reset.</summary>
    [JSInvokable]
    public Task OnLayoutReset() => ResetLayoutAsync();

    internal void RegisterColumn(NaDataTableColumn<TItem> column)
    {
        if (_columns.Contains(column)) return;
        _columns.Add(column);
        if (!_userSorted && _sortColumn is null && DefaultSortDirection != NaSortDirection.None
            && !string.IsNullOrWhiteSpace(DefaultSortKey) && column.Sortable
            && string.Equals(column.EffectiveKey, DefaultSortKey, StringComparison.OrdinalIgnoreCase))
        {
            _sortColumn = column;
            _sortDirection = DefaultSortDirection;
        }
        StateHasChanged();
    }

    internal void UnregisterColumn(NaDataTableColumn<TItem> column)
    {
        if (!_columns.Remove(column)) return;
        _filters.Remove(column);
        if (_sortColumn == column)
        {
            _sortColumn = null;
            _sortDirection = NaSortDirection.None;
        }
        if (!_disposed) StateHasChanged();
    }

    internal void NotifyColumnChanged() { if (!_disposed) StateHasChanged(); }

    private bool IsColumnVisible(NaDataTableColumn<TItem> column) =>
        column.IsActions || (_hasCustomVisibility ? !_hiddenColumns.Contains(column.EffectiveKey) : !column.HiddenByDefault);

    private async Task ToggleColumnAsync(NaDataTableColumn<TItem> column)
    {
        if (column.IsActions) return;
        if (!_hasCustomVisibility)
        {
            _hiddenColumns.Clear();
            foreach (var col in _columns.Where(static c => !c.IsActions && c.HiddenByDefault))
                _hiddenColumns.Add(col.EffectiveKey);
            _hasCustomVisibility = true;
        }
        var key = column.EffectiveKey;
        var currentlyVisible = !_hiddenColumns.Contains(key);
        if (currentlyVisible && _columns.Count(c => !c.IsActions && IsColumnVisible(c)) <= 1) return;
        if (currentlyVisible)
        {
            _hiddenColumns.Add(key);
            _filters.Remove(column);
            if (_sortColumn == column) { _sortColumn = null; _sortDirection = NaSortDirection.None; }
        }
        else _hiddenColumns.Remove(key);
        await SaveLayoutAsync();
        await InvokeControllerVoidAsync("refresh");
    }

    private object GetRowKey(TItem row) => RowKey is not null ? RowKey(row) : row!;
    private bool IsRowSelected(TItem row) => SelectedRowKey is not null && Equals(GetRowKey(row), SelectedRowKey);
    private Task HandleRowClickAsync(TItem row) => OnRowClick.HasDelegate ? OnRowClick.InvokeAsync(row) : Task.CompletedTask;
    private Task HandleRowKeyDownAsync(TItem row, KeyboardEventArgs e) => e.Key == "Enter" ? HandleRowClickAsync(row) : Task.CompletedTask;

    private void StartDragColumn(string key)
    {
        if (_columns.Any(c => c.EffectiveKey == key && c.IsActions)) return;
        _draggingColumnKey = key;
        _dragOverColumnKey = null;
    }

    private void OnDragEnterColumn(string key) { if (_draggingColumnKey is not null && !string.Equals(_draggingColumnKey, key, StringComparison.Ordinal)) _dragOverColumnKey = key; }
    private void OnDragLeaveColumn(string key) { if (string.Equals(_dragOverColumnKey, key, StringComparison.Ordinal)) _dragOverColumnKey = null; }
    private void EndDragColumn() { _draggingColumnKey = null; _dragOverColumnKey = null; }

    private async Task DropColumnAsync(string targetKey)
    {
        var sourceKey = _draggingColumnKey;
        EndDragColumn();
        if (string.IsNullOrEmpty(sourceKey) || string.Equals(sourceKey, targetKey, StringComparison.Ordinal)) return;
        if (_columns.Any(c => c.EffectiveKey == targetKey && c.IsActions)) return;
        var current = GetOrderedColumns().Select(static c => c.EffectiveKey).ToList();
        var fromIndex = current.IndexOf(sourceKey);
        var toIndex = current.IndexOf(targetKey);
        if (fromIndex < 0 || toIndex < 0 || fromIndex == toIndex) return;
        current.RemoveAt(fromIndex);
        current.Insert(toIndex, sourceKey);
        _columnOrder.Clear();
        _columnOrder.AddRange(current);
        await SaveLayoutAsync();
        await InvokeControllerVoidAsync("refresh");
    }

    private List<NaDataTableColumn<TItem>> GetOrderedColumns()
    {
        if (_columnOrder.Count == 0 || _columns.Count <= 1)
            return _columns.OrderBy(static c => c.IsActions ? (c.TrailingAction ? 2 : 0) : 1).ToList();

        var byKey = _columns.ToDictionary(static c => c.EffectiveKey, StringComparer.Ordinal);
        var ordered = new List<NaDataTableColumn<TItem>>(_columns.Count);
        foreach (var key in _columnOrder)
            if (byKey.Remove(key, out var col)) ordered.Add(col);
        foreach (var col in _columns)
            if (byKey.Remove(col.EffectiveKey, out _)) ordered.Add(col);
        return ordered.OrderBy(static c => c.IsActions ? (c.TrailingAction ? 2 : 0) : 1).ToList();
    }

    private IReadOnlyList<TItem> GetSourceRows() => Items as IReadOnlyList<TItem> ?? Items?.ToList() ?? _loadedItems ?? [];

    private List<TItem> ApplyFilterAndSort(IReadOnlyList<TItem> sourceRows, IReadOnlyList<NaDataTableColumn<TItem>> visibleColumns)
    {
        IEnumerable<TItem> query = sourceRows;
        if (ShowFilters && _filters.Count > 0)
        {
            foreach (var column in visibleColumns)
            {
                if (!column.Filterable || column.Kind == NaColumnKind.None) continue;
                if (!_filters.TryGetValue(column, out var rawFilter) || string.IsNullOrWhiteSpace(rawFilter)) continue;
                var col = column;
                var filter = rawFilter;
                query = query.Where(item => NaTableFilterEngine.Matches(col.Kind, GetFilterValue(col, item), filter));
            }
        }
        return _sortColumn is not null && _sortDirection != NaSortDirection.None
            ? NaTableSorter.Sort(query, item => GetSortValue(_sortColumn, item), _sortDirection).ToList()
            : query.ToList();
    }

    private static object? GetSortValue(NaDataTableColumn<TItem> column, TItem item) => column.SortBy is not null ? column.SortBy(item) : column.Value?.Invoke(item);
    private static object? GetFilterValue(NaDataTableColumn<TItem> column, TItem item) => column.FilterBy is not null ? column.FilterBy(item) : column.Value?.Invoke(item);

    private void ToggleSort(NaDataTableColumn<TItem> column)
    {
        if (!column.Sortable) return;
        _userSorted = true;
        if (_sortColumn != column) { _sortColumn = column; _sortDirection = NaSortDirection.Ascending; }
        else { _sortDirection = NaTableSorter.NextDirection(_sortDirection); if (_sortDirection == NaSortDirection.None) _sortColumn = null; }
    }

    private string GetFilter(NaDataTableColumn<TItem> column) => _filters.TryGetValue(column, out var value) ? value : "";
    private void SetFilter(NaDataTableColumn<TItem> column, string? value) { if (string.IsNullOrEmpty(value)) _filters.Remove(column); else _filters[column] = value; }
    private bool HasActiveFilters() => _filters.Any(static p => p.Key.Filterable && p.Key.Kind != NaColumnKind.None && !string.IsNullOrWhiteSpace(p.Value));
    private void ClearFilters() => _filters.Clear();

    private static IReadOnlyList<NaFilterOption> GetSelectOptions(NaDataTableColumn<TItem> column, IReadOnlyList<TItem> rows)
    {
        if (column.FilterOptions is not null) return column.FilterOptions;
        var distinct = new HashSet<string>(StringComparer.CurrentCultureIgnoreCase);
        foreach (var row in rows)
        {
            var value = NaTableFilterEngine.FormatSelectValue(GetFilterValue(column, row));
            if (!string.IsNullOrWhiteSpace(value)) distinct.Add(value);
        }
        return distinct.OrderBy(static s => s, StringComparer.CurrentCultureIgnoreCase).Select(static s => new NaFilterOption(s, s)).ToList();
    }

    private void ApplyLayoutJson(string json)
    {
        try
        {
            var layout = JsonSerializer.Deserialize<NaTableColumnLayout>(json, LayoutJsonOptions);
            if (layout is null) return;
            if (layout.Order is { Length: > 0 })
            {
                _columnOrder.Clear();
                _columnOrder.AddRange(layout.Order.Where(static k => !string.IsNullOrWhiteSpace(k)).Distinct(StringComparer.Ordinal));
            }
            if (layout.Widths is { Count: > 0 })
            {
                _customWidths.Clear();
                foreach (var (k, w) in layout.Widths)
                    if (!string.IsNullOrWhiteSpace(k) && w >= 42) _customWidths[k] = Math.Clamp(w, 42, 1600);
            }
            if (layout.Hidden is not null)
            {
                _hiddenColumns.Clear();
                _hiddenColumns.UnionWith(layout.Hidden.Where(static k => !string.IsNullOrWhiteSpace(k)));
                _hasCustomVisibility = true;
                if (_columns.Count > 0 && !_columns.Any(c => !c.IsActions && IsColumnVisible(c))) _hiddenColumns.Clear();
            }
        }
        catch (JsonException) { /* Ignore corrupted browser storage payload and keep defaults. */ }
    }

    private async Task SaveLayoutAsync()
    {
        if (_disposed || _jsModule is null || string.IsNullOrWhiteSpace(StorageKey)) return;
        var layout = new NaTableColumnLayout(
            Order: _columnOrder.Count > 0 ? [.. _columnOrder] : null,
            Widths: _customWidths.Count > 0 ? new Dictionary<string, int>(_customWidths, StringComparer.Ordinal) : null,
            Hidden: _hasCustomVisibility ? [.. _hiddenColumns] : null);
        try { await _jsModule.InvokeVoidAsync("saveLayout", StorageKey, JsonSerializer.Serialize(layout, LayoutJsonOptions)); }
        catch (Exception ex) when (IsJsTeardown(ex)) { NaJsInterop.HandleDisconnect(ex, null, "saveLayout"); }
    }

    private async Task InvokeControllerVoidAsync(string method)
    {
        if (_controller is null || _disposed) return;
        try { await _controller.InvokeVoidAsync(method); }
        catch (Exception ex) when (IsJsTeardown(ex)) { NaJsInterop.HandleDisconnect(ex, null, method); }
    }

    private static bool IsJsTeardown(Exception ex) =>
        ex is JSException or JSDisconnectedException or TaskCanceledException or OperationCanceledException or ObjectDisposedException;

    private string BuildTableClass(bool showFilterRow) => JoinClasses("na-dt-table", showFilterRow ? "na-dt-has-filters" : null, TableClass);

    private string? BuildHeaderClass(NaDataTableColumn<TItem> column, bool isSorted, string colKey) =>
        JoinClasses(GetAlignmentClass(column), IsNumericKind(column.Kind) ? "na-dt-num" : null, isSorted ? "na-dt-sort-active" : null,
            string.Equals(_dragOverColumnKey, colKey, StringComparison.Ordinal) ? "na-dt-drag-over" : null,
            string.Equals(_draggingColumnKey, colKey, StringComparison.Ordinal) ? "na-dt-dragging" : null, column.HeaderClass);

    private string? BuildFilterCellClass(NaDataTableColumn<TItem> column) => JoinClasses(GetAlignmentClass(column));
    private string? BuildCellClass(NaDataTableColumn<TItem> column) =>
        JoinClasses(GetAlignmentClass(column), column.IsActions ? "na-dt-cell-actions" : null, IsNumericKind(column.Kind) ? "na-dt-num" : null, column.Class);

    private static bool IsNumericKind(NaColumnKind kind) => kind is NaColumnKind.Number or NaColumnKind.Date or NaColumnKind.Duration or NaColumnKind.Resolution;

    private static string? GetAlignmentClass(NaDataTableColumn<TItem> column) => column.Align?.ToLowerInvariant() switch
    {
        "left" => "na-dt-align-left",
        "right" => "na-dt-align-right",
        "center" => "na-dt-align-center",
        _ when column.IsActions => "na-dt-align-center",
        _ => column.Kind is NaColumnKind.Number or NaColumnKind.Date or NaColumnKind.Duration ? "na-dt-align-right" : null
    };
    private string? GetAriaSort(NaDataTableColumn<TItem> column) => !column.Sortable ? null : _sortColumn != column ? "none" : _sortDirection switch
    {
        NaSortDirection.Ascending => "ascending",
        NaSortDirection.Descending => "descending",
        _ => "none"
    };
    private static string JoinClasses(params string?[] classes) => string.Join(' ', classes.Where(static c => !string.IsNullOrWhiteSpace(c)));
    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        _helpRegistration?.Dispose(); _helpRegistration = null;
        _loadCts?.Cancel(); _loadCts?.Dispose(); _loadCts = null;
        await InvokeControllerVoidAsync("dispose");
        await NaJsInterop.DisposeSafeAsync(_controller);
        await NaJsInterop.DisposeSafeAsync(_jsModule);
        _dotNetRef?.Dispose();
    }
}
