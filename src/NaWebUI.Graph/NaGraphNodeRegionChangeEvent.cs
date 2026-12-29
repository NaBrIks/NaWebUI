namespace NaWebUI.Graph;

/// <summary>
/// Event payload emitted when a node is reparented into or out of a region via <c>Ctrl + drag</c>.
/// </summary>
/// <param name="NodeId">Moved node identifier.</param>
/// <param name="OldRegionId">Previous region identifier, or <c>null</c> if outside regions.</param>
/// <param name="NewRegionId">Destination region identifier, or <c>null</c> if detached.</param>
public sealed record NaGraphNodeRegionChangeEvent(
    string NodeId,
    string? OldRegionId,
    string? NewRegionId);
