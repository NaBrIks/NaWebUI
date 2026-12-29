namespace NaWebUI.Ribbon;

/// <summary>
/// Payload received when dropping an external catalog item onto the ribbon.
/// </summary>
/// <param name="ActionKey">Logical action key to place.</param>
/// <param name="Title">Optional display caption for the new placement.</param>
/// <param name="IconKey">Optional icon key for the new placement.</param>
/// <param name="Size">Requested initial size slot.</param>
public sealed record RibbonDropItem(
    string ActionKey,
    string? Title = null,
    string? IconKey = null,
    RibbonSize Size = RibbonSize.Medium);
