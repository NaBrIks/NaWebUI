namespace NaWebUI.Table;

/// <summary>
/// Non-generic metadata and layout descriptor for a table column.
/// </summary>
/// <param name="Key">Stable identifier used for layout persistence and column reordering.</param>
/// <param name="Title">Header display title.</param>
/// <param name="Kind">Semantic data kind driving formatting, alignment, and filtering.</param>
/// <param name="Width">Optional CSS width specification (for example <c>96px</c>).</param>
/// <param name="MinWidth">Optional minimum width in pixels.</param>
/// <param name="MaxWidth">Optional maximum width in pixels.</param>
/// <param name="Sortable">Whether clicking the header toggles sorting.</param>
/// <param name="Filterable">Whether the filter row renders a control for this column.</param>
/// <param name="IsActions">Whether the column hosts row action buttons pinned outside drag reordering.</param>
/// <param name="TrailingAction">Whether an actions column is pinned at the trailing end instead of the leading edge.</param>
/// <param name="HiddenByDefault">Whether the column starts hidden until enabled in the column visibility menu.</param>
/// <param name="Stretch">Whether the column absorbs remaining horizontal container width.</param>
/// <param name="HeaderTooltip">Optional custom tooltip shown on the column header.</param>
/// <param name="TrueLabel">Display text for <c>true</c> values in boolean columns.</param>
/// <param name="FalseLabel">Display text for <c>false</c> values in boolean columns.</param>
public sealed record NaTableColumnDefinition(
    string Key,
    string Title,
    NaColumnKind Kind = NaColumnKind.Text,
    string? Width = null,
    int? MinWidth = null,
    int? MaxWidth = null,
    bool Sortable = true,
    bool Filterable = true,
    bool IsActions = false,
    bool TrailingAction = false,
    bool HiddenByDefault = false,
    bool Stretch = false,
    string? HeaderTooltip = null,
    string TrueLabel = "Да",
    string FalseLabel = "Нет");
