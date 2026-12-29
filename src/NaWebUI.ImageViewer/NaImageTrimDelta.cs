namespace NaWebUI.ImageViewer;

/// <summary>
/// Per-pane relative alignment delta applied on top of the shared base camera in
/// <see cref="NaImageSyncMode.CoupledWithTrim"/> mode.
/// </summary>
/// <param name="ScaleDelta">Multiplicative scale factor relative to the base camera scale (default <c>1.0</c>).</param>
/// <param name="OffsetX">Horizontal offset in natural image pixels (default <c>0.0</c>).</param>
/// <param name="OffsetY">Vertical offset in natural image pixels (default <c>0.0</c>).</param>
public sealed record NaImageTrimDelta(
    double ScaleDelta = 1.0,
    double OffsetX = 0.0,
    double OffsetY = 0.0)
{
    /// <summary>Identity delta representing zero offset and <c>1.0</c> relative scale.</summary>
    public static NaImageTrimDelta Zero { get; } = new(1.0, 0.0, 0.0);
}
