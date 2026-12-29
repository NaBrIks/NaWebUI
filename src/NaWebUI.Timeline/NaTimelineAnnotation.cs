namespace NaWebUI.Timeline;

/// <summary>
/// Represents a vertical line or shaded band annotation rendered across lanes in <see cref="Components.NaTimeline"/>.
/// </summary>
/// <param name="Id">Unique annotation identifier.</param>
/// <param name="StartMs">Annotation start timestamp in Unix epoch milliseconds.</param>
/// <param name="EndMs">Annotation end timestamp in Unix epoch milliseconds (equal to <paramref name="StartMs"/> for line markers).</param>
/// <param name="Label">Short annotation text drawn at the top of the plot area.</param>
/// <param name="Layer">Z-order layer (<c>under-events</c> or <c>over-events</c>).</param>
/// <param name="ColorToken">Semantic color token name (<c>accent</c>, <c>info</c>, <c>success</c>, <c>warning</c>, <c>danger</c>, or <c>neutral</c>).</param>
public sealed record NaTimelineAnnotation(
    string Id,
    double StartMs,
    double EndMs,
    string Label,
    string Layer = "under-events",
    string ColorToken = "warning");
