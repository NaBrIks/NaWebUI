using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Structured explanation displayed in the fixed right inspector panel.
/// </summary>
public sealed record NaGuideInspector
{
    /// <summary>Colored category or step badge text.</summary>
    [JsonPropertyName("badge")] public string? Badge { get; init; }

    /// <summary>Inspector heading text (defaults to node title).</summary>
    [JsonPropertyName("title")] public string? Title { get; init; }

    /// <summary>Optional monospace state code chip.</summary>
    [JsonPropertyName("code")] public string? Code { get; init; }

    /// <summary>Primary summary paragraph.</summary>
    [JsonPropertyName("lead")] public string? Lead { get; init; }

    /// <summary>Tinted callout describing what happens on the diagram.</summary>
    [JsonPropertyName("impact")] public string? Impact { get; init; }

    /// <summary>User-facing bullet points.</summary>
    [JsonPropertyName("points")] public IReadOnlyList<string>? Points { get; init; }

    /// <summary>Optional bordered technical notes block for developers and admins.</summary>
    [JsonPropertyName("developerNotes")] public IReadOnlyList<string>? DeveloperNotes { get; init; }

    /// <summary>Bottom-pinned navigation or action links.</summary>
    [JsonPropertyName("actions")] public IReadOnlyList<NaGuideActionLink>? Actions { get; init; }
}
