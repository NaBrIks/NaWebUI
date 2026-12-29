namespace NaWebUI.Ribbon;

/// <summary>
/// Result returned by host storage when saving a modified <see cref="RibbonDocument"/>.
/// </summary>
/// <param name="Success">Whether the layout was persisted successfully.</param>
/// <param name="Document">Persisted document snapshot if successful.</param>
/// <param name="Revision">Optional storage revision or ETag token.</param>
/// <param name="Error">Optional error message when persistence failed.</param>
public sealed record RibbonSaveResult(
    bool Success,
    RibbonDocument? Document = null,
    string? Revision = null,
    string? Error = null);
