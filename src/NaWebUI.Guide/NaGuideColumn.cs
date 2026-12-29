using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Stage column header rendered at the top of a <see cref="NaGuideLayoutKind.Swimlanes"/> view.
/// </summary>
public sealed record NaGuideColumn(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("title")] string Title,
    [property: JsonPropertyName("number")] string? Number = null);
