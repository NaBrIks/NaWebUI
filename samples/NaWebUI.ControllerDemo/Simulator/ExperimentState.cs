namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// State of the simulated CPU load experiment (pulse generator or Pi calculation).
/// </summary>
public sealed record ExperimentState(
    bool Running,
    string Mode,
    int TargetCore,
    int DutyPercent,
    int DurationSeconds,
    int ElapsedSeconds,
    long Iterations,
    double LastPiEstimate,
    string? StartedAtUtc);
