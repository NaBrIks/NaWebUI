namespace NaWebUI.Ribbon;

/// <summary>
/// Moves an existing tab, group, or placement to a target container and position.
/// </summary>
/// <param name="Id">Identifier of the node to move.</param>
/// <param name="ParentId">Destination container identifier.</param>
/// <param name="BeforeId">Optional sibling identifier to insert before; appends when <c>null</c>.</param>
public sealed record RibbonMoveItem(string Id, string ParentId, string? BeforeId = null) : RibbonEditOperation;
