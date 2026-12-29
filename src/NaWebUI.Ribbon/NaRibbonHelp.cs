using NaWebUI.Core;

namespace NaWebUI.Ribbon;

/// <summary>
/// Built-in cheat sheet descriptor shipped with <see cref="NaRibbon"/>.
/// </summary>
public static class NaRibbonHelp
{
    /// <summary>Default localized keyboard shortcuts and mouse gestures for <see cref="NaRibbon"/>.</summary>
    public static NaComponentHelp Default { get; } = new(
        "na-ribbon",
        "Лента NaRibbon",
        "NaRibbon",
        [
            new(
                "Управление",
                "Controls",
                [
                    new("Shift + F10", "Контекстное меню ленты", "Open ribbon context menu"),
                    new("Right-click", "Меню вкладки или группы", "Tab or group context menu"),
                    new("Left / Right", "Навигация между вкладками", "Navigate between tabs"),
                ]),
        ]);
}
