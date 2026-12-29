namespace NaWebUI.Ribbon;

/// <summary>
/// Outcome of applying a <see cref="RibbonEditOperation"/> to a <see cref="RibbonDocument"/>.
/// </summary>
/// <param name="Success">Whether the operation succeeded and passed policy validation.</param>
/// <param name="Document">Updated document on success, or original document on failure.</param>
/// <param name="Error">Optional failure description.</param>
public sealed record RibbonEditResult(bool Success, RibbonDocument Document, string? Error = null);
