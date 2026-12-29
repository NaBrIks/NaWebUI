namespace NaWebUI.Ribbon;

/// <summary>
/// Named group of command placements inside a ribbon tab panel.
/// </summary>
/// <param name="Id">Unique group identifier inside the ribbon document.</param>
/// <param name="Title">Visible caption displayed under the group items.</param>
/// <param name="Items">Ordered placements contained in this group.</param>
/// <param name="TemplateId">Optional host template identifier for default-layout tracking.</param>
/// <param name="UserPinned">When <c>true</c>, prevents modifying, moving, or removing this group.</param>
public sealed record RibbonGroup(
    string Id,
    string Title,
    RibbonPlacement[] Items,
    string? TemplateId = null,
    bool UserPinned = false);
