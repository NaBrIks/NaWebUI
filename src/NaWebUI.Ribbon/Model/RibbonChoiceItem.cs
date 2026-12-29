namespace NaWebUI.Ribbon;

/// <summary>
/// Option entry used by <see cref="RibbonControlKind.Select"/> and <see cref="RibbonControlKind.Choice"/> actions.
/// </summary>
/// <param name="Value">Wire value emitted on selection.</param>
/// <param name="Label">Visible option label.</param>
/// <param name="IconKey">Optional Tabler icon class or custom icon key.</param>
/// <param name="Tooltip">Optional tooltip text for this option.</param>
public sealed record RibbonChoiceItem(
    string Value,
    string Label,
    string? IconKey = null,
    string? Tooltip = null);
