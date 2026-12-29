using System.Globalization;
using System.Text.RegularExpressions;
using NaWebUI.Core;
using Xunit;

namespace NaWebUI.Tests;

public sealed partial class ThemeCatalogTests
{
    private static readonly string[] StatusGroups = ["info", "success", "warning", "danger", "neutral"];
    private static readonly string[] StatusTokens = ["fg", "bg-subtle", "border-subtle", "solid", "on-solid"];

    [Fact]
    public void CatalogContainsFourteenUniqueThemesAndMatchesCss()
    {
        Assert.Equal(14, NaThemeCatalog.All.Count);
        Assert.Equal(14, NaThemeCatalog.All.Select(t => t.Id).Distinct(StringComparer.Ordinal).Count());

        var blocks = ParseThemeBlocks();
        foreach (var theme in NaThemeCatalog.All)
        {
            Assert.True(blocks.ContainsKey(theme.Id), $"Theme '{theme.Id}' missing in core/css/na-themes.css.");
        }

        Assert.Equal(14, blocks.Count);
    }

    [Fact]
    public void EveryDarkThemeDeclaresColorSchemeDarkAndDistinctInfoAccent()
    {
        var blocks = ParseThemeBlocks();
        var darkThemes = NaThemeCatalog.All.Where(t => t.IsDark).ToArray();
        Assert.NotEmpty(darkThemes);

        foreach (var theme in darkThemes)
        {
            var body = blocks[theme.Id];
            Assert.Matches(ColorSchemeDarkRegex(), body);

            var accent = ExtractProperty(body, "--na-accent-solid");
            var info = ExtractProperty(body, "--na-info-solid");
            Assert.False(string.IsNullOrWhiteSpace(accent), $"Theme '{theme.Id}' missing --na-accent-solid.");
            Assert.False(string.IsNullOrWhiteSpace(info), $"Theme '{theme.Id}' missing --na-info-solid.");
            Assert.False(
                string.Equals(accent, info, StringComparison.OrdinalIgnoreCase),
                $"Dark theme '{theme.Id}' must keep --na-info-solid distinct from --na-accent-solid.");

            var accentRgb = ParseHexRgb(accent!);
            var infoRgb = ParseHexRgb(info!);
            var distance = Math.Sqrt(
                Math.Pow(accentRgb.R - infoRgb.R, 2) +
                Math.Pow(accentRgb.G - infoRgb.G, 2) +
                Math.Pow(accentRgb.B - infoRgb.B, 2));
            Assert.True(
                distance >= 30.0,
                $"Dark theme '{theme.Id}' --na-info-solid ({info}) is too close to --na-accent-solid ({accent}), distance={distance:F1}.");
        }
    }

    [Fact]
    public void EveryThemeDefinesAllFiveStatusGroupsWithAllFiveTokens()
    {
        var blocks = ParseThemeBlocks();
        foreach (var theme in NaThemeCatalog.All)
        {
            var body = blocks[theme.Id];
            foreach (var status in StatusGroups)
            {
                foreach (var token in StatusTokens)
                {
                    var name = $"--na-{status}-{token}";
                    var value = ExtractProperty(body, name);
                    Assert.False(
                        string.IsNullOrWhiteSpace(value),
                        $"Theme '{theme.Id}' is missing required status token '{name}'.");
                }
            }
        }
    }

    [Fact]
    public void FindOrDefaultAndByFamilyBehaveAsExpected()
    {
        Assert.Equal("cream", NaThemeCatalog.FindOrDefault("unknown-theme").Id);
        Assert.Equal("dark", NaThemeCatalog.FindOrDefault("DARK").Id);
        Assert.Equal(5, NaThemeCatalog.ByFamily(NaThemeFamily.Light).Count);
        Assert.Equal(5, NaThemeCatalog.ByFamily(NaThemeFamily.Dark).Count);
        Assert.Equal(4, NaThemeCatalog.ByFamily(NaThemeFamily.Seasonal).Count);
    }

    private static Dictionary<string, string> ParseThemeBlocks()
    {
        var cssPath = Path.Combine(FindRepoRoot(), "core", "css", "na-themes.css");
        var css = File.ReadAllText(cssPath);
        var result = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (Match match in ThemeBlockRegex().Matches(css))
        {
            result[match.Groups["id"].Value] = match.Groups["body"].Value;
        }

        return result;
    }

    private static string? ExtractProperty(string blockBody, string name)
    {
        var pattern = $@"{Regex.Escape(name)}\s*:\s*(?<val>[^;]+);";
        var match = Regex.Match(blockBody, pattern, RegexOptions.IgnoreCase);
        return match.Success ? match.Groups["val"].Value.Trim() : null;
    }

    private static (int R, int G, int B) ParseHexRgb(string hex)
    {
        var trimmed = hex.TrimStart('#');
        Assert.Equal(6, trimmed.Length);
        return (
            int.Parse(trimmed.AsSpan(0, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture),
            int.Parse(trimmed.AsSpan(2, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture),
            int.Parse(trimmed.AsSpan(4, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture));
    }

    private static string FindRepoRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            if (File.Exists(Path.Combine(dir.FullName, "NaWebUI.slnx")))
            {
                return dir.FullName;
            }

            dir = dir.Parent;
        }

        throw new DirectoryNotFoundException("Could not locate repository root containing NaWebUI.slnx.");
    }

    [GeneratedRegex(@"\[data-na-theme=""(?<id>[a-z0-9-]+)""\]\s*\{(?<body>[^}]*)\}", RegexOptions.CultureInvariant)]
    private static partial Regex ThemeBlockRegex();

    [GeneratedRegex(@"color-scheme\s*:\s*dark\s*;", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex ColorSchemeDarkRegex();
}
