namespace NaWebUI.Ribbon;

/// <summary>
/// Locks or unlocks a tab, group, or placement against editing moves and removals.
/// </summary>
/// <param name="Id">Identifier of the node to pin or unpin.</param>
/// <param name="Pinned">New pin state.</param>
public sealed record RibbonSetPinned(string Id, bool Pinned) : RibbonEditOperation;
