namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// Snapshot of a single simulated FreeRTOS task row.
/// </summary>
public sealed record RtosTaskState(
    string Name,
    string State,
    int Priority,
    int Core,
    double CpuPercent,
    int StackFreeBytes,
    int StackTotalBytes,
    long RuntimeTicks,
    bool IsPinned);
