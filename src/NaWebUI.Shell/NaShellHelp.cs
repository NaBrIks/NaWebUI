using NaWebUI.Core;

namespace NaWebUI.Shell;

/// <summary>
/// Built-in cheat sheet descriptor shipped with <c>NaAppShell</c>.
/// </summary>
public static class NaShellHelp
{
    /// <summary>Default localized keyboard shortcuts and navigation tips for <c>NaAppShell</c>.</summary>
    public static NaComponentHelp Default { get; } = new(
        "na-shell",
        "Оболочка NaAppShell",
        "NaAppShell",
        [
            new(
                "Навигация",
                "Navigation",
                [
                    new("Classic / Ribbon", "Переключение режима оболочки", "Switch Classic or Ribbon mode"),
                    new("Footer slot", "Журнал событий в диалоге", "On-demand event log dialog"),
                    new("Esc", "Закрыть модальный dialog", "Dismiss modal dialog"),
                ]),
        ]);
}
