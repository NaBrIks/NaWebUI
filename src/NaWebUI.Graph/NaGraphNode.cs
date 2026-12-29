namespace NaWebUI.Graph;

/// <summary>
/// Describes a node card rendered inside <see cref="Components.NaGraph"/>.
/// </summary>
/// <param name="Id">Unique node identifier.</param>
/// <param name="Label">Primary node title.</param>
/// <param name="Subtitle">Optional compact metric or secondary text line.</param>
/// <param name="Group">Optional group name used by the grouped layout and default clustering.</param>
/// <param name="Status">Semantic status token (<c>accent</c>, <c>info</c>, <c>success</c>, <c>warning</c>, <c>danger</c>, or <c>neutral</c>).</param>
/// <param name="Width">Node card width in model pixels.</param>
/// <param name="Height">Node card height in model pixels.</param>
/// <param name="X">Optional explicit horizontal position in model coordinates.</param>
/// <param name="Y">Optional explicit vertical position in model coordinates.</param>
/// <param name="Pinned">Whether automatic layouts preserve this node's explicit coordinates.</param>
/// <param name="Docking">Optional per-node docking strategy override (<c>spread</c>, <c>by-type</c>, <c>center</c>, <c>ports</c>).</param>
/// <param name="Renderer">Optional registered custom node renderer key (default <c>card</c>, built-in <c>compact</c>).</param>
/// <param name="Shape">Optional registered node shape key (<c>rect</c>, <c>circle</c>, <c>ellipse</c>, <c>diamond</c>, <c>trapezoid</c>, <c>pill</c>).</param>
public sealed record NaGraphNode(
    string Id,
    string Label,
    string? Subtitle = null,
    string? Group = null,
    string Status = "info",
    double Width = 156,
    double Height = 46,
    double? X = null,
    double? Y = null,
    bool Pinned = false,
    string? Docking = null,
    string? Renderer = null,
    string? Shape = null);
