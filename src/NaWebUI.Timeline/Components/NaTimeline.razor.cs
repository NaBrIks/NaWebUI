using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using NaWebUI.Core;

namespace NaWebUI.Timeline.Components;

/// <summary>
/// Interactive multi-lane Canvas event timeline with segment-tree indexing, greedy sub-lane packing,
/// ruler scrubber, logarithmic histogram navigator, inter-lane links, and annotations.
/// </summary>
public partial class NaTimeline : IAsyncDisposable
{
    private ElementReference _container;
    private IJSObjectReference? _module;
    private IJSObjectReference? _instance;
    private DotNetObjectReference<NaTimeline>? _selfRef;
    private IDisposable? _helpRegistration;
    private bool _disposed;
    private bool _initialized;

    [Inject] private IServiceProvider Services { get; set; } = default!;

    /// <summary>When <c>true</c>, registers <see cref="NaTimelineHelp.Default"/> with <see cref="NaHelpRegistry"/> while mounted.</summary>
    [Parameter] public bool RegisterHelp { get; set; } = true;

    /// <summary>Optional heading displayed in the built-in toolbar.</summary>
    [Parameter] public string? Title { get; set; }

    /// <summary>Horizontal lanes displayed in order from top to bottom.</summary>
    [Parameter] public IReadOnlyList<NaTimelineLane> Lanes { get; set; } = [];

    /// <summary>Interval and point events plotted across lanes.</summary>
    [Parameter] public IReadOnlyList<NaTimelineEvent> Events { get; set; } = [];

    /// <summary>Optional directional links connecting events across lanes.</summary>
    [Parameter] public IReadOnlyList<NaTimelineLink> Links { get; set; } = [];

    /// <summary>Optional vertical line and band annotations rendered under or over events.</summary>
    [Parameter] public IReadOnlyList<NaTimelineAnnotation> Annotations { get; set; } = [];

    /// <summary>Total height of the timeline host element in CSS pixels.</summary>
    [Parameter] public int HeightPx { get; set; } = 320;

    /// <summary>Height of the bottom logarithmic histogram navigator in CSS pixels.</summary>
    [Parameter] public int NavigatorHeightPx { get; set; } = 56;

    /// <summary>Width of the left lane labels column in CSS pixels.</summary>
    [Parameter] public int LabelWidthPx { get; set; } = 128;

    /// <summary>Locale used for date and clock formatting (<c>ru</c> or <c>en</c>).</summary>
    [Parameter] public string Locale { get; set; } = "ru";

    /// <summary>IANA time zone identifier for ruler and readout formatting.</summary>
    [Parameter] public string TimeZone { get; set; } = "UTC";

    /// <summary>Maximum distance in milliseconds for snapping the inspection cursor to an event edge.</summary>
    [Parameter] public double? SnapMaxDeltaMs { get; set; }

    /// <summary>Whether to show the built-in compact toolbar with zoom/fit controls.</summary>
    [Parameter] public bool ShowToolbar { get; set; } = true;

    /// <summary>Whether to show the bottom 256-bin logarithmic histogram range navigator.</summary>
    [Parameter] public bool ShowNavigator { get; set; } = true;

    /// <summary>Additional CSS class names applied to the host element.</summary>
    [Parameter] public string? CssClass { get; set; }

    /// <summary>Raised when the user scrubs the top ruler or clicks the plot to inspect a timestamp.</summary>
    [Parameter] public EventCallback<NaTimelineInspectEventArgs> OnInspect { get; set; }

    /// <summary>Raised when the user clicks an event marker or interval bar.</summary>
    [Parameter] public EventCallback<string> OnEventSelect { get; set; }

    /// <summary>Raised when the visible time window changes via pan, zoom, or range navigator.</summary>
    [Parameter] public EventCallback<(double StartMs, double EndMs)> OnRangeChange { get; set; }

    /// <inheritdoc />
    protected override void OnInitialized()
    {
        if (RegisterHelp && Services.GetService(typeof(NaHelpRegistry)) is NaHelpRegistry registry)
        {
            _helpRegistration = registry.Register(NaTimelineHelp.Default);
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
                _module = await JS.InvokeAsync<IJSObjectReference>("import", "./_content/NaWebUI.Timeline/js/na-timeline.mjs");
                if (_disposed)
                {
                    await NaJsInterop.DisposeSafeAsync(_module);
                    _module = null;
                    return;
                }

                var stageHeight = ComputeStageHeight(HeightPx, ShowToolbar, ShowNavigator, NavigatorHeightPx);
                _instance = await _module.InvokeAsync<IJSObjectReference>(
                    "mountTimelineForBlazor",
                    _container,
                    new
                    {
                        title = Title,
                        lanes = Lanes,
                        events = Events,
                        links = Links,
                        annotations = Annotations,
                        height = stageHeight,
                        navigatorHeight = NavigatorHeightPx,
                        labelWidth = LabelWidthPx,
                        locale = Locale,
                        timeZone = TimeZone,
                        snapMaxDeltaMs = SnapMaxDeltaMs,
                        showToolbar = ShowToolbar,
                        showNavigator = ShowNavigator,
                    },
                    _selfRef);
                _initialized = true;
            }
            catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
            {
                NaJsInterop.HandleDisconnect(ex, null, nameof(NaTimeline));
            }
            catch (JSException) when (_disposed)
            {
                NaJsInterop.HandleDisconnect(new ObjectDisposedException(nameof(NaTimeline)), null, nameof(NaTimeline));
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
                        lanes = Lanes,
                        events = Events,
                        links = Links,
                        annotations = Annotations,
                        preserveRange = true,
                    });
            }
            catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
            {
                NaJsInterop.HandleDisconnect(ex, null, nameof(NaTimeline));
            }
            catch (JSException) when (_disposed)
            {
                NaJsInterop.HandleDisconnect(new ObjectDisposedException(nameof(NaTimeline)), null, nameof(NaTimeline));
            }
        }
    }

    /// <summary>Zooms the timeline viewport to fit all loaded events.</summary>
    public async Task FitAllAsync()
    {
        if (_instance is null || _disposed)
        {
            return;
        }

        try
        {
            await _instance.InvokeVoidAsync("fitAll");
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(FitAllAsync));
        }
    }

    /// <summary>Sets the visible time window in Unix epoch milliseconds.</summary>
    /// <param name="startMs">Visible range start timestamp in milliseconds.</param>
    /// <param name="endMs">Visible range end timestamp in milliseconds.</param>
    public async Task SetRangeAsync(double startMs, double endMs)
    {
        if (_instance is null || _disposed)
        {
            return;
        }

        try
        {
            await _instance.InvokeVoidAsync("setRange", startMs, endMs);
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(SetRangeAsync));
        }
    }

    /// <summary>Moves the active inspection line to the given timestamp.</summary>
    /// <param name="timestampMs">Timestamp in Unix epoch milliseconds, or <c>null</c> to clear.</param>
    public async Task SetInspectionTimeAsync(double? timestampMs)
    {
        if (_instance is null || _disposed)
        {
            return;
        }

        try
        {
            await _instance.InvokeVoidAsync("setInspectionTime", timestampMs);
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(SetInspectionTimeAsync));
        }
    }

    /// <summary>Receives throttled inspection cursor updates from JS interop.</summary>
    /// <param name="timestampMs">Inspected or snapped timestamp in milliseconds.</param>
    /// <param name="eventId">Snapped event ID, or <c>null</c>.</param>
    /// <param name="deltaMs">Offset from raw pointer time to snapped event edge.</param>
    [JSInvokable]
    public Task HandleInspectAsync(double timestampMs, string? eventId, double? deltaMs)
    {
        if (_disposed || !OnInspect.HasDelegate)
        {
            return Task.CompletedTask;
        }

        return OnInspect.InvokeAsync(new NaTimelineInspectEventArgs(timestampMs, eventId, deltaMs));
    }

    /// <summary>Receives event selection notifications from JS interop.</summary>
    /// <param name="eventId">Selected event ID.</param>
    [JSInvokable]
    public Task HandleEventSelectAsync(string eventId)
    {
        if (_disposed || !OnEventSelect.HasDelegate)
        {
            return Task.CompletedTask;
        }

        return OnEventSelect.InvokeAsync(eventId);
    }

    /// <summary>Receives visible range changes from JS interop.</summary>
    /// <param name="startMs">Visible range start timestamp in milliseconds.</param>
    /// <param name="endMs">Visible range end timestamp in milliseconds.</param>
    [JSInvokable]
    public Task HandleRangeChangeAsync(double startMs, double endMs)
    {
        if (_disposed || !OnRangeChange.HasDelegate)
        {
            return Task.CompletedTask;
        }

        return OnRangeChange.InvokeAsync((startMs, endMs));
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        _disposed = true;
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

    private static int ComputeStageHeight(int total, bool showToolbar, bool showNavigator, int navHeight) =>
        Math.Max(120, total - (showToolbar ? 32 : 0) - (showNavigator ? navHeight : 0));
}
