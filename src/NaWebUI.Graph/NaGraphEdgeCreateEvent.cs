namespace NaWebUI.Graph;

/// <summary>
/// Event payload emitted by the optional graph editor plugin when a new edge wire is connected between two handles.
/// </summary>
/// <param name="From">Source node identifier.</param>
/// <param name="To">Target node identifier.</param>
/// <param name="FromPort">Source port handle identifier.</param>
/// <param name="ToPort">Target port handle identifier.</param>
/// <param name="DefaultType">Configured default edge type.</param>
/// <param name="DefaultStatus">Configured default semantic edge status token.</param>
public sealed record NaGraphEdgeCreateEvent(
    string From,
    string To,
    string? FromPort = null,
    string? ToPort = null,
    string? DefaultType = null,
    string? DefaultStatus = null);
