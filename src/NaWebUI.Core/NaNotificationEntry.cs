namespace NaWebUI.Core;

/// <summary>
/// Represents a single entry in the zero-shift notification log.
/// </summary>
/// <param name="Id">Unique sequential entry identifier.</param>
/// <param name="Timestamp">Local timestamp formatted in the log table as <c>HH:mm:ss</c>.</param>
/// <param name="Severity">Entry severity level.</param>
/// <param name="Summary">Short single-line summary.</param>
/// <param name="Detail">Optional technical diagnostic detail shown inside the modal log dialog.</param>
public sealed record NaNotificationEntry(
    long Id,
    DateTimeOffset Timestamp,
    NaSeverity Severity,
    string Summary,
    string? Detail = null);
