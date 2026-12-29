namespace NaWebUI.ImageViewer;

/// <summary>
/// Describes a dynamic grouping option presented in the gallery's segmented group-by control.
/// </summary>
/// <param name="Id">Unique grouping option identifier (e.g., <c>none</c>, <c>model</c>, <c>category</c>, <c>status</c>).</param>
/// <param name="Label">Compact button label displayed in the segmented switcher.</param>
/// <param name="KeySelector">Extracts the grouping key for a given <see cref="NaImageItem"/>.</param>
/// <param name="LabelSelector">Optional formatter converting a group key into a display label.</param>
public sealed record NaImageGroupByDefinition(
    string Id,
    string Label,
    Func<NaImageItem, string?> KeySelector,
    Func<string, string>? LabelSelector = null);
