namespace NaWebUI.Ribbon;

/// <summary>
/// Localizable UI strings used by <c>NaRibbon</c>.
/// </summary>
public sealed record RibbonText
{
    /// <summary>Accessible name of the ribbon landmark.</summary>
    public string Ribbon { get; init; } = "Лента команд";

    /// <summary>Accessible label of the start-aligned tab list.</summary>
    public string Tabs { get; init; } = "Разделы ленты";

    /// <summary>Accessible label of the end-aligned tab list.</summary>
    public string EndTabs { get; init; } = "Разделы у правого края";

    /// <summary>Tooltip and label for adding a tab.</summary>
    public string AddTab { get; init; } = "Добавить вкладку";

    /// <summary>Tooltip and label for adding a group.</summary>
    public string AddGroup { get; init; } = "Добавить группу";

    /// <summary>Default title for newly created tabs.</summary>
    public string NewTab { get; init; } = "Новая вкладка";

    /// <summary>Default title for newly created groups.</summary>
    public string NewGroup { get; init; } = "Новая группа";

    /// <summary>Label for the placement edit dialog and context command.</summary>
    public string EditPlacement { get; init; } = "Настройка элемента ленты";

    /// <summary>Field caption for renaming a node.</summary>
    public string Label { get; init; } = "Подпись";

    /// <summary>Group caption for placement size controls.</summary>
    public string Size { get; init; } = "Размер";

    /// <summary>Small item size caption.</summary>
    public string Small { get; init; } = "Малый";

    /// <summary>Medium item size caption.</summary>
    public string Medium { get; init; } = "Средний";

    /// <summary>Large item size caption.</summary>
    public string Large { get; init; } = "Крупный";

    /// <summary>Action label for pinning a node.</summary>
    public string Pin { get; init; } = "Закрепить позицию";

    /// <summary>Action label for unpinning a node.</summary>
    public string Unpin { get; init; } = "Освободить позицию";

    /// <summary>Action label for moving a node earlier.</summary>
    public string Earlier { get; init; } = "Раньше";

    /// <summary>Action label for moving a node later.</summary>
    public string Later { get; init; } = "Позже";

    /// <summary>Action label for aligning a tab to the start edge.</summary>
    public string AlignStart { get; init; } = "Вкладка слева";

    /// <summary>Action label for aligning a tab to the end edge.</summary>
    public string AlignEnd { get; init; } = "Вкладка справа";

    /// <summary>Action label for resetting tab alignment to default.</summary>
    public string AlignDefault { get; init; } = "Выравнивание по умолчанию";

    /// <summary>Caption for destination group list.</summary>
    public string Destination { get; init; } = "Группа назначения";

    /// <summary>Action label for moving a placement.</summary>
    public string Move { get; init; } = "Переместить";

    /// <summary>Action label for copying a placement.</summary>
    public string Copy { get; init; } = "Копировать";

    /// <summary>Action label for removing a node.</summary>
    public string Remove { get; init; } = "Удалить";

    /// <summary>Action label for closing the edit dialog.</summary>
    public string Close { get; init; } = "Закрыть";

    /// <summary>Tooltip and label for the error disclosure button.</summary>
    public string OperationDetails { get; init; } = "Подробности операции";
}
