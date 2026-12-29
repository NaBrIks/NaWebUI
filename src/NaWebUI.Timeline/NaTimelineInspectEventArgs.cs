namespace NaWebUI.Timeline;

/// <summary>
/// Payload emitted when the user scrubs or moves the timeline inspection cursor.
/// </summary>
/// <param name="TimestampMs">Inspected (or snapped) timestamp in Unix epoch milliseconds.</param>
/// <param name="EventId">Identifier of the snapped event, or <c>null</c> when no event snapped.</param>
/// <param name="DeltaMs">Signed difference in milliseconds between snapped event timestamp and raw pointer timestamp.</param>
public sealed record NaTimelineInspectEventArgs(
    double TimestampMs,
    string? EventId,
    double? DeltaMs);
