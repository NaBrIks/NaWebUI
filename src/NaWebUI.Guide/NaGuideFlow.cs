using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Interactive playback scenario referencing only existing node and edge identifiers.
/// </summary>
public sealed record NaGuideFlow(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("triggerNodeId")] string? TriggerNodeId = null,
    [property: JsonPropertyName("tone")] NaGuideTone? Tone = null,
    [property: JsonPropertyName("targetNodeIds")] IReadOnlyList<string>? TargetNodeIds = null,
    [property: JsonPropertyName("steps")] IReadOnlyList<NaGuideFlowStep>? Steps = null);
