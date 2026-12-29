using System.Security.Cryptography;
using System.Text;
using Xunit;

namespace NaWebUI.Tests;

public sealed class CoreAssetSyncTests
{
    private static readonly string[] CoreCssFiles =
    [
        "na-primitives.css",
        "na-semantic.css",
        "na-diagram-palette.css",
        "na-themes.css",
        "na-density.css",
        "na-base.css",
    ];

    private static readonly string[] CoreJsFiles =
    [
        "na-core.mjs",
        "na-dialog.mjs",
        "na-context-menu.mjs",
        "na-commands.mjs",
    ];

    private static readonly (string Package, string? CssFile, string[] JsFiles)[] ChildPackages =
    [
        ("NaWebUI.Tooltip", null, ["na-tooltip.mjs"]),
        ("NaWebUI.Shell", "na-shell.css", ["na-shell.mjs"]),
        ("NaWebUI.Ribbon", "na-ribbon.css", ["na-ribbon.mjs"]),
        ("NaWebUI.Table", "na-table.css", ["na-table.mjs"]),
        ("NaWebUI.ImageViewer", "na-image-viewer.css", ["na-image-viewer.mjs"]),
        ("NaWebUI.Timeline", "na-timeline.css", ["na-timeline.mjs"]),
        ("NaWebUI.Graph", "na-graph.css", ["na-graph.mjs", "na-graph-editor.mjs"]),
        ("NaWebUI.Guide", "na-guide.css", ["na-guide.mjs"]),
    ];

    [Fact]
    public void AllNinePackagesSyncFromCoreWithZeroDuplicateWwwrootPaths()
    {
        var repoRoot = FindRepoRoot();
        var coreRoot = Path.Combine(repoRoot, "core");
        var mismatches = new List<string>();

        // NaWebUI.Core icons
        var iconsSrc = Path.Combine(coreRoot, "assets", "icons");
        var iconsDst = Path.Combine(repoRoot, "src", "NaWebUI.Core", "wwwroot", "icons");
        Assert.True(Directory.Exists(iconsSrc), $"Missing core icons directory: {iconsSrc}");
        foreach (var srcFile in Directory.EnumerateFiles(iconsSrc, "*", SearchOption.AllDirectories))
        {
            CompareFiles(srcFile, Path.Combine(iconsDst, Path.GetRelativePath(iconsSrc, srcFile)), mismatches);
        }

        // NaWebUI.Core i18n JSON dictionaries
        var i18nSrc = Path.Combine(coreRoot, "i18n");
        var i18nDst = Path.Combine(repoRoot, "src", "NaWebUI.Core", "wwwroot", "i18n");
        Assert.True(Directory.Exists(i18nSrc), $"Missing core i18n directory: {i18nSrc}");
        foreach (var srcFile in Directory.EnumerateFiles(i18nSrc, "*.json", SearchOption.TopDirectoryOnly))
        {
            CompareFiles(srcFile, Path.Combine(i18nDst, Path.GetFileName(srcFile)), mismatches);
        }

        // NaWebUI.Core CSS & JS (single owner of shared files)
        foreach (var css in CoreCssFiles)
        {
            CompareFiles(
                Path.Combine(coreRoot, "css", css),
                Path.Combine(repoRoot, "src", "NaWebUI.Core", "wwwroot", "css", css),
                mismatches);
        }

        foreach (var js in CoreJsFiles)
        {
            CompareFiles(
                Path.Combine(coreRoot, "js", js),
                Path.Combine(repoRoot, "src", "NaWebUI.Core", "wwwroot", "js", js),
                mismatches);
        }

        // Child packages contain ONLY their own assets with Core imports rewritten to ../../NaWebUI.Core/js/...
        foreach (var (pkg, cssFile, jsFiles) in ChildPackages)
        {
            var pkgWwwroot = Path.Combine(repoRoot, "src", pkg, "wwwroot");
            if (cssFile is not null)
            {
                CompareFiles(
                    Path.Combine(coreRoot, "css", cssFile),
                    Path.Combine(pkgWwwroot, "css", cssFile),
                    mismatches);
            }

            foreach (var jsFile in jsFiles)
            {
                CompareChildJs(
                    Path.Combine(coreRoot, "js", jsFile),
                    Path.Combine(pkgWwwroot, "js", jsFile),
                    mismatches);
            }
        }

        // Global non-duplication guard for ASP.NET Core 11 MapStaticAssets().
        var seenAssets = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var allPackages = ChildPackages.Select(p => p.Package).Prepend("NaWebUI.Core");
        foreach (var pkg in allPackages)
        {
            var pkgWwwroot = Path.Combine(repoRoot, "src", pkg, "wwwroot");
            if (!Directory.Exists(pkgWwwroot))
            {
                continue;
            }

            foreach (var file in Directory.EnumerateFiles(pkgWwwroot, "*", SearchOption.AllDirectories))
            {
                var rel = Path.GetRelativePath(pkgWwwroot, file).Replace('\\', '/');
                if (seenAssets.TryGetValue(rel, out var owner))
                {
                    mismatches.Add($"Duplicate static asset '{rel}' in both {owner} and {pkg}");
                }
                else
                {
                    seenAssets[rel] = pkg;
                }
            }
        }

        Assert.True(
            mismatches.Count == 0,
            "Asset sync mismatches detected:\n" + string.Join("\n", mismatches));
    }

    private static void CompareFiles(string sourcePath, string targetPath, List<string> mismatches)
    {
        if (!File.Exists(sourcePath))
        {
            mismatches.Add($"Missing core source: {sourcePath}");
            return;
        }

        if (!File.Exists(targetPath))
        {
            mismatches.Add($"Missing package copy: {targetPath}");
            return;
        }

        var srcHash = SHA256.HashData(File.ReadAllBytes(sourcePath));
        var dstHash = SHA256.HashData(File.ReadAllBytes(targetPath));
        if (!srcHash.AsSpan().SequenceEqual(dstHash))
        {
            mismatches.Add($"Content differs: {sourcePath} != {targetPath}");
        }
    }

    private static void CompareChildJs(string sourcePath, string targetPath, List<string> mismatches)
    {
        if (!File.Exists(sourcePath))
        {
            mismatches.Add($"Missing core source: {sourcePath}");
            return;
        }

        if (!File.Exists(targetPath))
        {
            mismatches.Add($"Missing package copy: {targetPath}");
            return;
        }

        var expected = File.ReadAllText(sourcePath, Encoding.UTF8)
            .Replace("from \"./na-core.mjs\"", "from \"../../NaWebUI.Core/js/na-core.mjs\"", StringComparison.Ordinal)
            .Replace("from \"./na-context-menu.mjs\"", "from \"../../NaWebUI.Core/js/na-context-menu.mjs\"", StringComparison.Ordinal)
            .Replace("from \"./na-commands.mjs\"", "from \"../../NaWebUI.Core/js/na-commands.mjs\"", StringComparison.Ordinal);
        var actual = File.ReadAllText(targetPath, Encoding.UTF8);
        if (!string.Equals(expected, actual, StringComparison.Ordinal))
        {
            mismatches.Add($"Child RCL JS mismatch (after Core import rewrite): {sourcePath} != {targetPath}");
        }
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
