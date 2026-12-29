namespace NaWebUI.ImageViewer;

/// <summary>
/// Display and comparison mode for <see cref="Components.NaImageViewer"/>.
/// </summary>
public enum NaImageCompareMode
{
    /// <summary>Single image viewport displaying slot A.</summary>
    Single,

    /// <summary>Two equal side-by-side panes (A and B) with synchronized crosshair.</summary>
    SideBySide,

    /// <summary>Shared viewport with draggable split-wipe curtain revealing B over A.</summary>
    SplitWipe,

    /// <summary>Shared viewport blending B over A with adjustable opacity and instant blink.</summary>
    Overlay,

    /// <summary>Shared viewport rendering B over A with difference blend mode.</summary>
    Diff
}
