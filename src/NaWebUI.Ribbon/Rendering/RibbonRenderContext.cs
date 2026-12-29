using Microsoft.AspNetCore.Components;

namespace NaWebUI.Ribbon;

/// <summary>
/// Context passed to a custom <c>Renderer</c> template overriding default <c>NaRibbon</c> markup.
/// </summary>
/// <param name="View">Projected visible ribbon layout.</param>
/// <param name="ActiveTabId">Identifier of the active tab, if any.</param>
/// <param name="Editing">Whether edit mode is active.</param>
/// <param name="Collapsed">Whether the command panel is collapsed.</param>
/// <param name="Orientation">Active ribbon orientation.</param>
/// <param name="SelectTab">Callback to activate a tab by ID (second parameter indicates command activation).</param>
/// <param name="Invoke">Callback to execute a command invocation.</param>
/// <param name="Edit">Callback to emit a layout edit operation.</param>
/// <param name="Drop">Callback to handle external catalog drops.</param>
/// <param name="HeaderContent">Optional host header slot content.</param>
public sealed record RibbonRenderContext(
    RibbonView View,
    string? ActiveTabId,
    bool Editing,
    bool Collapsed,
    RibbonOrientation Orientation,
    Func<string, bool, Task> SelectTab,
    Func<CommandInvocation, Task> Invoke,
    EventCallback<RibbonEditOperation> Edit,
    EventCallback<RibbonDropRequest> Drop,
    RenderFragment? HeaderContent = null)
{
    /// <summary>Optional callback supplying extra CSS classes per ribbon node ID.</summary>
    public Func<string, string?>? NodeClass { get; init; }
}
