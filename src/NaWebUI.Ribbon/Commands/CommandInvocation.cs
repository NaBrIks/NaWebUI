namespace NaWebUI.Ribbon;

/// <summary>
/// Represents a user invocation of a ribbon action.
/// </summary>
/// <param name="ActionKey">Logical action key being executed.</param>
/// <param name="PlacementId">Identifier of the placement node that triggered the invocation.</param>
/// <param name="Value">Optional updated value for input, select, or choice controls.</param>
public sealed record CommandInvocation(
    string ActionKey,
    string PlacementId,
    string? Value = null);
