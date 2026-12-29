namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// State of the onboard PWM indicator LED.
/// </summary>
public sealed record LedState(
    bool Enabled,
    int PeriodUs,
    double DutyPercent,
    double FrequencyHz);
