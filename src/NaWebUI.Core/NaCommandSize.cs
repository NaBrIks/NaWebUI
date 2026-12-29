namespace NaWebUI.Core;

/// <summary>
/// Abstract visual importance / default size hint for a command shared across ribbons, toolbars, and menus.
/// </summary>
public enum NaCommandSize
{
    /// <summary>Compact secondary action (S).</summary>
    Small,

    /// <summary>Standard action (M).</summary>
    Medium,

    /// <summary>Prominent primary action (L).</summary>
    Large,
}
