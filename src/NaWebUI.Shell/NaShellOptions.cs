namespace NaWebUI.Shell;

/// <summary>
/// Configuration and navigation state for <c>NaAppShell</c>.
/// </summary>
public sealed class NaShellOptions
{
    /// <summary>Display name of the application shown in the top bar.</summary>
    public string AppName { get; set; } = "Application";

    /// <summary>Application version string shown next to <see cref="AppName"/>.</summary>
    public string Version { get; set; } = "v1";

    /// <summary>Optional environment name (for example <c>DEV</c> or <c>PROD</c>).</summary>
    public string Environment { get; set; } = string.Empty;

    /// <summary>Optional URL of a brand icon image rendered before <see cref="AppName"/>.</summary>
    public string? BrandIconUrl { get; set; }

    /// <summary>Top-level navigation items rendered inside the collapsible sidebar.</summary>
    public IReadOnlyList<NaNavItem> Navigation { get; set; } = [];

    /// <summary>Raised when <see cref="NotifyChanged"/> is called to re-render the shell.</summary>
    public event Action? Changed;

    /// <summary>Notifies subscribed shell components that navigation or metadata changed.</summary>
    public void NotifyChanged() => Changed?.Invoke();
}
