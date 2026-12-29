namespace NaWebUI.Graph;

/// <summary>
/// Supported automatic layout strategies for <see cref="Components.NaGraph"/>.
/// </summary>
public enum NaGraphLayoutKind
{
    /// <summary>Left-to-right layered DAG layout using longest-path columns.</summary>
    Layered,

    /// <summary>Concentric rings expanding radially from the primary root node.</summary>
    Radial,

    /// <summary>Clustered constellations grouped by region or node group.</summary>
    Grouped,

    /// <summary>Equal-angle placement around a single circle ordered by group.</summary>
    Circular,

    /// <summary>Deterministic spring/repulsion relaxation respecting pinned nodes.</summary>
    Elastic,
}
