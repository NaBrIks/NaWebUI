namespace NaWebUI.Core;

/// <summary>
/// Built-in UI locale catalog (<c>ru</c>, <c>en</c>, <c>de</c>, <c>fr</c>, <c>zh</c>)
/// shared by appearance menus, shell switchers, and ribbon commands.
/// </summary>
public static class NaLocaleCatalog
{
    /// <summary>All built-in demo locales with uppercase code badge and native name.</summary>
    public static IReadOnlyList<(string Code, string Label, string NativeName)> All { get; } =
    [
        ("ru", "RU", "Русский"),
        ("en", "EN", "English"),
        ("de", "DE", "Deutsch"),
        ("fr", "FR", "Français"),
        ("zh", "ZH", "中文"),
    ];

    /// <summary>Returns the next locale code in the cycle after <paramref name="current"/>.</summary>
    /// <param name="current">Active locale code.</param>
    public static string Next(string? current)
    {
        for (var i = 0; i < All.Count; i++)
        {
            if (string.Equals(All[i].Code, current, StringComparison.OrdinalIgnoreCase))
            {
                return All[(i + 1) % All.Count].Code;
            }
        }

        return All[0].Code;
    }

    /// <summary>Returns <c>true</c> if <paramref name="code"/> is a valid built-in locale code.</summary>
    /// <param name="code">Locale code to check.</param>
    public static bool IsKnown(string? code) =>
        All.Any(l => string.Equals(l.Code, code, StringComparison.OrdinalIgnoreCase));
}
