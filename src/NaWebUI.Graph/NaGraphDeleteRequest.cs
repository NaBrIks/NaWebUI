namespace NaWebUI.Graph;

/// <summary>
/// Request payload emitted by the optional graph editor plugin when the user presses <c>Delete</c>/<c>Backspace</c>.
/// </summary>
/// <param name="NodeIds">Identifiers of selected nodes requested for deletion.</param>
/// <param name="EdgeIds">Identifiers of selected edges requested for deletion.</param>
public sealed record NaGraphDeleteRequest(
    IReadOnlyList<string> NodeIds,
    IReadOnlyList<string> EdgeIds);
