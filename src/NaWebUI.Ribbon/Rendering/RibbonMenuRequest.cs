namespace NaWebUI.Ribbon;

/// <summary>
/// Context menu request delegated to the hosting shell.
/// </summary>
/// <param name="Id">Ribbon node identifier that triggered the menu.</param>
/// <param name="X">Viewport X coordinate.</param>
/// <param name="Y">Viewport Y coordinate.</param>
/// <param name="Commands">Suggested ribbon edit commands to include.</param>
public sealed record RibbonMenuRequest(
    string Id,
    double X,
    double Y,
    IReadOnlyList<RibbonMenuCommand> Commands);
