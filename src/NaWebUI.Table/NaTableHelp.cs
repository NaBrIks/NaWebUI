using NaWebUI.Core;

namespace NaWebUI.Table;

/// <summary>
/// Built-in cheat sheet descriptor shipped with <see cref="NaDataTable{TItem}"/>.
/// </summary>
public static class NaTableHelp
{
    /// <summary>Default localized keyboard shortcuts and mouse gestures for <see cref="NaDataTable{TItem}"/>.</summary>
    public static NaComponentHelp Default { get; } = new(
        "na-table",
        "Таблица NaDataTable",
        "NaDataTable Grid",
        [
            new(
                "Жесты мыши",
                "Mouse gestures",
                [
                    new("Drag border", "Соседняя пара столбцов", "Resize adjacent column pair"),
                    new("Shift + border", "Только левый столбец", "Resize left column only"),
                    new("DblClick border", "Автоширина по содержимому", "Auto-fit column to content"),
                    new("Shift + DblClick", "Сброс ширины столбца", "Reset manual column width"),
                    new("Drag header", "Перестановка столбцов", "Reorder columns"),
                    new("Right-click th", "Меню видимых столбцов", "Column visibility menu"),
                ]),
            new(
                "Фильтры и клавиши",
                "Filters & keyboard",
                [
                    new(">30 / 10..50", "Числовые операторы и диапазоны", "Numeric operators and ranges"),
                    new("00:10:00..01:00:00", "Диапазон длительности", "Duration range filter"),
                    new("Enter", "Открыть карточку строки", "Open focused row details"),
                ]),
        ]);
}
