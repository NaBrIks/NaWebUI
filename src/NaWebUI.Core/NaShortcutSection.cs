namespace NaWebUI.Core;

/// <summary>
/// Groups related <see cref="NaShortcutItem"/> entries under a localized section heading.
/// </summary>
/// <param name="TitleRu">Russian section title.</param>
/// <param name="TitleEn">English section title.</param>
/// <param name="Items">Ordered shortcuts or gestures belonging to this section.</param>
public sealed record NaShortcutSection(
    string TitleRu,
    string TitleEn,
    IReadOnlyList<NaShortcutItem> Items);
