using Microsoft.AspNetCore.Components;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.JSInterop;
using NaWebUI.Core;

namespace NaWebUI.Guide.Components;

/// <summary>
/// Interactive explanatory help guide rendered with two layers: HTML/CSS Grid cards and a
/// <c>ResizeObserver</c>-driven SVG overlay with marching-ants flow animations and a fixed right inspector.
/// </summary>
public partial class NaGuide : IAsyncDisposable
{
    private ElementReference _container;
    private IJSObjectReference? _module;
    private IJSObjectReference? _instance;
    private DotNetObjectReference<NaGuide>? _selfRef;
    private IDisposable? _helpRegistration;
    private NaUiText? _uiText;
    private bool _disposed;
    private bool _initialized;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>Declarative guide topology, views, slices, and playback flows.</summary>
    [Parameter, EditorRequired] public required NaGuideDocument Document { get; set; }

    /// <summary>Total height of the guide host element in CSS pixels.</summary>
    [Parameter] public int HeightPx { get; set; } = 600;

    /// <summary>When <c>true</c>, validates <see cref="Document"/> before mounting and updating.</summary>
    [Parameter] public bool ValidateDocument { get; set; } = true;

    /// <summary>When <c>true</c>, registers <see cref="NaGuideHelp.Default"/> with <see cref="NaHelpRegistry"/> while mounted.</summary>
    [Parameter] public bool RegisterHelp { get; set; } = true;

    /// <summary>Optional initial active view identifier.</summary>
    [Parameter] public string? InitialViewId { get; set; }

    /// <summary>Optional initial active slice identifier.</summary>
    [Parameter] public string? InitialSliceId { get; set; }

    /// <summary>Optional initial selected node identifier.</summary>
    [Parameter] public string? InitialNodeId { get; set; }

    /// <summary>Starts with the right description inspector collapsed when <c>true</c>.</summary>
    [Parameter] public bool InspectorCollapsed { get; set; }

    /// <summary>Optional localized label override for the flow replay button (defaults to <c>na.guide.replay</c>).</summary>
    [Parameter] public string? ReplayLabel { get; set; }

    /// <summary>Optional localized heading override for the inspector impact callout (defaults to <c>na.guide.impactTitle</c>).</summary>
    [Parameter] public string? ImpactTitle { get; set; }

    /// <summary>Optional localized heading override for the optional technical notes block (defaults to <c>na.guide.devTitle</c>).</summary>
    [Parameter] public string? DeveloperTitle { get; set; }

    /// <summary>Additional CSS classes applied to the host element.</summary>
    [Parameter] public string? CssClass { get; set; }

    /// <summary>Raised when a node card is selected.</summary>
    [Parameter] public EventCallback<string> OnNodeSelect { get; set; }

    /// <summary>Raised when the active view mode changes.</summary>
    [Parameter] public EventCallback<string> OnViewChange { get; set; }

    /// <summary>Raised when the active filter slice changes.</summary>
    [Parameter] public EventCallback<string?> OnSliceChange { get; set; }

    /// <summary>Raised when an inspector action link is clicked.</summary>
    [Parameter] public EventCallback<NaGuideActionEvent> OnActionClick { get; set; }

    /// <inheritdoc />
    protected override void OnInitialized()
    {
        _uiText = Services.GetService<NaUiText>();
        if (_uiText is not null)
        {
            _uiText.Changed += OnLanguageChanged;
        }

        if (RegisterHelp)
        {
            var registry = Services.GetService<NaHelpRegistry>();
            _helpRegistration = registry?.Register(NaGuideHelp.Default);
        }
    }

    private void OnLanguageChanged() => _ = InvokeAsync(StateHasChanged);

    private string ResolveLabel(string key, string fallback) =>
        _uiText is null ? fallback : _uiText.Resolve(key, fallback);

    private object BuildLabels() => new
    {
        replay = ReplayLabel ?? ResolveLabel("na.guide.replay", "Play path"),
        replayTip = ResolveLabel("na.guide.replayTip", "Replay flow highlight and edge animation"),
        impactTitle = ImpactTitle ?? ResolveLabel("na.guide.impactTitle", "What happens on the diagram"),
        devTitle = DeveloperTitle ?? ResolveLabel("na.guide.devTitle", "For developers and admins"),
        fit = ResolveLabel("na.guide.fit", "Fit"),
        fitTip = ResolveLabel("na.guide.fitTip", "Fit entire diagram into viewport"),
        zoomIn = ResolveLabel("na.guide.zoomIn", "Zoom in"),
        zoomOut = ResolveLabel("na.guide.zoomOut", "Zoom out"),
        zoomReset = ResolveLabel("na.guide.zoomReset", "Reset zoom to 100%"),
        collapseInspector = ResolveLabel("na.guide.collapseInspector", "Collapse description panel"),
        expandInspector = ResolveLabel("na.guide.expandInspector", "Expand description panel"),
        viewsAria = ResolveLabel("na.guide.viewsAria", "Diagram mode"),
        slicesAria = ResolveLabel("na.guide.slicesAria", "Diagram slice"),
        inspectorAria = ResolveLabel("na.guide.inspectorAria", "Node inspector"),
        emptyHint = ResolveLabel("na.guide.emptyHint", "Select any card to inspect details and highlight its path."),
    };

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed)
        {
            return;
        }

        if (ValidateDocument)
        {
            NaGuideValidator.ThrowIfInvalid(Document);
        }

        try
        {
            if (firstRender)
            {
                _selfRef = DotNetObjectReference.Create(this);
                _module = await JS.InvokeAsync<IJSObjectReference>("import", "./_content/NaWebUI.Guide/js/na-guide.mjs");
                var options = new
                {
                    initialViewId = InitialViewId,
                    initialSliceId = InitialSliceId,
                    initialNodeId = InitialNodeId,
                    inspectorCollapsed = InspectorCollapsed,
                    labels = BuildLabels(),
                    dotNetRef = _selfRef,
                };
                _instance = await _module.InvokeAsync<IJSObjectReference>("mountGuide", _container, Document, options);
                _initialized = true;
            }
            else if (_initialized && _instance is not null)
            {
                await _instance.InvokeVoidAsync("update", Document, new { refit = false, labels = BuildLabels() });
            }
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(NaGuide));
        }
    }

    /// <summary>Plays the flow animation for the specified flow or node identifier.</summary>
    public async Task PlayFlowAsync(string? id = null)
    {
        if (_instance is null || _disposed)
        {
            return;
        }

        try
        {
            await _instance.InvokeVoidAsync("playFlow", id);
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(PlayFlowAsync));
        }
    }

    /// <summary>Fits the guide stage inside the visible viewport.</summary>
    public async Task FitAsync()
    {
        if (_instance is null || _disposed)
        {
            return;
        }

        try
        {
            await _instance.InvokeVoidAsync("fit");
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(FitAsync));
        }
    }

    /// <summary>Invoked from JS interop when a node is selected.</summary>
    [JSInvokable]
    public Task HandleNodeSelect(string nodeId) => OnNodeSelect.InvokeAsync(nodeId);

    /// <summary>Invoked from JS interop when the view mode changes.</summary>
    [JSInvokable]
    public Task HandleViewChange(string viewId) => OnViewChange.InvokeAsync(viewId);

    /// <summary>Invoked from JS interop when the active slice changes.</summary>
    [JSInvokable]
    public Task HandleSliceChange(string? sliceId) => OnSliceChange.InvokeAsync(sliceId);

    /// <summary>Invoked from JS interop when an inspector action link is clicked.</summary>
    [JSInvokable]
    public Task HandleActionClick(NaGuideActionEvent action) => OnActionClick.InvokeAsync(action);

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        if (_uiText is not null)
        {
            _uiText.Changed -= OnLanguageChanged;
            _uiText = null;
        }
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
