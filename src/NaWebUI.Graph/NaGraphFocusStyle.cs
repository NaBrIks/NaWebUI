namespace NaWebUI.Graph;

/// <summary>
/// Built-in visual style used to indicate focused and selected nodes and edges inside <see cref="Components.NaGraph"/>.
/// </summary>
public enum NaGraphFocusStyle
{
    /// <summary>Crisp solid accent border around selected elements.</summary>
    Border,

    /// <summary>Elevated drop shadow tinted with the active theme accent.</summary>
    Shadow,

    /// <summary>Outer luminous halo glow around selected elements.</summary>
    Glow,

    /// <summary>Dashed outline ring around selected elements.</summary>
    Outline,
}
