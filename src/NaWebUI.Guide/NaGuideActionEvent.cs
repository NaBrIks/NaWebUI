using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Event payload emitted when an inspector action link is clicked.
/// </summary>
public sealed record NaGuideActionEvent(
    [property: JsonPropertyName("actionKey")] string ActionKey,
    [property: JsonPropertyName("href")] string? Href,
    [property: JsonPropertyName("label")] string Label,
    [property: JsonPropertyName("nodeId")] string NodeId);
