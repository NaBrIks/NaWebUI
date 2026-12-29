namespace NaWebUI.ImageViewer;

/// <summary>
/// Synchronization mode governing camera zoom and pan between panes A and B.
/// </summary>
public enum NaImageSyncMode
{
    /// <summary>
    /// Identical zoom and pan transform for both panes with zero trim delta and zero edge-clamp drift.
    /// Ideal for differently processed versions of the same framed image.
    /// </summary>
    ExactLock,

    /// <summary>
    /// Coupled base camera plus per-pane relative trim delta adjustable with <c>Shift</c> drag/wheel/arrows
    /// or the dedicated <c>Trim B</c> toggle.
    /// </summary>
    CoupledWithTrim
}
