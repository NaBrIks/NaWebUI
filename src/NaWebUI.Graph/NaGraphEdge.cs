namespace NaWebUI.Graph;

/// <summary>
/// Describes a directed or bidirectional edge between two nodes inside <see cref="Components.NaGraph"/>.
/// </summary>
/// <param name="Id">Unique edge identifier.</param>
/// <param name="From">Source node identifier.</param>
/// <param name="To">Target node identifier.</param>
/// <param name="Label">Optional compact label rendered in a pill at the edge midpoint.</param>
/// <param name="Weight">Relative visual thickness weight (default <c>1.0</c>).</param>
/// <param name="Status">Semantic status token (<c>accent</c>, <c>info</c>, <c>success</c>, <c>warning</c>, <c>danger</c>, or <c>neutral</c>).</param>
/// <param name="Bidirectional">When <c>true</c>, arrowheads are drawn at both ends.</param>
/// <param name="Routing">Optional per-edge routing override (<c>curved</c>, <c>straight</c>, <c>orthogonal</c>).</param>
/// <param name="LabelStyle">Optional per-edge label style override (<c>glass</c>, <c>solid</c>, <c>minimal</c>).</param>
/// <param name="PortGroup">Optional semantic port grouping key used by <see cref="NaGraphDockingMode.ByType"/>.</param>
/// <param name="Renderer">Optional registered custom edge renderer key (default <c>default</c>).</param>
/// <param name="Tooltip">Optional informative hover tooltip shown over the wide virtual edge hit-area.</param>
/// <param name="EdgeType">Optional domain edge type key assigned by the host or editor default.</param>
public sealed record NaGraphEdge(
    string Id,
    string From,
    string To,
    string? Label = null,
    double Weight = 1.0,
    string Status = "neutral",
    bool Bidirectional = false,
    string? Routing = null,
    string? LabelStyle = null,
    string? PortGroup = null,
    string? Renderer = null,
    string? Tooltip = null,
    string? EdgeType = null);
