namespace NaWebUI.ImageViewer;

/// <summary>
/// Represents a single group in the always-grouped gallery model.
/// A flat gallery is represented as a single group with <see cref="ShowHeader"/> set to <c>false</c>.
/// </summary>
/// <param name="Key">Stable unique group key.</param>
/// <param name="Label">Human-readable group heading.</param>
/// <param name="Items">Ordered images belonging to this group.</param>
/// <param name="ShowHeader">Whether the collapsible group header is rendered.</param>
/// <param name="IsPinned">Whether the group is pinned/fixed by the host.</param>
/// <param name="IsCollapsed">Initial collapsed state of the group header.</param>
public sealed record NaImageGroup(
    string Key,
    string Label,
    IReadOnlyList<NaImageItem> Items,
    bool ShowHeader = true,
    bool IsPinned = false,
    bool IsCollapsed = false);
