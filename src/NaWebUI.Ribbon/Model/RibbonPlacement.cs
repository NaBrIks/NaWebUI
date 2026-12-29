namespace NaWebUI.Ribbon;

/// <summary>
/// Places an action inside a ribbon group, leading zone, or trailing zone.
/// </summary>
/// <param name="Id">Unique node identifier inside the ribbon document.</param>
/// <param name="ActionKey">Logical action identifier resolved via <see cref="RibbonView.Actions"/>.</param>
/// <param name="TitleOverride">Optional custom caption overriding <see cref="ActionDescription.Title"/>.</param>
/// <param name="IconOverride">Optional custom icon key overriding <see cref="ActionDescription.IconKey"/>.</param>
/// <param name="Size">Slot size inside the group layout.</param>
/// <param name="UserPinned">When <c>true</c>, locks this placement against moves or removal during editing.</param>
/// <param name="TemplateId">Optional host template identifier for default-layout tracking.</param>
/// <param name="ShowLabel">When <c>false</c>, renders an icon-only button while retaining <c>aria-label</c> and tooltip.</param>
/// <param name="StartNewColumn">When <c>true</c>, forces this item to begin at row 1 of a new column inside a 3-row group.</param>
public sealed record RibbonPlacement(
    string Id,
    string ActionKey,
    string? TitleOverride = null,
    string? IconOverride = null,
    RibbonSize Size = RibbonSize.Medium,
    bool UserPinned = false,
    string? TemplateId = null,
    bool ShowLabel = true,
    bool StartNewColumn = false);
