namespace NaWebUI.Graph;

/// <summary>
/// Serializable snapshot produced when explicitly saving graph layout and visual modes.
/// </summary>
/// <param name="Version">Snapshot schema version.</param>
/// <param name="Layout">Active layout algorithm token.</param>
/// <param name="DockingMode">Active port docking strategy token.</param>
/// <param name="EdgeRouting">Active edge routing mode token.</param>
/// <param name="LabelStyle">Active edge label style token.</param>
/// <param name="Nodes">Saved node coordinates and pin flags.</param>
public sealed record NaGraphLayoutSnapshot(
    int Version,
    string Layout,
    string DockingMode,
    string EdgeRouting,
    string LabelStyle,
    IReadOnlyList<NaGraphNodePosition> Nodes);
