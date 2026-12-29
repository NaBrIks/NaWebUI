namespace NaWebUI.Ribbon;

/// <summary>
/// Runtime state and metadata describing a ribbon command or control.
/// </summary>
/// <param name="ActionKey">Unique logical action key.</param>
/// <param name="Title">Default display caption.</param>
/// <param name="IconKey">Optional Tabler icon name/class or custom icon URL key.</param>
/// <param name="Tooltip">Optional tooltip description shown via <c>data-tooltip</c>.</param>
/// <param name="Kind">Control kind to render.</param>
/// <param name="Visible">When <c>false</c>, hides all placements bound to this action.</param>
/// <param name="Enabled">When <c>false</c>, disables interaction.</param>
/// <param name="Checked">Pressed/active state for toggle or navigation items.</param>
/// <param name="Busy">Indicates an in-flight asynchronous operation.</param>
/// <param name="CanPlace">Allows copying placements of this action in edit mode.</param>
/// <param name="Value">Current value for input, select, and choice controls.</param>
/// <param name="Navigation">Optional safe navigation target for link rendering.</param>
/// <param name="AllowInEdit">When <c>true</c>, remains interactive while ribbon edit mode is active.</param>
/// <param name="ShowLabel">When <c>false</c>, hides the visible text label while keeping accessibility metadata.</param>
/// <param name="Choices">Selectable options for <see cref="RibbonControlKind.Select"/> and <see cref="RibbonControlKind.Choice"/>.</param>
/// <param name="Min">Optional minimum numeric constraint for <see cref="RibbonControlKind.NumberInput"/>.</param>
/// <param name="Max">Optional maximum numeric constraint for <see cref="RibbonControlKind.NumberInput"/>.</param>
/// <param name="Step">Optional step increment for <see cref="RibbonControlKind.NumberInput"/>.</param>
public sealed record ActionDescription(
    string ActionKey,
    string Title,
    string? IconKey = null,
    string? Tooltip = null,
    RibbonControlKind Kind = RibbonControlKind.Button,
    bool Visible = true,
    bool Enabled = true,
    bool Checked = false,
    bool Busy = false,
    bool CanPlace = false,
    string? Value = null,
    NavigationTarget? Navigation = null,
    bool AllowInEdit = false,
    bool ShowLabel = true,
    IReadOnlyList<RibbonChoiceItem>? Choices = null,
    double? Min = null,
    double? Max = null,
    double? Step = null);
