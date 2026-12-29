namespace NaWebUI.Ribbon;

/// <summary>
/// Inserts a new empty group into an existing tab.
/// </summary>
/// <param name="ParentId">Target tab identifier.</param>
/// <param name="Group">Group definition to add (must have no template or pre-populated items).</param>
/// <param name="BeforeId">Optional sibling group identifier to insert before; appends when <c>null</c>.</param>
public sealed record RibbonAddGroup(string ParentId, RibbonGroup Group, string? BeforeId = null) : RibbonEditOperation;
