namespace NaWebUI.Core;

/// <summary>
/// Item kind rendered by the centralized context menu (<c>na-context-menu.mjs</c>).
/// </summary>
public enum NaMenuItemKind
{
    /// <summary>Standard clickable command action.</summary>
    Action,

    /// <summary>Toggle checkbox item (stays open by default so multiple flags can be toggled).</summary>
    Checkbox,

    /// <summary>Mutually exclusive radio option.</summary>
    Radio,

    /// <summary>Horizontal divider line.</summary>
    Separator,

    /// <summary>Non-interactive section caption.</summary>
    Header,

    /// <summary>Nested submenu opener.</summary>
    Submenu,
}
