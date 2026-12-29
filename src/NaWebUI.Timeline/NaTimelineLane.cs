namespace NaWebUI.Timeline;

/// <summary>
/// Describes a horizontal lane rendered inside <see cref="Components.NaTimeline"/>.
/// </summary>
/// <param name="Id">Unique lane identifier referenced by events.</param>
/// <param name="Label">Visible lane title displayed in the left label column.</param>
/// <param name="Height">Minimum lane height in CSS pixels.</param>
/// <param name="ColorToken">Semantic color token name (<c>accent</c>, <c>info</c>, <c>success</c>, <c>warning</c>, <c>danger</c>, or <c>neutral</c>).</param>
/// <param name="SnapEnabled">Whether inspection cursor scrubbing snaps to events in this lane.</param>
public sealed record NaTimelineLane(
    string Id,
    string Label,
    int Height = 36,
    string ColorToken = "accent",
    bool SnapEnabled = true);
