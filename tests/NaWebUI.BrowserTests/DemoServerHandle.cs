using System.Diagnostics;
using System.Net.Http;
using System.Net.Sockets;

namespace NaWebUI.BrowserTests;

/// <summary>
/// Starts a sample web host on an ephemeral local loopback port for Playwright verification.
/// </summary>
internal sealed class DemoServerHandle : IAsyncDisposable
{
    private readonly Process _process;

    private DemoServerHandle(Process process, string baseUrl)
    {
        _process = process;
        BaseUrl = baseUrl;
    }

    public string BaseUrl { get; }

    public static async Task<DemoServerHandle> StartAsync(string relativeProjectPath, string healthPath = "/")
    {
        var repoRoot = FindRepoRoot();
        var projectPath = Path.Combine(repoRoot, relativeProjectPath);
        var port = GetFreeLoopbackPort();
        var url = $"http://127.0.0.1:{port}";

        var configArg =
#if DEBUG
            "Debug";
#else
            "Release";
#endif
        var psi = new ProcessStartInfo("dotnet", $"run --no-build -c {configArg} --project \"{projectPath}\" --urls {url}")
        {
            WorkingDirectory = repoRoot,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        psi.Environment["ASPNETCORE_ENVIRONMENT"] = "Development";

        var process = Process.Start(psi)
            ?? throw new InvalidOperationException($"Failed to launch {projectPath}");

        using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(2) };
        var deadline = DateTime.UtcNow.AddSeconds(25);
        while (DateTime.UtcNow < deadline)
        {
            if (process.HasExited)
            {
                var err = await process.StandardError.ReadToEndAsync();
                throw new InvalidOperationException($"Demo server exited prematurely ({process.ExitCode}): {err}");
            }

            try
            {
                using var resp = await http.GetAsync(url + healthPath);
                if (resp.IsSuccessStatusCode)
                {
                    return new DemoServerHandle(process, url);
                }
            }
            catch (HttpRequestException)
            {
                await Task.Delay(200);
            }
            catch (TaskCanceledException)
            {
                await Task.Delay(200);
            }
        }

        process.Kill(entireProcessTree: true);
        throw new TimeoutException($"Demo server {relativeProjectPath} did not become ready at {url}{healthPath}.");
    }

    public async ValueTask DisposeAsync()
    {
        if (!_process.HasExited)
        {
            try
            {
                _process.Kill(entireProcessTree: true);
                using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(5));
                await _process.WaitForExitAsync(cts.Token);
            }
            catch (InvalidOperationException)
            {
                // Process already exited between check and kill.
            }
            catch (OperationCanceledException)
            {
                // Best-effort shutdown deadline reached.
            }
        }

        _process.Dispose();
    }

    private static int GetFreeLoopbackPort()
    {
        using var listener = new TcpListener(System.Net.IPAddress.Loopback, 0);
        listener.Start();
        return ((System.Net.IPEndPoint)listener.LocalEndpoint).Port;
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

        throw new DirectoryNotFoundException("Could not locate NaWebUI.slnx above test binary directory.");
    }
}
