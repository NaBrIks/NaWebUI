namespace NaWebUI.Table;

/// <summary>
/// Serialized column layout persisted in browser storage under <c>na.dt.&lt;storageKey&gt;</c>.
/// </summary>
/// <param name="Order">Ordered list of column keys.</param>
/// <param name="Widths">Manually assigned column widths in pixels keyed by column key.</param>
/// <param name="Hidden">List of column keys hidden by the user.</param>
public sealed record NaTableColumnLayout(
    string[]? Order = null,
    Dictionary<string, int>? Widths = null,
    string[]? Hidden = null);
