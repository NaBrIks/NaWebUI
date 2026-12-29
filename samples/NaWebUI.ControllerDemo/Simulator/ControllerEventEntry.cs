namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// Timeline event emitted by the controller simulator.
/// </summary>
public sealed record ControllerEventEntry(
    string Id,
    string LaneId,
    long StartMs,
    long EndMs,
    string Kind,
    string Status,
    string Label,
    string Detail);
