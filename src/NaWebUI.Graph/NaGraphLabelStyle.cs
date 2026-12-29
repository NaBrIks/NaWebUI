namespace NaWebUI.Graph;

/// <summary>
/// Controls visual presentation of edge labels rendered on the dedicated top label layer.
/// </summary>
public enum NaGraphLabelStyle
{
    /// <summary>Translucent frosted glass pill with edge-colored border and ownership dot.</summary>
    Glass,

    /// <summary>Opaque solid pill card with edge-colored accent dot.</summary>
    Solid,

    /// <summary>Clean borderless text with soft canvas halo stroke.</summary>
    Minimal,
}
