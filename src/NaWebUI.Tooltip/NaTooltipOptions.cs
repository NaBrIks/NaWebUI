namespace NaWebUI.Tooltip;

/// <summary>
/// Configuration options for the declarative <c>data-tooltip</c> engine.
/// </summary>
public sealed class NaTooltipOptions
{
    /// <summary>Minimum clearance in pixels between the tooltip and pointer/anchor (enforced &gt;= 32).</summary>
    public int GapPx { get; init; } = 32;

    /// <summary>Delay in milliseconds before showing a tooltip on pointer hover.</summary>
    public int HoverDelayMs { get; init; } = 180;
}
