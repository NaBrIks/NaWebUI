using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using NaWebUI.Core;

namespace NaWebUI.ImageViewer.Components;

/// <summary>
/// Full-screen modal <c>&lt;dialog&gt;</c> lightbox wrapping <see cref="NaImageViewer"/>.
/// Supports Escape dismissal, all 5 comparison modes, ExactLock / CoupledWithTrim sync, and always-grouped galleries.
/// </summary>
public partial class NaImageViewerDialog : ComponentBase, IAsyncDisposable
{
    private ElementReference _dialogRef;
    private IJSObjectReference? _module;
    private bool _isOpen;
    private bool _pendingShow;
    private bool _disposed;

    [Inject]
    private IJSRuntime Js { get; set; } = default!;

    /// <summary>Flat list of images grouped dynamically via <see cref="NaImageGrouper"/>.</summary>
    [Parameter]
    public IReadOnlyList<NaImageItem>? Items { get; set; }

    /// <summary>Pre-grouped gallery model (takes precedence over <see cref="Items"/> when provided).</summary>
    [Parameter]
    public IReadOnlyList<NaImageGroup>? Groups { get; set; }

    /// <summary>Dynamic grouping definitions rendered in the segmented group-by switcher.</summary>
    [Parameter]
    public IReadOnlyList<NaImageGroupByDefinition>? GroupDefinitions { get; set; }

    /// <summary>Active grouping option identifier.</summary>
    [Parameter]
    public string ActiveGroupBy { get; set; } = "none";

    /// <summary>Raised when the user selects a different grouping option.</summary>
    [Parameter]
    public EventCallback<string> ActiveGroupByChanged { get; set; }

    /// <summary>When <c>true</c>, locks the grouping model and hides the switcher.</summary>
    [Parameter]
    public bool GroupByLocked { get; set; }

    /// <summary>Currently selected image identifier for slot A.</summary>
    [Parameter]
    public string? SelectedAId { get; set; }

    /// <summary>Raised when slot A selection changes.</summary>
    [Parameter]
    public EventCallback<string?> SelectedAIdChanged { get; set; }

    /// <summary>Currently selected image identifier for slot B.</summary>
    [Parameter]
    public string? SelectedBId { get; set; }

    /// <summary>Raised when slot B selection changes.</summary>
    [Parameter]
    public EventCallback<string?> SelectedBIdChanged { get; set; }

    /// <summary>Active viewing / comparison mode.</summary>
    [Parameter]
    public NaImageCompareMode CompareMode { get; set; } = NaImageCompareMode.Single;

    /// <summary>Raised when the comparison mode changes.</summary>
    [Parameter]
    public EventCallback<NaImageCompareMode> CompareModeChanged { get; set; }

    /// <summary>Active synchronization mode between panes A and B.</summary>
    [Parameter]
    public NaImageSyncMode SyncMode { get; set; } = NaImageSyncMode.ExactLock;

    /// <summary>Raised when the synchronization mode changes.</summary>
    [Parameter]
    public EventCallback<NaImageSyncMode> SyncModeChanged { get; set; }

    /// <summary>Initial split-wipe curtain position (<c>0..100</c>).</summary>
    [Parameter]
    public double WipePercent { get; set; } = 50.0;

    /// <summary>Split-wipe orientation: <c>vertical</c> or <c>horizontal</c>.</summary>
    [Parameter]
    public string WipeOrientation { get; set; } = "vertical";

    /// <summary>Overlay blend opacity (<c>0.0..1.0</c>).</summary>
    [Parameter]
    public double OverlayOpacity { get; set; } = 0.5;

    /// <summary>Controls visibility of the thumbnail gallery strip.</summary>
    [Parameter]
    public bool ShowStrip { get; set; } = true;

    /// <summary>Gallery layout mode: <c>strip</c> or <c>grid</c>.</summary>
    [Parameter]
    public string ViewMode { get; set; } = "strip";

    /// <summary>Initial thumbnail height in pixels.</summary>
    [Parameter]
    public int ThumbSize { get; set; } = 96;

    /// <summary>Enables checkerboard background preview for transparent images.</summary>
    [Parameter]
    public bool AlphaPreview { get; set; }

    /// <summary>Enables nearest-neighbor pixelated rendering.</summary>
    [Parameter]
    public bool Pixelated { get; set; }

    /// <summary>UI language code (<c>ru</c> or <c>en</c>).</summary>
    [Parameter]
    public string Language { get; set; } = "ru";

    /// <summary>Optional localized text overrides.</summary>
    [Parameter]
    public NaImageViewerText? Texts { get; set; }

    /// <summary>Accessible modal dialog label.</summary>
    [Parameter]
    public string AriaLabel { get; set; } = "Image Viewer";

    /// <summary>Raised when the dialog closes.</summary>
    [Parameter]
    public EventCallback OnClosed { get; set; }

    /// <summary>Raised when the user nudges, pans, scales, or resets trim deltas.</summary>
    [Parameter]
    public EventCallback<NaImageTrimDelta> OnTrimBChanged { get; set; }

    /// <summary>Indicates whether the modal dialog is currently open.</summary>
    public bool IsOpen => _isOpen;

    /// <summary>
    /// Opens the modal viewer dialog, optionally selecting initial A/B items and compare mode.
    /// </summary>
    /// <param name="selectedAId">Optional image ID to display in slot A.</param>
    /// <param name="selectedBId">Optional image ID to display in slot B.</param>
    /// <param name="compareMode">Optional initial comparison mode.</param>
    public async Task OpenAsync(
        string? selectedAId = null,
        string? selectedBId = null,
        NaImageCompareMode? compareMode = null)
    {
        if (_disposed)
        {
            return;
        }

        if (selectedAId is not null)
        {
            SelectedAId = selectedAId;
        }

        if (selectedBId is not null)
        {
            SelectedBId = selectedBId;
        }

        if (compareMode.HasValue)
        {
            CompareMode = compareMode.Value;
        }

        _isOpen = true;
        _pendingShow = true;
        StateHasChanged();
        await Task.Yield();
    }

    /// <summary>
    /// Closes the modal viewer dialog and releases active viewer resources.
    /// </summary>
    public async Task CloseAsync()
    {
        if (!_isOpen)
        {
            return;
        }

        _isOpen = false;
        _pendingShow = false;
        try
        {
            if (_module is not null)
            {
                await _module.InvokeVoidAsync("closeViewerDialog", _dialogRef);
            }
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(CloseAsync));
        }

        StateHasChanged();
        await OnClosed.InvokeAsync();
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
            if (_pendingShow && _isOpen)
            {
                _pendingShow = false;
                _module ??= await Js.InvokeAsync<IJSObjectReference>(
                    "import",
                    "./_content/NaWebUI.ImageViewer/js/na-image-viewer.mjs");
                await _module.InvokeVoidAsync("showViewerDialog", _dialogRef);
            }
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(NaImageViewerDialog));
        }
    }

    private Task HandleDialogCancelAsync() => CloseAsync();

    /// <inheritdoc />
    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        await NaJsInterop.DisposeSafeAsync(_module);
    }
}
