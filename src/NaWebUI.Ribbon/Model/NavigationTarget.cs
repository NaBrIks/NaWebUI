namespace NaWebUI.Ribbon;

/// <summary>
/// Navigation link target attached to a ribbon action.
/// </summary>
/// <param name="Href">Relative or absolute HTTP(S) destination URL.</param>
/// <param name="NewTab">When <c>true</c>, opens the link in a new browsing context.</param>
public sealed record NavigationTarget(string Href, bool NewTab = false)
{
    /// <summary>
    /// Verifies that <see cref="Href"/> is a safe relative path or HTTP(S) URL without userinfo or control chars.
    /// </summary>
    /// <returns><c>true</c> if the target is safe to render as a link.</returns>
    public bool IsSafe()
    {
        if (string.IsNullOrWhiteSpace(Href) ||
            Href != Href.Trim() ||
            Href.Any(char.IsControl) ||
            Href.Contains('\\') ||
            Href.StartsWith("//", StringComparison.Ordinal))
        {
            return false;
        }

        if (Href.StartsWith('/'))
        {
            return true;
        }

        if (Uri.TryCreate(Href, UriKind.Absolute, out var absolute))
        {
            return absolute.Scheme is "http" or "https" && string.IsNullOrEmpty(absolute.UserInfo);
        }

        return Uri.TryCreate(Href, UriKind.Relative, out _) &&
               !Href.Split('/', '?', '#')[0].Contains(':');
    }
}
