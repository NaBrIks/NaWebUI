namespace NaWebUI.Ribbon;

/// <summary>
/// Transient contextual tabs and commands contributed by an active page or module.
/// </summary>
/// <param name="OwnerId">Unique owner identifier preventing duplicate contributions.</param>
/// <param name="Tabs">Contextual tabs appended to the active view.</param>
/// <param name="Leading">Optional transient placements appended to the leading zone.</param>
/// <param name="Trailing">Optional transient placements appended to the trailing zone.</param>
public sealed record RibbonContribution(
    string OwnerId,
    RibbonTab[] Tabs,
    RibbonPlacement[]? Leading = null,
    RibbonPlacement[]? Trailing = null);
