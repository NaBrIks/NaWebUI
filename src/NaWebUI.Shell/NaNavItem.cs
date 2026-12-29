namespace NaWebUI.Shell;

/// <summary>
/// Describes a navigation tree item rendered by <c>NaAppShell</c> and <c>NaNavBranch</c>.
/// </summary>
/// <param name="Label">Visible navigation item label.</param>
/// <param name="Href">Target route URL for the link.</param>
/// <param name="Icon">Tabler icon name (with or without <c>ti-</c> prefix).</param>
/// <param name="Children">Optional nested navigation items.</param>
/// <param name="Exact">When <c>true</c>, matches the route strictly using <c>NavLinkMatch.All</c>.</param>
/// <param name="Settings">When <c>true</c>, pins the item to the bottom settings section after a divider.</param>
/// <param name="Hint">Optional tooltip description shown on hover/focus; falls back to <paramref name="Label"/>.</param>
public sealed record NaNavItem(
    string Label,
    string Href,
    string Icon,
    IReadOnlyList<NaNavItem>? Children = null,
    bool Exact = false,
    bool Settings = false,
    string? Hint = null);
