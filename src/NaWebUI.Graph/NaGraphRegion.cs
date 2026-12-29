namespace NaWebUI.Graph;

/// <summary>
/// Defines an organic Chaikin contour membrane grouping a set of nodes inside <see cref="Components.NaGraph"/>.
/// </summary>
/// <param name="Id">Unique region identifier.</param>
/// <param name="Label">Title displayed inside the draggable Crown Pill header.</param>
/// <param name="NodeIds">Identifiers of nodes enclosed by this region.</param>
/// <param name="ColorToken">Semantic color token name (<c>accent</c>, <c>info</c>, <c>success</c>, <c>warning</c>, <c>danger</c>, or <c>neutral</c>).</param>
public sealed record NaGraphRegion(
    string Id,
    string Label,
    IReadOnlyList<string> NodeIds,
    string ColorToken = "accent");
