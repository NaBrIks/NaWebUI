using System.Text.Json.Serialization;

namespace NaWebUI.Guide;

/// <summary>
/// Rich HTML card node placed inside a contour lane, grid cell, or orbit slot.
/// </summary>
public sealed record NaGuideNode
{
    /// <summary>Stable unique node identifier.</summary>
    [JsonPropertyName("id")] public required string Id { get; init; }

    /// <summary>Card heading text.</summary>
    [JsonPropertyName("title")] public required string Title { get; init; }

    /// <summary>Tabler icon class name (e.g. <c>ti-cpu</c>).</summary>
    [JsonPropertyName("icon")] public string Icon { get; init; } = "ti-box";

    /// <summary>Optional view filter; empty means visible in all views.</summary>
    [JsonPropertyName("viewIds")] public IReadOnlyList<string>? ViewIds { get; init; }

    /// <summary>Optional containing <see cref="NaGuideContour.Id"/>.</summary>
    [JsonPropertyName("contourId")] public string? ContourId { get; init; }

    /// <summary>Optional column identifier matching <see cref="NaGuideColumn.Id"/>.</summary>
    [JsonPropertyName("col")] public string? Col { get; init; }

    /// <summary>Optional 1-based CSS Grid column start override.</summary>
    [JsonPropertyName("colIndex")] public int? ColIndex { get; init; }

    /// <summary>Number of columns spanned by the card.</summary>
    [JsonPropertyName("colSpan")] public int? ColSpan { get; init; }

    /// <summary>Optional 1-based CSS Grid row index inside the contour or grid.</summary>
    [JsonPropertyName("row")] public int? Row { get; init; }

    /// <summary>Named slot for <see cref="NaGuideLayoutKind.Orbit"/> (<c>entry</c>, <c>exit</c>, <c>top</c>, <c>top-left</c>, <c>top-right</c>, <c>left</c>, <c>right</c>, <c>bottom-left</c>, <c>bottom-right</c>, <c>bottom</c>).</summary>
    [JsonPropertyName("orbitSlot")] public string? OrbitSlot { get; init; }

    /// <summary>Optional short step badge displayed in the card header.</summary>
    [JsonPropertyName("stepLabel")] public string? StepLabel { get; init; }

    /// <summary>Optional monospace state or identifier code.</summary>
    [JsonPropertyName("code")] public string? Code { get; init; }

    /// <summary>Short wrapped description displayed inside the card.</summary>
    [JsonPropertyName("summary")] public string? Summary { get; init; }

    /// <summary>Optional compact chip tags inside the card.</summary>
    [JsonPropertyName("chips")] public IReadOnlyList<string>? Chips { get; init; }

    /// <summary>Categorical palette hue.</summary>
    [JsonPropertyName("tone")] public NaGuideTone Tone { get; init; } = NaGuideTone.Blue;

    /// <summary>Intensity variant applied on top of <see cref="Tone"/>.</summary>
    [JsonPropertyName("toneVariant")] public NaGuideToneVariant ToneVariant { get; init; } = NaGuideToneVariant.Base;

    /// <summary>Optional local CSS color override assigned to <c>--na-guide-hue</c>.</summary>
    [JsonPropertyName("customHue")] public string? CustomHue { get; init; }

    /// <summary>Optional local mix percentage assigned to <c>--na-guide-mix</c>.</summary>
    [JsonPropertyName("customMix")] public int? CustomMix { get; init; }

    /// <summary>Details shown inside the fixed right inspector panel when selected.</summary>
    [JsonPropertyName("inspector")] public NaGuideInspector? Inspector { get; init; }
}
