namespace NaWebUI.Core;

/// <summary>
/// Metadata describing a logical command group (for ribbon panels, menus, and toolbars).
/// Uses neutral localization keys instead of hardcoded language fields.
/// </summary>
/// <param name="Id">Unique group identifier.</param>
/// <param name="ContextScope">Optional contextual scope (e.g. <c>graph</c>, <c>table</c>).</param>
/// <param name="TextKey">Neutral i18n key resolved via <see cref="NaUiText"/>.</param>
/// <param name="Label">Fallback label when <paramref name="TextKey"/> is unregistered.</param>
/// <param name="Icon">Optional default icon shown when the group collapses.</param>
/// <param name="Order">Relative ordering index inside a tab or menu.</param>
/// <param name="DefaultTabKey">Optional suggested ribbon tab identifier.</param>
public sealed record NaCommandGroupDescriptor(
    string Id,
    string? ContextScope = null,
    string? TextKey = null,
    string? Label = null,
    NaIcon? Icon = null,
    int Order = 0,
    string? DefaultTabKey = null);
