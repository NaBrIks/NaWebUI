using System.Diagnostics;
using Xunit;

namespace NaWebUI.Tests;

public sealed class NodeJsModulesTests
{
    [Fact]
    public void PureJavaScriptModuleTestsPass()
    {
        var repoRoot = FindRepoRoot();
        var jsDir = Path.Combine(repoRoot, "tests", "NaWebUI.Tests", "js");
        var testFiles = Directory.GetFiles(jsDir, "*.test.mjs")
            .OrderBy(static f => f, StringComparer.Ordinal)
            .ToArray();
        Assert.NotEmpty(testFiles);

        var psi = new ProcessStartInfo
        {
            FileName = "node",
            WorkingDirectory = repoRoot,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true,
        };
        psi.ArgumentList.Add("--test");
        foreach (var file in testFiles)
        {
            psi.ArgumentList.Add(file);
        }

        using var process = Process.Start(psi);
        Assert.NotNull(process);

        var stdout = process.StandardOutput.ReadToEnd();
        var stderr = process.StandardError.ReadToEnd();
        process.WaitForExit();

        Assert.True(
            process.ExitCode == 0,
            $"node --test failed with exit code {process.ExitCode}.\nSTDOUT:\n{stdout}\nSTDERR:\n{stderr}");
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
}
