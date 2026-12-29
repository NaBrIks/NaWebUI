namespace NaWebUI.Timeline;

/// <summary>
/// Describes an interval or point event displayed on a lane inside <see cref="Components.NaTimeline"/>.
/// </summary>
/// <param name="Id">Unique event identifier.</param>
/// <param name="LaneId">Target lane identifier matching a <see cref="NaTimelineLane.Id"/>.</param>
/// <param name="StartMs">Event start timestamp in Unix epoch milliseconds.</param>
/// <param name="EndMs">Event end timestamp in Unix epoch milliseconds (equal to <paramref name="StartMs"/> for point events).</param>
/// <param name="Label">Short label drawn on or next to the event.</param>
/// <param name="Kind">Event kind (<c>interval</c> or <c>point</c>).</param>
/// <param name="Status">Semantic status token (<c>info</c>, <c>success</c>, <c>warning</c>, <c>danger</c>, <c>accent</c>, or <c>neutral</c>).</param>
/// <param name="Shape">Marker shape for point events (<c>circle</c>, <c>square</c>, <c>diamond</c>, or <c>triangle</c>).</param>
/// <param name="Detail">Optional extended description surfaced to consumers on selection.</param>
public sealed record NaTimelineEvent(
    string Id,
    string LaneId,
    double StartMs,
    double EndMs,
    string Label,
    string Kind = "interval",
    string Status = "info",
    string Shape = "circle",
    string? Detail = null);
