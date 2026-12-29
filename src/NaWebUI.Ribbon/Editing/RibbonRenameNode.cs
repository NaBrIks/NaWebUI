namespace NaWebUI.Ribbon;

/// <summary>
/// Updates the title or title override of a tab, group, or placement.
/// </summary>
/// <param name="Id">Identifier of the node to rename.</param>
/// <param name="Title">New caption, or <c>null</c> to clear a placement title override.</param>
public sealed record RibbonRenameNode(string Id, string? Title) : RibbonEditOperation;
