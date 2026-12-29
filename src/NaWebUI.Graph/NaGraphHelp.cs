using NaWebUI.Core;

namespace NaWebUI.Graph;

/// <summary>
/// Built-in cheat sheet descriptor shipped with <c>NaGraph</c>.
/// </summary>
public static class NaGraphHelp
{
    /// <summary>Default localized keyboard shortcuts and mouse gestures for <c>NaGraph</c>.</summary>
    public static NaComponentHelp Default { get; } = new(
        "na-graph",
        "Граф NaGraph",
        "NaGraph Topology",
        [
            new(
                "Жесты мыши",
                "Mouse gestures",
                [
                    new("Drag node", "Переместить и закрепить узел", "Drag and pin node"),
                    new("Drag pill", "Сдвиг всего региона Chaikin", "Drag entire Chaikin region"),
                    new("Wheel", "Масштабирование холста", "Zoom SVG canvas"),
                    new("Click node / edge", "Фокус и выделение элемента", "Focus and select element"),
                    new("Click canvas", "Сбросить выделение", "Clear active selection"),
                ]),
            new(
                "Режим редактора",
                "Editor mode",
                [
                    new("Drag handle", "Протянуть новую связь между узлами", "Draft new connection between nodes"),
                    new("Ctrl + drag", "Перенести узел в / из региона", "Reparent node into / out of region"),
                    new("Ctrl + click", "Мультивыделение узлов и связей", "Multi-select nodes and edges"),
                    new("Shift + drag", "Рамка выделения на холсте", "Marquee box selection on canvas"),
                    new("Delete / Esc", "Удалить выделение / отменить жест", "Delete selection / cancel gesture"),
                ]),
        ]);
}
