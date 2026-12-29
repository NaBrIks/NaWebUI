namespace NaWebUI.Core;

/// <summary>
/// Describes a single affected object shown inside a modal confirmation table.
/// </summary>
/// <param name="Name">Primary object identifier or filename.</param>
/// <param name="Detail">Optional secondary detail displayed in a dedicated column.</param>
public sealed record NaConfirmItem(string Name, string? Detail = null);
