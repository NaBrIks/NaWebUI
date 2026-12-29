namespace NaWebUI.Graph;

/// <summary>
/// Unified multi-selection and focus payload emitted by <see cref="Components.NaGraph"/>.
/// </summary>
/// <param name="NodeIds">Identifiers of currently selected nodes.</param>
/// <param name="EdgeIds">Identifiers of currently selected edges.</param>
/// <param name="RegionId">Identifier of the currently selected region, if any.</param>
/// <param name="FocusedKind">Kind of focused item (<c>node</c>, <c>edge</c>, <c>region</c>), or <c>null</c>.</param>
/// <param name="FocusedId">Identifier of the focused item, or <c>null</c>.</param>
public sealed record NaGraphSelection(
    IReadOnlyList<string> NodeIds,
    IReadOnlyList<string> EdgeIds,
    string? RegionId = null,
    string? FocusedKind = null,
    string? FocusedId = null);
