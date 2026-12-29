using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Action button or navigation link pinned at the bottom of the inspector panel.
/// </summary>
public sealed record NaGuideActionLink(
    [property: JsonPropertyName("label")] string Label,
    [property: JsonPropertyName("href")] string? Href = null,
    [property: JsonPropertyName("actionKey")] string? ActionKey = null,
    [property: JsonPropertyName("icon")] string Icon = "ti-arrow-right",
    [property: JsonPropertyName("intercept")] bool Intercept = false);
