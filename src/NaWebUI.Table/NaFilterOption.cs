namespace NaWebUI.Table;

/// <summary>
/// Selectable option for <see cref="NaColumnKind.Select"/> column filters.
/// </summary>
/// <param name="Value">Raw filter value compared against row values.</param>
/// <param name="Label">Human-readable label shown inside the filter dropdown.</param>
public sealed record NaFilterOption(string Value, string Label);
