namespace NaWebUI.Core;

/// <summary>
/// Represents a single keyboard shortcut, mouse gesture, or quick tip inside a component cheat sheet.
/// </summary>
/// <param name="Keys">Key combination or gesture label (e.g., <c>Shift + drag</c>).</param>
/// <param name="DescriptionRu">Russian description of the action.</param>
/// <param name="DescriptionEn">English description of the action.</param>
public sealed record NaShortcutItem(
    string Keys,
    string DescriptionRu,
    string DescriptionEn);
