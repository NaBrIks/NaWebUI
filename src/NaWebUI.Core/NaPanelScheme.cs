namespace NaWebUI.Core;

/// <summary>
/// Panel boundary visual styles that do not affect typography, row height, or layout order.
/// </summary>
public enum NaPanelScheme
{
    /// <summary>Flush joined panels with shared hairline borders (<c>compact</c>).</summary>
    Compact,

    /// <summary>Separated rounded panels with subtle elevation (<c>rounded</c>).</summary>
    Rounded,

    /// <summary>Separated sharp-cornered panels (<c>square</c>).</summary>
    Square,
}
