namespace NaWebUI.Ribbon;

/// <summary>
/// Bitmask of edit operations permitted on a ribbon node.
/// </summary>
[Flags]
public enum RibbonEditRules
{
    /// <summary>No edit operations permitted.</summary>
    None = 0,

    /// <summary>Allows reordering or moving the node across containers.</summary>
    Move = 1,

    /// <summary>Allows renaming the node caption.</summary>
    Rename = 2,

    /// <summary>Allows removing the node from the layout.</summary>
    Remove = 4,

    /// <summary>Allows changing size, alignment, or pin state.</summary>
    ChangePresentation = 8,

    /// <summary>Allows inserting child nodes into this container.</summary>
    AddChildren = 16,

    /// <summary>Allows duplicating a placement node.</summary>
    Copy = 32,

    /// <summary>Allows every edit operation.</summary>
    All = Move | Rename | Remove | ChangePresentation | AddChildren | Copy
}
