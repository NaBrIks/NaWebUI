namespace NaWebUI.Core;

/// <summary>
/// Describes the built-in cheat sheet (keyboard shortcuts, gestures, and usage hints) shipped with a component.
/// </summary>
/// <param name="Key">Unique stable identifier (e.g., <c>na-table</c>, <c>na-image-viewer</c>).</param>
/// <param name="TitleRu">Russian component help heading.</param>
/// <param name="TitleEn">English component help heading.</param>
/// <param name="Sections">Ordered sections of shortcuts and gestures.</param>
public sealed record NaComponentHelp(
    string Key,
    string TitleRu,
    string TitleEn,
    IReadOnlyList<NaShortcutSection> Sections);
