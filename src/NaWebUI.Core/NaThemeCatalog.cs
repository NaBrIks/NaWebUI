namespace NaWebUI.Core;

/// <summary>
/// Catalog of all 14 built-in NaWebUI themes (Light, Dark, and Seasonal families).
/// </summary>
public static class NaThemeCatalog
{
    /// <summary>
    /// All built-in theme definitions in display order.
    /// </summary>
    public static IReadOnlyList<NaThemeDefinition> All { get; } =
    [
        new("light", NaThemeFamily.Light, "Светлая", "Light", false, TablerIcon: "ti ti-sun"),
        new("cream", NaThemeFamily.Light, "Кремовая", "Cream", false, TablerIcon: "ti ti-ice-cream"),
        new("paper", NaThemeFamily.Light, "Бумага", "Paper", false, SvgIcon: "file-text.svg"),
        new("control", NaThemeFamily.Light, "Диспетчерская", "Control", false, SvgIcon: "device-desktop-analytics.svg"),
        new("office", NaThemeFamily.Light, "Офис", "Office", false, SvgIcon: "building-skyscraper.svg"),
        new("dark", NaThemeFamily.Dark, "Тёмная", "Dark", true, TablerIcon: "ti ti-moon"),
        new("emerald", NaThemeFamily.Dark, "Изумрудная", "Emerald", true, TablerIcon: "ti ti-trees"),
        new("cosmos", NaThemeFamily.Dark, "Космос", "Cosmos", true, SvgIcon: "planet.svg"),
        new("terminal", NaThemeFamily.Dark, "Терминал", "Terminal", true, SvgIcon: "terminal-2.svg"),
        new("blueprint", NaThemeFamily.Dark, "Чертёж", "Blueprint", true, SvgIcon: "ruler-measure.svg"),
        new("spring", NaThemeFamily.Seasonal, "Весна", "Spring", false, SvgIcon: "flower.svg"),
        new("summer", NaThemeFamily.Seasonal, "Лето", "Summer", false, SvgIcon: "sun.svg"),
        new("autumn", NaThemeFamily.Seasonal, "Осень", "Autumn", true, SvgIcon: "leaf.svg"),
        new("winter", NaThemeFamily.Seasonal, "Зима", "Winter", false, SvgIcon: "snowflake.svg"),
    ];

    /// <summary>
    /// Finds a theme by its identifier, falling back to <c>cream</c> if unknown.
    /// </summary>
    /// <param name="id">Theme identifier.</param>
    /// <returns>The matching theme definition.</returns>
    public static NaThemeDefinition FindOrDefault(string? id)
    {
        if (!string.IsNullOrWhiteSpace(id))
        {
            foreach (var theme in All)
            {
                if (string.Equals(theme.Id, id, StringComparison.OrdinalIgnoreCase))
                {
                    return theme;
                }
            }
        }

        return All[1];
    }

    /// <summary>
    /// Returns themes belonging to the specified family.
    /// </summary>
    /// <param name="family">Theme family.</param>
    /// <returns>Filtered theme definitions.</returns>
    public static IReadOnlyList<NaThemeDefinition> ByFamily(NaThemeFamily family) =>
        All.Where(t => t.Family == family).ToArray();
}
