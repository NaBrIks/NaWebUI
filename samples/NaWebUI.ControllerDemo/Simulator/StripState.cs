namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// State of the 10-pixel addressable WS2812 RGB strip.
/// </summary>
public sealed record StripState(
    bool Enabled,
    string Driver,
    string Effect,
    string ColorHex,
    int PeriodMs,
    int BrightnessPercent,
    int PixelCount,
    IReadOnlyList<string> Pixels);
