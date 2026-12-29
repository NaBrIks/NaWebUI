namespace NaWebUI.Timeline;

/// <summary>
/// Connects two events across lanes inside <see cref="Components.NaTimeline"/>.
/// </summary>
/// <param name="Id">Unique link identifier.</param>
/// <param name="FromEventId">Source event identifier.</param>
/// <param name="ToEventId">Target event identifier.</param>
/// <param name="Label">Optional descriptive label for the link.</param>
/// <param name="Style">Routing style (<c>bezier</c> or <c>orthogonal</c>).</param>
public sealed record NaTimelineLink(
    string Id,
    string FromEventId,
    string ToEventId,
    string? Label = null,
    string Style = "bezier");
