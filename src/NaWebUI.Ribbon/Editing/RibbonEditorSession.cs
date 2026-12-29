namespace NaWebUI.Ribbon;

/// <summary>
/// Stateful editing session wrapping the current <see cref="RibbonDocument"/> and optional storage revision.
/// </summary>
/// <param name="document">Initial ribbon document.</param>
/// <param name="revision">Optional concurrency revision token.</param>
public sealed class RibbonEditorSession(RibbonDocument document, string? revision)
{
    /// <summary>Current working ribbon document.</summary>
    public RibbonDocument Document { get; private set; } = document;

    /// <summary>Last persisted revision token.</summary>
    public string? Revision { get; private set; } = revision;

    /// <summary>
    /// Applies an edit operation against the working document and updates it on success.
    /// </summary>
    /// <param name="operation">Operation to apply.</param>
    /// <param name="policy">Permission policy enforcing edit constraints.</param>
    /// <returns>The edit result.</returns>
    public RibbonEditResult Apply(RibbonEditOperation operation, RibbonEditPolicy policy)
    {
        var result = RibbonEditor.Apply(Document, operation, policy);
        if (result.Success)
        {
            Document = result.Document;
        }

        return result;
    }

    /// <summary>
    /// Replaces the session state with a freshly loaded or persisted document snapshot.
    /// </summary>
    /// <param name="document">New baseline document.</param>
    /// <param name="revision">Updated revision token.</param>
    public void Reset(RibbonDocument document, string? revision)
    {
        Document = document;
        Revision = revision;
    }
}
