namespace NaWebUI.Core;

/// <summary>
/// Payload defining a modal <c>&lt;dialog&gt;</c> confirmation prompt.
/// </summary>
/// <param name="Title">Dialog heading.</param>
/// <param name="Message">Concise operator-facing explanation.</param>
/// <param name="ConfirmLabel">Text of the primary confirmation button.</param>
/// <param name="CancelLabel">Text of the cancellation button.</param>
/// <param name="IsDestructive">Applies danger styling to the confirm action.</param>
/// <param name="Items">Optional tabular list of affected objects.</param>
public sealed record NaConfirmRequest(
    string Title,
    string Message,
    string ConfirmLabel = "Подтвердить",
    string CancelLabel = "Отмена",
    bool IsDestructive = false,
    IReadOnlyList<NaConfirmItem>? Items = null);
