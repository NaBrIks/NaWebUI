namespace NaWebUI.Ribbon;

/// <summary>
/// Command entry proposed by the ribbon for a host-provided context menu.
/// </summary>
/// <param name="Id">Command identifier.</param>
/// <param name="Text">Localized caption.</param>
/// <param name="Icon">Tabler icon identifier.</param>
/// <param name="Execute">Async callback executed when the user chooses the command.</param>
/// <param name="Enabled">Whether the command is currently enabled.</param>
/// <param name="Checked">Optional checked state for radio or toggle menu items.</param>
public sealed record RibbonMenuCommand(
    string Id,
    string Text,
    string Icon,
    Func<Task> Execute,
    bool Enabled = true,
    bool? Checked = null);
