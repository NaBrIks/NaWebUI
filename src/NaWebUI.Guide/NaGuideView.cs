using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Defines a presentation mode (e.g., Simple Orbit vs. Detailed Swimlanes) within a <see cref="NaGuideDocument"/>.
/// </summary>
public sealed record NaGuideView(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("layout")] NaGuideLayoutKind Layout = NaGuideLayoutKind.Swimlanes,
    [property: JsonPropertyName("summary")] string? Summary = null,
    [property: JsonPropertyName("centerTitle")] string? CenterTitle = null,
    [property: JsonPropertyName("edgeRouting")] NaGuideEdgeRouting? EdgeRouting = null,
    [property: JsonPropertyName("tooltip")] string? Tooltip = null);
