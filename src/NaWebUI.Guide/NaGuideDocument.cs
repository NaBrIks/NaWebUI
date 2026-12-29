using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Declarative description of an interactive help guide, strictly separating topology from flow playback scenarios.
/// </summary>
public sealed record NaGuideDocument
{
    /// <summary>Display title rendered in the guide toolbar.</summary>
    [JsonPropertyName("title")] public required string Title { get; init; }

    /// <summary>Optional introductory summary line displayed beneath the toolbar.</summary>
    [JsonPropertyName("summary")] public string? Summary { get; init; }

    /// <summary>One or more views. When only one view exists, the mode switcher is hidden.</summary>
    [JsonPropertyName("views")] public IReadOnlyList<NaGuideView> Views { get; init; } = [];

    /// <summary>Optional subset filters highlighting specific layers of nodes and edges.</summary>
    [JsonPropertyName("slices")] public IReadOnlyList<NaGuideSlice> Slices { get; init; } = [];

    /// <summary>Optional stage columns for <see cref="NaGuideLayoutKind.Swimlanes"/> layouts.</summary>
    [JsonPropertyName("columns")] public IReadOnlyList<NaGuideColumn> Columns { get; init; } = [];

    /// <summary>Optional horizontal or nested grouping contours.</summary>
    [JsonPropertyName("contours")] public IReadOnlyList<NaGuideContour> Contours { get; init; } = [];

    /// <summary>Interactive node cards rendered in the HTML/CSS Grid layer.</summary>
    [JsonPropertyName("nodes")] public IReadOnlyList<NaGuideNode> Nodes { get; init; } = [];

    /// <summary>Base directed edges routed in the SVG overlay layer.</summary>
    [JsonPropertyName("edges")] public IReadOnlyList<NaGuideEdge> Edges { get; init; } = [];

    /// <summary>Playback flows referencing existing node and edge identifiers only.</summary>
    [JsonPropertyName("flows")] public IReadOnlyList<NaGuideFlow> Flows { get; init; } = [];
}
