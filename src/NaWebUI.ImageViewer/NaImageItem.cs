namespace NaWebUI.ImageViewer;

/// <summary>
/// Immutable metadata descriptor for a single image item in <see cref="NaImageGroup"/>.
/// </summary>
/// <param name="Id">Unique item identifier within the gallery.</param>
/// <param name="Url">HTTP(S), relative, blob, or data URL pointing to the image source.</param>
/// <param name="Title">Short display title shown in captions and thumbnail cards.</param>
/// <param name="Subtitle">Optional secondary metadata line shown in tooltips.</param>
/// <param name="Width">Optional known natural image width in pixels (<c>0</c> = detect on decode).</param>
/// <param name="Height">Optional known natural image height in pixels (<c>0</c> = detect on decode).</param>
/// <param name="Timestamp">Optional capture or generation timestamp.</param>
/// <param name="Model">Optional processing model or pipeline label for dynamic grouping.</param>
/// <param name="GroupKey">Optional explicit group key used by custom grouping selectors.</param>
/// <param name="Category">Optional category or camera label for dynamic grouping.</param>
/// <param name="Status">Optional processing/review status label for dynamic grouping.</param>
/// <param name="Overlays">Optional vector ROI overlays rendered in synchronized natural pixel space.</param>
/// <param name="SupportsAlpha">Indicates whether the image typically contains transparency.</param>
/// <param name="Tags">Optional key/value metadata or filter tags.</param>
public sealed record NaImageItem(
    string Id,
    string Url,
    string? Title = null,
    string? Subtitle = null,
    int Width = 0,
    int Height = 0,
    DateTimeOffset? Timestamp = null,
    string? Model = null,
    string? GroupKey = null,
    string? Category = null,
    string? Status = null,
    IReadOnlyList<NaImageOverlayShape>? Overlays = null,
    bool SupportsAlpha = false,
    IReadOnlyList<string>? Tags = null);
