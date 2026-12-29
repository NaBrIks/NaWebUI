using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Directed edge connecting two <see cref="NaGuideNode"/> cards by identifier.
/// </summary>
public sealed record NaGuideEdge(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("from")] string From,
    [property: JsonPropertyName("to")] string To,
    [property: JsonPropertyName("label")] string? Label = null,
    [property: JsonPropertyName("fromSide")] NaGuideSide FromSide = NaGuideSide.Auto,
    [property: JsonPropertyName("toSide")] NaGuideSide ToSide = NaGuideSide.Auto,
    [property: JsonPropertyName("tone")] NaGuideTone? Tone = null,
    [property: JsonPropertyName("dashed")] bool Dashed = false,
    [property: JsonPropertyName("routing")] NaGuideEdgeRouting? Routing = null);
