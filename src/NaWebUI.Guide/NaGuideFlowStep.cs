using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Single animated edge step within a <see cref="NaGuideFlow"/>.
/// </summary>
public sealed record NaGuideFlowStep(
    [property: JsonPropertyName("edgeId")] string EdgeId,
    [property: JsonPropertyName("overrideLabel")] string? OverrideLabel = null,
    [property: JsonPropertyName("dashed")] bool? Dashed = null,
    [property: JsonPropertyName("order")] int Order = 0);
