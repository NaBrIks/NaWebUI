namespace NaWebUI.Ribbon;

/// <summary>
/// Removes a tab, group, or placement from the ribbon document.
/// </summary>
/// <param name="Id">Identifier of the node to remove.</param>
public sealed record RibbonRemoveNode(string Id) : RibbonEditOperation;
