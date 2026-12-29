using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Optional filter slice dimming nodes and edges outside the specified identifier sets.
/// </summary>
public sealed record NaGuideSlice(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("nodeIds")] IReadOnlyList<string> NodeIds,
    [property: JsonPropertyName("edgeIds")] IReadOnlyList<string>? EdgeIds = null,
    [property: JsonPropertyName("summary")] string? Summary = null,
    [property: JsonPropertyName("tooltip")] string? Tooltip = null);
