namespace NaWebUI.Ribbon;

/// <summary>
/// Changes the visual slot size of a ribbon placement.
/// </summary>
/// <param name="Id">Identifier of the placement node.</param>
/// <param name="Size">Target visual size.</param>
public sealed record RibbonSetSize(string Id, RibbonSize Size) : RibbonEditOperation;
