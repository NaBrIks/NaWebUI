using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Horizontal or nested grouping contour rendered in the HTML/CSS Grid layer.
/// </summary>
public sealed record NaGuideContour(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("tone")] NaGuideTone Tone = NaGuideTone.Blue,
    [property: JsonPropertyName("row")] int? Row = null,
    [property: JsonPropertyName("col")] int? Col = null,
    [property: JsonPropertyName("colSpan")] int? ColSpan = null,
    [property: JsonPropertyName("parentContourId")] string? ParentContourId = null);
