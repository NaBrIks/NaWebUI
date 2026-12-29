namespace NaWebUI.Graph;

/// <summary>
/// Controls how incident edges attach along each side of a graph node.
/// </summary>
public enum NaGraphDockingMode
{
    /// <summary>Uniformly spreads all incident edges along the side sorted by opposite endpoint coordinate.</summary>
    Spread,

    /// <summary>Groups incident edges by port group or status token into separate bands along the side.</summary>
    ByType,

    /// <summary>Attaches edges near the center of each side (fanning only parallel pairs).</summary>
    Center,

    /// <summary>Uses explicit named port definitions on nodes with fallback to <see cref="Spread"/>.</summary>
    Ports,
}
