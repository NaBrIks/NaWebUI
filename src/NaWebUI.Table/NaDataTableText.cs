namespace NaWebUI.Table;

/// <summary>
/// Bilingual UI text strings used by <c>NaDataTable</c>.
/// </summary>
public sealed record NaDataTableText
{
    /// <summary>Placeholder hint shown in text filter inputs.</summary>
    public string FilterPlaceholder { get; init; } = "Фильтр";

    /// <summary>Option label representing no filter restriction in dropdown filters.</summary>
    public string AllOption { get; init; } = "Все";

    /// <summary>Accessible label and tooltip for the clear-all-filters button.</summary>
    public string ClearFilters { get; init; } = "Сбросить фильтры";

    /// <summary>Button label for resetting column order, widths, and visibility.</summary>
    public string ResetLayout { get; init; } = "Вернуть исходный вид";

    /// <summary>Accessible label and heading for the right-click column visibility menu.</summary>
    public string ColumnsMenuTitle { get; init; } = "Видимые столбцы";

    /// <summary>Accessible label for the inline create button in the first actions header.</summary>
    public string CreateLabel { get; init; } = "Добавить";

    /// <summary>State text displayed when no rows match the current filter.</summary>
    public string NoData { get; init; } = "Данных нет";

    /// <summary>State text displayed while asynchronous data loading is in progress.</summary>
    public string Loading { get; init; } = "Загрузка…";

    /// <summary>Tooltip displayed on column resize handles.</summary>
    public string ResizeHint { get; init; } = "Перетащите границу (Shift — только этот столбец). Двойной щелчок — автоширина, Shift+двойной — сброс";

    /// <summary>Default tooltip suffix describing column drag reordering and visibility menu.</summary>
    public string HeaderHint { get; init; } = "Перетащите заголовок для порядка. Правая кнопка — видимые столбцы";

    /// <summary>Default Russian UI text preset.</summary>
    public static NaDataTableText Russian { get; } = new();

    /// <summary>Default English UI text preset.</summary>
    public static NaDataTableText English { get; } = new()
    {
        FilterPlaceholder = "Filter",
        AllOption = "All",
        ClearFilters = "Clear filters",
        ResetLayout = "Reset layout",
        ColumnsMenuTitle = "Visible columns",
        CreateLabel = "Add",
        NoData = "No data",
        Loading = "Loading…",
        ResizeHint = "Drag border (Shift — this column only). Double-click — auto-fit, Shift+double-click — reset",
        HeaderHint = "Drag header to reorder. Right-click for visible columns"
    };

    /// <summary>
    /// Returns the built-in preset matching the provided language code (<c>ru</c> or <c>en</c>).
    /// </summary>
    /// <param name="language">Language code.</param>
    public static NaDataTableText ForLanguage(string? language) =>
        string.Equals(language, "en", StringComparison.OrdinalIgnoreCase) ? English : Russian;
}
