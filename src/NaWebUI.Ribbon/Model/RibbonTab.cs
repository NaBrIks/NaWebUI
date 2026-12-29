namespace NaWebUI.Ribbon;

/// <summary>
/// Top-level ribbon tab containing command groups.
/// </summary>
/// <param name="Id">Unique tab identifier inside the ribbon document.</param>
/// <param name="Title">Visible tab header text.</param>
/// <param name="Groups">Ordered command groups rendered inside the tab panel.</param>
/// <param name="ActivationKey">Optional action key invoked when the tab is selected outside edit mode.</param>
/// <param name="TemplateId">Optional host template identifier for default-layout tracking.</param>
/// <param name="UserPinned">When <c>true</c>, prevents modifying, moving, or removing this tab.</param>
/// <param name="Alignment">Optional explicit alignment along the tab strip.</param>
public sealed record RibbonTab(
    string Id,
    string Title,
    RibbonGroup[] Groups,
    string? ActivationKey = null,
    string? TemplateId = null,
    bool UserPinned = false,
    RibbonTabAlignment? Alignment = null);
