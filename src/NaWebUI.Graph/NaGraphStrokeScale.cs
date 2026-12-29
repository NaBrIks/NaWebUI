namespace NaWebUI.Graph;

/// <summary>
/// Controls how SVG stroke widths respond to viewport zoom changes inside <see cref="Components.NaGraph"/>.
/// </summary>
public enum NaGraphStrokeScale
{
    /// <summary>Sub-linear scaling (<c>1 / sqrt(zoom)</c>) balancing clarity and perspective.</summary>
    Soft,

    /// <summary>Constant screen-pixel width regardless of zoom (<c>1 / zoom</c>).</summary>
    Fixed,

    /// <summary>Stroke widths scale proportionally with model zoom (<c>1</c>).</summary>
    Zoom,
}
