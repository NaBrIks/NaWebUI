namespace NaWebUI.Ribbon;

/// <summary>
/// Payload describing an external item dropped onto a ribbon container.
/// </summary>
/// <param name="Item">Dropped catalog item metadata.</param>
/// <param name="ParentId">Target container identifier.</param>
/// <param name="BeforeId">Optional sibling identifier to insert before; appends when <c>null</c>.</param>
public sealed record RibbonDropRequest(
    RibbonDropItem Item,
    string ParentId,
    string? BeforeId);
