namespace NaWebUI.Core;

/// <summary>
/// Neutral declarative menu item contract shared across Blazor menus, command bindings, and standalone JS.
/// </summary>
/// <param name="Id">Optional local item identifier.</param>
/// <param name="TextKey">Neutral i18n text key resolved via <see cref="NaUiText"/>.</param>
/// <param name="Label">Fallback label when <paramref name="TextKey"/> is missing or unregistered.</param>
/// <param name="Icon">Optional polymorphic icon descriptor.</param>
/// <param name="Shortcut">Optional shortcut label shown on the right.</param>
/// <param name="Kind">Menu item kind.</param>
/// <param name="Checked">Optional initial checked state for checkbox/radio items.</param>
/// <param name="Disabled">Whether the item is disabled.</param>
/// <param name="KeepOpen">When <c>true</c>, leaves the menu open after activating the item.</param>
/// <param name="CommandId">Optional identifier linking to a command in <see cref="NaCommandRegistry"/>.</param>
/// <param name="Children">Optional submenu child items.</param>
/// <param name="ExecuteAsync">Optional direct callback when not bound to <paramref name="CommandId"/>.</param>
public sealed record NaMenuItem(
    string? Id = null,
    string? TextKey = null,
    string? Label = null,
    NaIcon? Icon = null,
    string? Shortcut = null,
    NaMenuItemKind Kind = NaMenuItemKind.Action,
    bool Checked = false,
    bool Disabled = false,
    bool? KeepOpen = null,
    string? CommandId = null,
    IReadOnlyList<NaMenuItem>? Children = null,
    Func<Task>? ExecuteAsync = null);
