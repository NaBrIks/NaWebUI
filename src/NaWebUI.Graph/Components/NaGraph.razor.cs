using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using NaWebUI.Core;

namespace NaWebUI.Graph.Components;

/// <summary>
/// Interactive SVG node/edge graph with layered, radial, grouped, circular, and elastic layouts,
/// organic Chaikin contour regions with draggable Crown Pills, obstacle-avoiding Bezier edges,
/// 1-hop neighbor isolation, and SVG/PNG export.
/// </summary>
public partial class NaGraph : IAsyncDisposable
{
    private ElementReference _container;
    private IJSObjectReference? _module;
    private IJSObjectReference? _instance;
    private DotNetObjectReference<NaGraph>? _selfRef;
    private IDisposable? _helpRegistration;
    private IDisposable? _commandRegistration;
    private NaCommandRegistry? _commandRegistry;
    private bool _disposed;
    private bool _initialized;
    private bool _lastEditable;
    private NaGraphFocusStyle _lastFocusStyle = NaGraphFocusStyle.Border;
    private NaGraphLayoutKind _activeLayout;
    private NaGraphEdgeRouting _activeRouting;

    internal NaGraphLayoutKind ActiveLayout => _activeLayout;
    internal NaGraphEdgeRouting ActiveEdgeRouting => _activeRouting;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>When <c>true</c>, registers <see cref="NaGraphHelp.Default"/> with <see cref="NaHelpRegistry"/> while mounted.</summary>
    [Parameter] public bool RegisterHelp { get; set; } = true;

    /// <summary>Optional accessible label describing the graph.</summary>
    [Parameter] public string? Title { get; set; }

    /// <summary>Node cards displayed inside the graph.</summary>
    [Parameter] public IReadOnlyList<NaGraphNode> Nodes { get; set; } = [];

    /// <summary>Directed or bidirectional edges connecting nodes.</summary>
    [Parameter] public IReadOnlyList<NaGraphEdge> Edges { get; set; } = [];

    /// <summary>Optional organic Chaikin contour regions grouping subsets of nodes.</summary>
    [Parameter] public IReadOnlyList<NaGraphRegion> Regions { get; set; } = [];

    /// <summary>Active automatic layout algorithm.</summary>
    [Parameter] public NaGraphLayoutKind Layout { get; set; } = NaGraphLayoutKind.Layered;

    /// <summary>Global port docking strategy (can be overridden per node via <see cref="NaGraphNode.Docking"/>).</summary>
    [Parameter] public NaGraphDockingMode DockingMode { get; set; } = NaGraphDockingMode.Spread;

    /// <summary>Global edge routing style (can be overridden per edge via <see cref="NaGraphEdge.Routing"/>).</summary>
    [Parameter] public NaGraphEdgeRouting EdgeRouting { get; set; } = NaGraphEdgeRouting.Curved;

    /// <summary>Global edge label visual style (can be overridden per edge via <see cref="NaGraphEdge.LabelStyle"/>).</summary>
    [Parameter] public NaGraphLabelStyle LabelStyle { get; set; } = NaGraphLabelStyle.Glass;

    /// <summary>Optional <c>localStorage</c> key prefix (<c>na.gv.&lt;key&gt;</c>) for explicit layout persistence.</summary>
    [Parameter] public string? StorageKey { get; set; }

    /// <summary>Stroke scaling behavior under viewport zoom.</summary>
    [Parameter] public NaGraphStrokeScale StrokeScale { get; set; } = NaGraphStrokeScale.Soft;

    /// <summary>Total height of the graph host element in CSS pixels.</summary>
    [Parameter] public int HeightPx { get; set; } = 420;

    /// <summary>Whether to render the built-in compact layout/stroke/export toolbar.</summary>
    [Parameter] public bool ShowToolbar { get; set; } = true;

    /// <summary>Enables the lazily-loaded optional editor plugin (<c>na-graph-editor.mjs</c>).</summary>
    [Parameter] public bool Editable { get; set; }

    /// <summary>Visual style used for focused and selected nodes and edges.</summary>
    [Parameter] public NaGraphFocusStyle FocusStyle { get; set; } = NaGraphFocusStyle.Border;

    /// <summary>Default edge type key passed in <see cref="OnEdgeCreate"/>.</summary>
    [Parameter] public string DefaultEdgeType { get; set; } = "data";

    /// <summary>Default semantic edge status token passed in <see cref="OnEdgeCreate"/>.</summary>
    [Parameter] public string DefaultEdgeStatus { get; set; } = "accent";

    /// <summary>Allows dragging new connections from floating node handles when <see cref="Editable"/> is <c>true</c>.</summary>
    [Parameter] public bool AllowConnect { get; set; } = true;

    /// <summary>Allows <c>Ctrl + drag</c> reparenting of nodes across regions when <see cref="Editable"/> is <c>true</c>.</summary>
    [Parameter] public bool AllowReparent { get; set; } = true;

    /// <summary>Allows <c>Ctrl + click</c> and <c>Shift + drag</c> multi-selection when <see cref="Editable"/> is <c>true</c>.</summary>
    [Parameter] public bool AllowMultiSelect { get; set; } = true;

    /// <summary>Allows <c>Delete</c>/<c>Backspace</c> deletion callbacks when <see cref="Editable"/> is <c>true</c>.</summary>
    [Parameter] public bool AllowDelete { get; set; } = true;

    /// <summary>Additional CSS class names applied to the host element.</summary>
    [Parameter] public string? CssClass { get; set; }

    /// <summary>Raised when a node is selected or cleared (<c>null</c>).</summary>
    [Parameter] public EventCallback<string?> OnNodeSelect { get; set; }

    /// <summary>Raised when an edge is selected or cleared (<c>null</c>).</summary>
    [Parameter] public EventCallback<string?> OnEdgeSelect { get; set; }

    /// <summary>Raised when a region Crown Pill is selected or cleared (<c>null</c>).</summary>
    [Parameter] public EventCallback<string?> OnRegionSelect { get; set; }

    /// <summary>Raised when node/edge/region selection changes.</summary>
    [Parameter] public EventCallback<NaGraphSelection> OnSelectionChange { get; set; }

    /// <summary>Raised when the focused item changes (<c>Kind</c>, <c>Id</c>).</summary>
    [Parameter] public EventCallback<(string? Kind, string? Id)> OnFocusChange { get; set; }

    /// <summary>Raised when a node is dragged to a new model position.</summary>
    [Parameter] public EventCallback<(string NodeId, double X, double Y)> OnNodeMove { get; set; }

    /// <summary>Raised when the active layout changes via the toolbar.</summary>
    [Parameter] public EventCallback<NaGraphLayoutKind> OnLayoutChange { get; set; }

    /// <summary>Raised when the user explicitly saves the layout snapshot via the toolbar or <see cref="SaveLayoutAsync"/>.</summary>
    [Parameter] public EventCallback<NaGraphLayoutSnapshot> OnLayoutSave { get; set; }

    /// <summary>Raised when a new edge wire is created between two node handles in editor mode.</summary>
    [Parameter] public EventCallback<NaGraphEdgeCreateEvent> OnEdgeCreate { get; set; }

    /// <summary>Raised when a node is moved into or out of a region via <c>Ctrl + drag</c>.</summary>
    [Parameter] public EventCallback<NaGraphNodeRegionChangeEvent> OnNodeRegionChange { get; set; }

    /// <summary>Raised when the user presses <c>Delete</c>/<c>Backspace</c> in editor mode.</summary>
    [Parameter] public EventCallback<NaGraphDeleteRequest> OnDeleteSelection { get; set; }

    /// <inheritdoc />
    protected override void OnInitialized()
    {
        _activeLayout = Layout;
        _activeRouting = EdgeRouting;
        if (RegisterHelp && Services.GetService(typeof(NaHelpRegistry)) is NaHelpRegistry registry)
        {
            _helpRegistration = registry.Register(NaGraphHelp.Default);
        }
        if (Services.GetService(typeof(NaCommandRegistry)) is NaCommandRegistry commands)
        {
            _commandRegistry = commands;
            _commandRegistration = new NaGraphCommandRegistration(this, commands);
        }
    }

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed)
        {
            return;
        }

        if (firstRender)
        {
            try
            {
                _selfRef = DotNetObjectReference.Create(this);
                _module = await JS.InvokeAsync<IJSObjectReference>("import", "./_content/NaWebUI.Graph/js/na-graph.mjs");
                if (_disposed)
                {
                    await NaJsInterop.DisposeSafeAsync(_module);
                    _module = null;
                    return;
                }

                var stageHeight = Math.Max(180, HeightPx - (ShowToolbar ? 32 : 0));
                _instance = await _module.InvokeAsync<IJSObjectReference>(
                    "mountGraphForBlazor",
                    _container,
                    new
                    {
                        title = Title,
                        nodes = Nodes,
                        edges = Edges,
                        regions = Regions,
                        layout = Layout.ToString().ToLowerInvariant(),
                        dockingMode = DockingModeToken(DockingMode),
                        edgeRouting = EdgeRouting.ToString().ToLowerInvariant(),
                        labelStyle = LabelStyle.ToString().ToLowerInvariant(),
                        storageKey = StorageKey,
                        strokeScale = StrokeScale.ToString().ToLowerInvariant(),
                        focusStyle = FocusStyle.ToString().ToLowerInvariant(),
                        editable = Editable,
                        allowConnect = AllowConnect,
                        allowReparent = AllowReparent,
                        allowMultiSelect = AllowMultiSelect,
                        allowDelete = AllowDelete,
                        defaultEdgeType = DefaultEdgeType,
                        defaultEdgeStatus = DefaultEdgeStatus,
                        height = stageHeight,
                        showToolbar = ShowToolbar,
                    },
                    _selfRef);
                _lastEditable = Editable;
                _lastFocusStyle = FocusStyle;
                _initialized = true;
            }
            catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
            {
                NaJsInterop.HandleDisconnect(ex, null, nameof(NaGraph));
            }
            catch (JSException) when (_disposed)
            {
                NaJsInterop.HandleDisconnect(new ObjectDisposedException(nameof(NaGraph)), null, nameof(NaGraph));
            }
        }
        else if (_initialized && _instance is not null)
        {
            try
            {
                await _instance.InvokeVoidAsync(
                    "setData",
                    new
                    {
                        nodes = Nodes,
                        edges = Edges,
                        regions = Regions,
                        layout = Layout.ToString().ToLowerInvariant(),
                        dockingMode = DockingModeToken(DockingMode),
                        edgeRouting = EdgeRouting.ToString().ToLowerInvariant(),
                        labelStyle = LabelStyle.ToString().ToLowerInvariant(),
                        preserveView = true,
                    });
                if (_lastFocusStyle != FocusStyle)
                {
                    _lastFocusStyle = FocusStyle;
                    await _instance.InvokeVoidAsync("setFocusStyle", FocusStyle.ToString().ToLowerInvariant());
                }
                if (_lastEditable != Editable)
                {
                    _lastEditable = Editable;
                    await _instance.InvokeVoidAsync("setEditable", Editable, new
                    {
                        allowConnect = AllowConnect,
                        allowReparent = AllowReparent,
                        allowMultiSelect = AllowMultiSelect,
                        allowDelete = AllowDelete,
                        defaultEdgeType = DefaultEdgeType,
                        defaultEdgeStatus = DefaultEdgeStatus,
                    });
                }
            }
            catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
            {
                NaJsInterop.HandleDisconnect(ex, null, nameof(NaGraph));
            }
            catch (JSException) when (_disposed)
            {
                NaJsInterop.HandleDisconnect(new ObjectDisposedException(nameof(NaGraph)), null, nameof(NaGraph));
            }
        }
    }

    /// <summary>Fits the entire graph into the visible viewport.</summary>
    public async Task FitToViewAsync()
    {
        if (_instance is null || _disposed)
        {
            return;
        }

        try
        {
            await _instance.InvokeVoidAsync("fitToView");
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(FitToViewAsync));
        }
    }

    /// <summary>Applies the specified layout algorithm.</summary>
    /// <param name="layout">Target layout strategy.</param>
    /// <param name="notify">When <c>true</c>, invokes <see cref="OnLayoutChange"/>.</param>
    public async Task SetLayoutAsync(NaGraphLayoutKind layout, bool notify = false)
    {
        _activeLayout = layout;
        _commandRegistry?.NotifyStateChanged();
        if (_instance is null || _disposed) return;
        try
        {
            await _instance.InvokeVoidAsync("setLayout", layout.ToString().ToLowerInvariant());
            if (notify && OnLayoutChange.HasDelegate) await OnLayoutChange.InvokeAsync(layout);
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(SetLayoutAsync));
        }
    }

    /// <summary>Applies the specified global edge routing style.</summary>
    /// <param name="routing">Target routing style.</param>
    public async Task SetEdgeRoutingAsync(NaGraphEdgeRouting routing)
    {
        _activeRouting = routing;
        _commandRegistry?.NotifyStateChanged();
        if (_instance is null || _disposed) return;
        try { await _instance.InvokeVoidAsync("setEdgeRouting", routing.ToString().ToLowerInvariant()); }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(SetEdgeRoutingAsync));
        }
    }

    /// <summary>Selects a node by ID and activates 1-hop neighbor isolation.</summary>
    /// <param name="nodeId">Node ID to select, or <c>null</c> to clear.</param>
    public async Task SelectNodeAsync(string? nodeId)
    {
        if (_instance is null || _disposed)
        {
            return;
        }

        try
        {
            await _instance.InvokeVoidAsync("selectNode", nodeId);
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(SelectNodeAsync));
        }
    }

    /// <summary>Explicitly saves the current node coordinates and modes to storage and returns the snapshot.</summary>
    public async Task<NaGraphLayoutSnapshot?> SaveLayoutAsync()
    {
        if (_instance is null || _disposed) return null;
        try { return await _instance.InvokeAsync<NaGraphLayoutSnapshot?>("saveLayout"); }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(SaveLayoutAsync));
            return null;
        }
    }

    /// <summary>Clears any saved layout snapshot and re-runs the active automatic layout.</summary>
    public async Task ResetSavedLayoutAsync()
    {
        if (_instance is null || _disposed) return;
        try { await _instance.InvokeVoidAsync("resetSavedLayout"); }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(ResetSavedLayoutAsync));
        }
    }

    /// <summary>Receives explicit layout save snapshots emitted from JS interop.</summary>
    /// <param name="snapshot">Saved layout snapshot.</param>
    [JSInvokable]
    public Task HandleLayoutSaveAsync(NaGraphLayoutSnapshot snapshot) =>
        _disposed || !OnLayoutSave.HasDelegate ? Task.CompletedTask : OnLayoutSave.InvokeAsync(snapshot);

    private static string DockingModeToken(NaGraphDockingMode mode) => mode switch
    {
        NaGraphDockingMode.ByType => "by-type",
        NaGraphDockingMode.Center => "center",
        NaGraphDockingMode.Ports => "ports",
        _ => "spread",
    };

    /// <summary>Returns standalone SVG markup with resolved Layer 2 theme colors.</summary>
    public async Task<string?> ExportSvgAsync()
    {
        if (_instance is null || _disposed)
        {
            return null;
        }

        try
        {
            return await _instance.InvokeAsync<string?>("exportSvg");
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(ExportSvgAsync));
            return null;
        }
    }

    /// <summary>Receives node selection notifications from JS interop.</summary>
    /// <param name="nodeId">Selected node ID, or <c>null</c> when cleared.</param>
    [JSInvokable]
    public Task HandleNodeSelectAsync(string? nodeId) =>
        _disposed || !OnNodeSelect.HasDelegate ? Task.CompletedTask : OnNodeSelect.InvokeAsync(nodeId);

    /// <summary>Receives edge selection notifications from JS interop.</summary>
    /// <param name="edgeId">Selected edge ID, or <c>null</c> when cleared.</param>
    [JSInvokable]
    public Task HandleEdgeSelectAsync(string? edgeId) =>
        _disposed || !OnEdgeSelect.HasDelegate ? Task.CompletedTask : OnEdgeSelect.InvokeAsync(edgeId);

    /// <summary>Receives region selection notifications from JS interop.</summary>
    /// <param name="regionId">Selected region ID, or <c>null</c> when cleared.</param>
    [JSInvokable]
    public Task HandleRegionSelectAsync(string? regionId) =>
        _disposed || !OnRegionSelect.HasDelegate ? Task.CompletedTask : OnRegionSelect.InvokeAsync(regionId);

    /// <summary>Receives unified selection notifications from JS interop.</summary>
    /// <param name="selection">Current selection snapshot.</param>
    [JSInvokable]
    public Task HandleSelectionChangeAsync(NaGraphSelection selection) =>
        _disposed || !OnSelectionChange.HasDelegate ? Task.CompletedTask : OnSelectionChange.InvokeAsync(selection);

    /// <summary>Receives focused item notifications from JS interop.</summary>
    /// <param name="kind">Element kind (<c>node</c>, <c>edge</c>, <c>region</c>), or <c>null</c>.</param>
    /// <param name="id">Element identifier, or <c>null</c>.</param>
    [JSInvokable]
    public Task HandleFocusChangeAsync(string? kind, string? id) =>
        _disposed || !OnFocusChange.HasDelegate ? Task.CompletedTask : OnFocusChange.InvokeAsync((kind, id));

    /// <summary>Receives node drag position updates from JS interop.</summary>
    /// <param name="nodeId">Dragged node identifier.</param>
    /// <param name="x">New X coordinate in model units.</param>
    /// <param name="y">New Y coordinate in model units.</param>
    [JSInvokable]
    public Task HandleNodeMoveAsync(string nodeId, double x, double y) =>
        _disposed || !OnNodeMove.HasDelegate ? Task.CompletedTask : OnNodeMove.InvokeAsync((nodeId, x, y));

    /// <summary>Receives new edge wire notifications from the editor plugin.</summary>
    /// <param name="ev">Edge creation payload.</param>
    [JSInvokable]
    public Task HandleEdgeCreateAsync(NaGraphEdgeCreateEvent ev) =>
        _disposed || !OnEdgeCreate.HasDelegate ? Task.CompletedTask : OnEdgeCreate.InvokeAsync(ev);

    /// <summary>Receives region reparent notifications from the editor plugin.</summary>
    /// <param name="ev">Region change payload.</param>
    [JSInvokable]
    public Task HandleNodeRegionChangeAsync(NaGraphNodeRegionChangeEvent ev) =>
        _disposed || !OnNodeRegionChange.HasDelegate ? Task.CompletedTask : OnNodeRegionChange.InvokeAsync(ev);

    /// <summary>Receives delete requests from the editor plugin.</summary>
    /// <param name="request">Selected node and edge IDs to delete.</param>
    [JSInvokable]
    public Task HandleDeleteSelectionAsync(NaGraphDeleteRequest request) =>
        _disposed || !OnDeleteSelection.HasDelegate ? Task.CompletedTask : OnDeleteSelection.InvokeAsync(request);

    /// <summary>Receives layout change notifications from the built-in toolbar.</summary>
    /// <param name="layout">Lowercase layout identifier emitted by JS.</param>
    [JSInvokable]
    public Task HandleLayoutChangeAsync(string layout)
    {
        if (_disposed || !OnLayoutChange.HasDelegate)
        {
            return Task.CompletedTask;
        }

        if (Enum.TryParse<NaGraphLayoutKind>(layout, ignoreCase: true, out var parsed))
        {
            _activeLayout = parsed;
            _commandRegistry?.NotifyStateChanged();
            return OnLayoutChange.InvokeAsync(parsed);
        }

        return Task.CompletedTask;
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        _commandRegistration?.Dispose();
        _commandRegistration = null;
        _helpRegistration?.Dispose();
        _helpRegistration = null;
        if (_instance is not null)
        {
            try
            {
                await _instance.InvokeVoidAsync("dispose");
            }
            catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
            {
                NaJsInterop.HandleDisconnect(ex, null, nameof(DisposeAsync));
            }

            await NaJsInterop.DisposeSafeAsync(_instance);
            _instance = null;
        }

        await NaJsInterop.DisposeSafeAsync(_module);
        _module = null;
        _selfRef?.Dispose();
        _selfRef = null;
    }
}
