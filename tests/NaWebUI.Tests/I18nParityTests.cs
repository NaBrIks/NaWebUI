using System.Text.Json;
using NaWebUI.Core;
using Xunit;

namespace NaWebUI.Tests;

public sealed class I18nParityTests
{
    private static readonly string[] Locales = ["ru", "en", "de", "fr", "zh"];

    [Theory]
    [InlineData("core/i18n")]
    [InlineData("samples/NaWebUI.Gallery/wwwroot/i18n")]
    [InlineData("samples/NaWebUI.ControllerDemo/wwwroot/i18n")]
    public void AllFiveLocalesHaveIdenticalNonEmptyKeys(string relativeDir)
    {
        var repoRoot = FindRepoRoot();
        var dir = Path.Combine(repoRoot, relativeDir.Replace('/', Path.DirectorySeparatorChar));
        Assert.True(Directory.Exists(dir), $"Missing i18n directory: {dir}");

        HashSet<string>? baselineKeys = null;
        foreach (var locale in Locales)
        {
            var path = Path.Combine(dir, $"{locale}.json");
            Assert.True(File.Exists(path), $"Missing locale file: {path}");

            var bytes = File.ReadAllBytes(path);
            Assert.False(bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF,
                $"UTF-8 BOM is forbidden in {path}");

            var dict = JsonSerializer.Deserialize<Dictionary<string, string>>(bytes);
            Assert.NotNull(dict);
            Assert.True(dict!.Count > 0, $"Empty dictionary in {path}");
            Assert.All(dict, kvp => Assert.False(string.IsNullOrWhiteSpace(kvp.Value), $"Empty value for '{kvp.Key}' in {path}"));

            var keys = new HashSet<string>(dict.Keys, StringComparer.Ordinal);
            if (baselineKeys is null)
            {
                baselineKeys = keys;
            }
            else
            {
                Assert.True(
                    baselineKeys.SetEquals(keys),
                    $"Key mismatch in {path}: missing=[{string.Join(",", baselineKeys.Except(keys))}], extra=[{string.Join(",", keys.Except(baselineKeys))}]");
            }
        }
    }

    [Fact]
    public void NaUiTextLoadsEmbeddedCoreDefaultsAndSupportsDirectoryAndCustomResolver()
    {
        var text = new NaUiText("zh");
        Assert.NotEqual("Save", text.Resolve("na.graph.save", "Save"));
        Assert.NotEqual("Summer", text.Resolve("na.theme.summer", "Summer"));
        Assert.NotEqual("NaGraph Topology", text.Resolve("na.help.na-graph.title", "NaGraph Topology"));

        var galleryDir = Path.Combine(FindRepoRoot(), "samples", "NaWebUI.Gallery", "wwwroot", "i18n");
        text.LoadDirectory(galleryDir);
        Assert.Equal("概览与主题", text.Resolve("gallery.nav.home", "MISSING"));

        text.SetResolver((key, _) => key == "na.graph.save" ? "OVERRIDE" : "");
        Assert.Equal("OVERRIDE", text.Resolve("na.graph.save", "Save"));
        Assert.NotEqual("Summer", text.Resolve("na.theme.summer", "Summer"));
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

        throw new DirectoryNotFoundException("Could not locate NaWebUI.slnx from test base directory.");
    }
}
