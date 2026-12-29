namespace NaWebUI.Ribbon;

/// <summary>
/// Duplicates an existing placement into a destination container under a new identifier.
/// </summary>
/// <param name="Id">Source placement identifier.</param>
/// <param name="NewId">Unique identifier assigned to the copied placement.</param>
/// <param name="ParentId">Destination container identifier.</param>
/// <param name="BeforeId">Optional sibling identifier to insert before; appends when <c>null</c>.</param>
public sealed record RibbonCopyItem(string Id, string NewId, string ParentId, string? BeforeId = null) : RibbonEditOperation;
