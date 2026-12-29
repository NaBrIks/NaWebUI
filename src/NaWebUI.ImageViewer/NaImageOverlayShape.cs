namespace NaWebUI.ImageViewer;

/// <summary>
/// Vector overlay primitive rendered inside the synchronized SVG layer matching natural image coordinates.
/// </summary>
/// <param name="Id">Optional unique identifier for the overlay shape.</param>
/// <param name="Kind">Shape type: <c>rect</c>, <c>polygon</c>, <c>line</c>, or <c>label</c>.</param>
/// <param name="X">Left/anchor X coordinate in pixels (or <c>0..1</c> when <paramref name="Normalized"/> is <c>true</c>).</param>
/// <param name="Y">Top/anchor Y coordinate in pixels (or <c>0..1</c> when <paramref name="Normalized"/> is <c>true</c>).</param>
/// <param name="Width">Rectangle width (used when <paramref name="Kind"/> is <c>rect</c>).</param>
/// <param name="Height">Rectangle height (used when <paramref name="Kind"/> is <c>rect</c>).</param>
/// <param name="Points">Optional vertex list (<c>[x, y]</c>) used by <c>polygon</c> and <c>line</c>.</param>
/// <param name="Label">Optional text label displayed near the shape or standalone for <c>label</c>.</param>
/// <param name="StrokeColor">CSS stroke/text color (defaults to <c>var(--na-accent)</c>).</param>
/// <param name="FillColor">CSS fill color (defaults to <c>none</c>).</param>
/// <param name="StrokeWidth">Non-scaling stroke width in screen pixels.</param>
/// <param name="Normalized">When <c>true</c>, coordinates are interpreted in normalized <c>0..1</c> image space.</param>
public sealed record NaImageOverlayShape(
    string? Id = null,
    string Kind = "rect",
    double X = 0,
    double Y = 0,
    double Width = 0,
    double Height = 0,
    IReadOnlyList<double[]>? Points = null,
    string? Label = null,
    string? StrokeColor = null,
    string? FillColor = null,
    double StrokeWidth = 2.0,
    bool Normalized = false);
