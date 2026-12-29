using System.Text.Json;
using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using NaWebUI.Core;

namespace NaWebUI.ImageViewer.Components;

/// <summary>
/// Embedded unified image viewer supporting single view, always-grouped galleries
/// (flat headerless, pinned fixed groups, or dynamic group-by switching), and
/// synchronous 2-image comparison with ExactLock and CoupledWithTrim modes.
/// </summary>
public partial class NaImageViewer : ComponentBase, IAsyncDisposable
{
    private ElementReference _containerRef;
    private IJSObjectReference? _module;
    private IJSObjectReference? _controller;
    private DotNetObjectReference<NaImageViewer>? _selfRef;
    private IDisposable? _helpRegistration;
    private bool _disposed;
    private bool _dirty;
    private string? _internalGroupBy;
    private string? _internalAId;
    private string? _internalBId;
    private NaImageCompareMode _internalCompareMode;
    private NaImageSyncMode _internalSyncMode;

    [Inject]
    private IJSRuntime Js { get; set; } = default!;

    [Inject]
    private IServiceProvider Services { get; set; } = default!;

    /// <summary>When <c>true</c>, registers <see cref="NaImageViewerHelp.Default"/> with <see cref="NaHelpRegistry"/> while mounted.</summary>
    [Parameter]
    public bool RegisterHelp { get; set; } = true;

    /// <summary>Flat list of images grouped dynamically via <see cref="NaImageGrouper"/>.</summary>
    [Parameter]
    public IReadOnlyList<NaImageItem>? Items { get; set; }

    /// <summary>Pre-grouped gallery model (takes precedence over <see cref="Items"/> when provided).</summary>
    [Parameter]
    public IReadOnlyList<NaImageGroup>? Groups { get; set; }

    /// <summary>Dynamic grouping definitions rendered in the segmented group-by switcher.</summary>
    [Parameter]
    public IReadOnlyList<NaImageGroupByDefinition>? GroupDefinitions { get; set; }

    /// <summary>Active grouping option identifier (e.g., <c>none</c>, <c>model</c>, <c>category</c>, <c>status</c>).</summary>
    [Parameter]
    public string ActiveGroupBy { get; set; } = "none";

    /// <summary>Raised when the user selects a different grouping option.</summary>
    [Parameter]
    public EventCallback<string> ActiveGroupByChanged { get; set; }

    /// <summary>When <c>true</c>, locks the grouping model and hides the group-by switcher.</summary>
    [Parameter]
    public bool GroupByLocked { get; set; }

    /// <summary>Currently selected image identifier for slot A.</summary>
    [Parameter]
    public string? SelectedAId { get; set; }

    /// <summary>Raised when slot A selection changes.</summary>
    [Parameter]
    public EventCallback<string?> SelectedAIdChanged { get; set; }

    /// <summary>Currently selected image identifier for slot B in comparison modes.</summary>
    [Parameter]
    public string? SelectedBId { get; set; }

    /// <summary>Raised when slot B selection changes.</summary>
    [Parameter]
    public EventCallback<string?> SelectedBIdChanged { get; set; }

    /// <summary>Active viewing / comparison mode.</summary>
    [Parameter]
    public NaImageCompareMode CompareMode { get; set; } = NaImageCompareMode.Single;

    /// <summary>Raised when the active viewing / comparison mode changes.</summary>
    [Parameter]
    public EventCallback<NaImageCompareMode> CompareModeChanged { get; set; }

    /// <summary>Active synchronization mode between panes A and B.</summary>
    [Parameter]
    public NaImageSyncMode SyncMode { get; set; } = NaImageSyncMode.ExactLock;

    /// <summary>Raised when the synchronization mode changes.</summary>
    [Parameter]
    public EventCallback<NaImageSyncMode> SyncModeChanged { get; set; }

    /// <summary>Initial split-wipe curtain position in percent (<c>0..100</c>).</summary>
    [Parameter]
    public double WipePercent { get; set; } = 50.0;

    /// <summary>Split-wipe orientation: <c>vertical</c> (left/right) or <c>horizontal</c> (top/bottom).</summary>
    [Parameter]
    public string WipeOrientation { get; set; } = "vertical";

    /// <summary>Overlay blend opacity (<c>0.0..1.0</c>) for <see cref="NaImageCompareMode.Overlay"/>.</summary>
    [Parameter]
    public double OverlayOpacity { get; set; } = 0.5;

    /// <summary>Controls initial visibility of the left thumbnail gallery strip.</summary>
    [Parameter]
    public bool ShowStrip { get; set; } = true;

    /// <summary>Gallery thumbnail layout mode: <c>strip</c> or <c>grid</c>.</summary>
    [Parameter]
    public string ViewMode { get; set; } = "strip";

    /// <summary>Initial thumbnail height in pixels (<c>44..220</c>).</summary>
    [Parameter]
    public int ThumbSize { get; set; } = 96;

    /// <summary>Enables checkerboard background preview for transparent PNG images.</summary>
    [Parameter]
    public bool AlphaPreview { get; set; }

    /// <summary>Enables nearest-neighbor pixelated rendering.</summary>
    [Parameter]
    public bool Pixelated { get; set; }

    /// <summary>Shows a close icon button on the right end of the toolbar.</summary>
    [Parameter]
    public bool ShowCloseButton { get; set; }

    /// <summary>Raised when the toolbar close button or Escape dismissal is triggered.</summary>
    [Parameter]
    public EventCallback OnCloseRequested { get; set; }

    /// <summary>Raised when the user nudges, pans, scales, or resets trim deltas.</summary>
    [Parameter]
    public EventCallback<NaImageTrimDelta> OnTrimBChanged { get; set; }

    /// <summary>UI language code (<c>ru</c> or <c>en</c>).</summary>
    [Parameter]
    public string Language { get; set; } = "ru";

    /// <summary>Optional localized text overrides.</summary>
    [Parameter]
    public NaImageViewerText? Texts { get; set; }

    /// <summary>Accessible region label.</summary>
    [Parameter]
    public string AriaLabel { get; set; } = "Image Viewer";

    /// <summary>Optional extra CSS class applied to the host container.</summary>
    [Parameter]
    public string? CssClass { get; set; }

    /// <summary>Optional inline CSS style applied to the host container.</summary>
    [Parameter]
    public string? Style { get; set; }

    /// <inheritdoc />
    protected override void OnParametersSet()
    {
        _internalGroupBy = ActiveGroupBy;
        _internalAId = SelectedAId;
        _internalBId = SelectedBId;
        _internalCompareMode = CompareMode;
        _internalSyncMode = SyncMode;
        _dirty = true;
    }

    /// <inheritdoc />
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed)
        {
            return;
        }

        try
        {
            if (firstRender)
            {
                _module = await Js.InvokeAsync<IJSObjectReference>(
                    "import",
                    "./_content/NaWebUI.ImageViewer/js/na-image-viewer.mjs");
                _selfRef = DotNetObjectReference.Create(this);
                _controller = await _module.InvokeAsync<IJSObjectReference>(
                    "attachBlazorImageViewer",
                    _containerRef,
                    _selfRef,
                    BuildJsOptions());
                _dirty = false;
            }
            else if (_dirty && _controller is not null)
            {
                _dirty = false;
                await _controller.InvokeVoidAsync("update", BuildJsOptions());
            }
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(NaImageViewer));
        }
        catch (JSException) when (_disposed)
        {
            NaJsInterop.HandleDisconnect(new ObjectDisposedException(nameof(NaImageViewer)), null, nameof(NaImageViewer));
        }
    }

    /// <summary>
    /// Resets per-pane trim deltas to identity (<c>1.0, 0, 0</c>).
    /// </summary>
    /// <param name="pane">Optional pane (<c>"A"</c> or <c>"B"</c>); omit to reset both.</param>
    public async Task ResetTrimAsync(string? pane = null)
    {
        if (_controller is null)
        {
            return;
        }

        try
        {
            await _controller.InvokeVoidAsync("resetTrim", pane);
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(ResetTrimAsync));
        }
    }

    /// <summary>
    /// Resets the base camera to fit/center/0° rotation.
    /// </summary>
    /// <param name="clearTrims">When <c>true</c>, also resets per-pane trim deltas.</param>
    public async Task ResetCameraAsync(bool clearTrims = false)
    {
        if (_controller is null)
        {
            return;
        }

        try
        {
            await _controller.InvokeVoidAsync("resetCamera", clearTrims);
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(ResetCameraAsync));
        }
    }

    /// <summary>
    /// Receives state change notifications from the JS viewer module.
    /// </summary>
    /// <param name="payload">Serialized viewer event payload.</param>
    [JSInvokable]
    public async Task HandleViewerEvent(JsonElement payload)
    {
        if (_disposed || payload.ValueKind != JsonValueKind.Object)
        {
            return;
        }

        var nextA = ReadString(payload, "selectedAId");
        if (!string.Equals(nextA, _internalAId, StringComparison.Ordinal))
        {
            _internalAId = nextA;
            SelectedAId = nextA;
            await SelectedAIdChanged.InvokeAsync(nextA);
        }

        var nextB = ReadString(payload, "selectedBId");
        if (!string.Equals(nextB, _internalBId, StringComparison.Ordinal))
        {
            _internalBId = nextB;
            SelectedBId = nextB;
            await SelectedBIdChanged.InvokeAsync(nextB);
        }

        var nextMode = ParseCompareMode(ReadString(payload, "compareMode"));
        if (nextMode != _internalCompareMode)
        {
            _internalCompareMode = nextMode;
            CompareMode = nextMode;
            await CompareModeChanged.InvokeAsync(nextMode);
        }

        var nextSync = ParseSyncMode(ReadString(payload, "syncMode"));
        if (nextSync != _internalSyncMode)
        {
            _internalSyncMode = nextSync;
            SyncMode = nextSync;
            await SyncModeChanged.InvokeAsync(nextSync);
        }

        var nextGroupBy = ReadString(payload, "activeGroupBy");
        if (nextGroupBy is not null && !string.Equals(nextGroupBy, _internalGroupBy, StringComparison.Ordinal))
        {
            _internalGroupBy = nextGroupBy;
            ActiveGroupBy = nextGroupBy;
            await ActiveGroupByChanged.InvokeAsync(nextGroupBy);
        }

        if (OnTrimBChanged.HasDelegate &&
            payload.TryGetProperty("trimB", out var trimBEl) &&
            trimBEl.ValueKind == JsonValueKind.Object)
        {
            var reason = ReadString(payload, "reason");
            if (reason is "trim" or "resetTrim" or "pan" or "zoom")
            {
                var dScale = trimBEl.TryGetProperty("dScale", out var ds) ? ds.GetDouble() : 1.0;
                var dx = trimBEl.TryGetProperty("dx", out var x) ? x.GetDouble() : 0.0;
                var dy = trimBEl.TryGetProperty("dy", out var y) ? y.GetDouble() : 0.0;
                await OnTrimBChanged.InvokeAsync(new NaImageTrimDelta(dScale, dx, dy));
            }
        }
    }

    /// <summary>
    /// Receives close requests triggered by the toolbar close button.
    /// </summary>
    [JSInvokable]
    public Task HandleCloseRequested() => OnCloseRequested.InvokeAsync();

    private object BuildJsOptions()
    {
        var isEnglish = string.Equals(Language, "en", StringComparison.OrdinalIgnoreCase);
        var textPack = Texts ?? (isEnglish ? NaImageViewerText.English : NaImageViewerText.Russian);
        var defs = GroupDefinitions ?? (Groups is null ? NaImageGrouper.CreateDefaultDefinitions(isEnglish) : []);
        var activeDef = defs.FirstOrDefault(d => string.Equals(d.Id, ActiveGroupBy, StringComparison.OrdinalIgnoreCase));
        var resolvedGroups = Groups ?? NaImageGrouper.GroupItems(Items, activeDef, textPack.AllLabel);

        return new
        {
            groups = resolvedGroups.Select(g => new
            {
                key = g.Key,
                label = g.Label,
                showHeader = g.ShowHeader,
                isPinned = g.IsPinned,
                isCollapsed = g.IsCollapsed,
                items = g.Items.Select(SerializeItem).ToArray()
            }).ToArray(),
            groupDefinitions = defs.Select(d => new { id = d.Id, label = d.Label }).ToArray(),
            activeGroupBy = ActiveGroupBy,
            groupByLocked = GroupByLocked,
            selectedAId = SelectedAId,
            selectedBId = SelectedBId,
            compareMode = FormatCompareMode(CompareMode),
            syncMode = FormatSyncMode(SyncMode),
            wipePercent = WipePercent,
            wipeOrientation = WipeOrientation,
            overlayOpacity = OverlayOpacity,
            showStrip = ShowStrip,
            viewMode = ViewMode,
            thumbSize = ThumbSize,
            alphaPreview = AlphaPreview,
            pixelated = Pixelated,
            showCloseButton = ShowCloseButton,
            language = isEnglish ? "en" : "ru",
            texts = new
            {
                allLabel = textPack.AllLabel,
                toggleStrip = textPack.ToggleStrip,
                prev = textPack.Prev,
                next = textPack.Next,
                zoomOut = textPack.ZoomOut,
                zoomIn = textPack.ZoomIn,
                fit = textPack.Fit,
                fitTip = textPack.FitTip,
                native = textPack.Native,
                nativeTip = textPack.NativeTip,
                rotate = textPack.Rotate,
                pixelated = textPack.Pixelated,
                alpha = textPack.Alpha,
                modeSingle = textPack.ModeSingle,
                modeSingleTip = textPack.ModeSingleTip,
                modeSideBySide = textPack.ModeSideBySide,
                modeSideBySideTip = textPack.ModeSideBySideTip,
                modeWipe = textPack.ModeWipe,
                modeWipeTip = textPack.ModeWipeTip,
                modeOverlay = textPack.ModeOverlay,
                modeOverlayTip = textPack.ModeOverlayTip,
                modeDiff = textPack.ModeDiff,
                modeDiffTip = textPack.ModeDiffTip,
                syncExact = textPack.SyncExact,
                syncExactTip = textPack.SyncExactTip,
                syncTrim = textPack.SyncTrim,
                syncTrimTip = textPack.SyncTrimTip,
                trimB = textPack.TrimB,
                trimBTip = textPack.TrimBTip,
                resetTrim = textPack.ResetTrim,
                wipeOrient = textPack.WipeOrient,
                blink = textPack.Blink,
                blinkTip = textPack.BlinkTip,
                viewStrip = textPack.ViewStrip,
                viewGrid = textPack.ViewGrid,
                thumbSize = textPack.ThumbSize,
                empty = textPack.Empty,
                close = textPack.Close,
                closeTip = textPack.CloseTip,
                splitter = textPack.Splitter,
                slotTip = textPack.SlotTip,
                wipeHandle = textPack.WipeHandle
            },
            ariaLabel = AriaLabel
        };
    }

    private static object SerializeItem(NaImageItem item) => new
    {
        id = item.Id,
        url = item.Url,
        title = item.Title,
        subtitle = item.Subtitle,
        width = item.Width,
        height = item.Height,
        timestamp = item.Timestamp,
        model = item.Model,
        groupKey = item.GroupKey,
        category = item.Category,
        status = item.Status,
        supportsAlpha = item.SupportsAlpha,
        tags = item.Tags,
        overlays = item.Overlays?.Select(s => new
        {
            id = s.Id,
            kind = s.Kind,
            x = s.X,
            y = s.Y,
            width = s.Width,
            height = s.Height,
            points = s.Points,
            label = s.Label,
            strokeColor = s.StrokeColor,
            fillColor = s.FillColor,
            strokeWidth = s.StrokeWidth,
            normalized = s.Normalized
        }).ToArray()
    };

    private static string? ReadString(JsonElement obj, string name) =>
        obj.TryGetProperty(name, out var prop) && prop.ValueKind == JsonValueKind.String
            ? prop.GetString()
            : null;

    private static string FormatCompareMode(NaImageCompareMode mode) => mode switch
    {
        NaImageCompareMode.SideBySide => "side-by-side",
        NaImageCompareMode.SplitWipe => "split-wipe",
        NaImageCompareMode.Overlay => "overlay",
        NaImageCompareMode.Diff => "diff",
        _ => "single"
    };

    private static NaImageCompareMode ParseCompareMode(string? value) => value switch
    {
        "side-by-side" => NaImageCompareMode.SideBySide,
        "split-wipe" => NaImageCompareMode.SplitWipe,
        "overlay" => NaImageCompareMode.Overlay,
        "diff" => NaImageCompareMode.Diff,
        _ => NaImageCompareMode.Single
    };

    private static string FormatSyncMode(NaImageSyncMode mode) =>
        mode == NaImageSyncMode.CoupledWithTrim ? "coupled-trim" : "exact";

    private static NaImageSyncMode ParseSyncMode(string? value) =>
        value == "coupled-trim" ? NaImageSyncMode.CoupledWithTrim : NaImageSyncMode.ExactLock;

    /// <inheritdoc />
    protected override void OnInitialized()
    {
        if (RegisterHelp && Services.GetService(typeof(NaHelpRegistry)) is NaHelpRegistry registry) _helpRegistration = registry.Register(NaImageViewerHelp.Default);
    }

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        _helpRegistration?.Dispose(); _helpRegistration = null;
        if (_controller is not null)
        {
            try
            {
                await _controller.InvokeVoidAsync("dispose");
            }
            catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
            {
                NaJsInterop.HandleDisconnect(ex, null, "dispose");
            }

            await NaJsInterop.DisposeSafeAsync(_controller);
        }

        await NaJsInterop.DisposeSafeAsync(_module);
        _selfRef?.Dispose();
    }
}
