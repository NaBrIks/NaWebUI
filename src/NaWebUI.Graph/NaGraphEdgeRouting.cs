namespace NaWebUI.Graph;

/// <summary>
/// Controls the geometric path routing style of graph edges.
/// </summary>
public enum NaGraphEdgeRouting
{
    /// <summary>Smooth cubic Bezier curves with port normals and obstacle avoidance.</summary>
    Curved,

    /// <summary>Direct straight segments between assigned port anchors.</summary>
    Straight,

    /// <summary>Orthogonal right-angle polyline routed through the mid-corridor.</summary>
    Orthogonal,
}
