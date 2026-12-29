namespace NaWebUI.Ribbon;

/// <summary>
/// Inserts a new command placement into a group, leading zone, or trailing zone.
/// </summary>
/// <param name="ParentId">Target container identifier.</param>
/// <param name="Item">Placement definition to insert (must have no template identifier).</param>
/// <param name="BeforeId">Optional sibling placement identifier to insert before; appends when <c>null</c>.</param>
public sealed record RibbonAddItem(string ParentId, RibbonPlacement Item, string? BeforeId = null) : RibbonEditOperation;
