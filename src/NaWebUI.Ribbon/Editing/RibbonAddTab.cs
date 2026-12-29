namespace NaWebUI.Ribbon;

/// <summary>
/// Inserts a new user tab into the ribbon root.
/// </summary>
/// <param name="Tab">Tab definition to add (must have no template, activation key, or pre-populated groups).</param>
/// <param name="BeforeId">Optional sibling tab identifier to insert before; appends when <c>null</c>.</param>
public sealed record RibbonAddTab(RibbonTab Tab, string? BeforeId = null) : RibbonEditOperation;
