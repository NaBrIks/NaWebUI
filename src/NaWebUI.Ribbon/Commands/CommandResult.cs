namespace NaWebUI.Ribbon;

/// <summary>
/// Outcome of executing a ribbon command through <see cref="RibbonCommandDispatcher"/>.
/// </summary>
/// <param name="Success">Whether command execution completed successfully.</param>
/// <param name="Error">Optional failure description shown to the user.</param>
public sealed record CommandResult(bool Success, string? Error = null);
