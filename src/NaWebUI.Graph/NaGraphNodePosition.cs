namespace NaWebUI.Graph;

/// <summary>
/// Persisted position and pin state for a single graph node.
/// </summary>
/// <param name="Id">Node identifier.</param>
/// <param name="X">Horizontal position in model coordinates.</param>
/// <param name="Y">Vertical position in model coordinates.</param>
/// <param name="Pinned">Whether automatic layouts preserve this position.</param>
public sealed record NaGraphNodePosition(
    string Id,
    double X,
    double Y,
    bool Pinned = true);
