namespace NaWebUI.Ribbon;

/// <summary>
/// Changes the alignment zone (<c>Start</c>, <c>End</c>, or host default) of a ribbon tab.
/// </summary>
/// <param name="Id">Identifier of the tab node.</param>
/// <param name="Alignment">Desired alignment override, or <c>null</c> to use host default.</param>
public sealed record RibbonSetTabAlignment(string Id, RibbonTabAlignment? Alignment) : RibbonEditOperation;
