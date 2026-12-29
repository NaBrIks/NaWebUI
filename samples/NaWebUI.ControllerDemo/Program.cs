using System.Diagnostics;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Extensions.FileProviders;
using NaWebUI.ControllerDemo.Simulator;

var builder = WebApplication.CreateBuilder(args);
if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")) &&
    !args.Any(a => a.StartsWith("--urls", StringComparison.OrdinalIgnoreCase)))
{
    builder.WebHost.UseUrls("http://127.0.0.1:5190");
}

builder.Services.AddSingleton<ControllerSimulatorService>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<ControllerSimulatorService>());

var app = builder.Build();

var jsonOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web);

var coreRoot = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, "..", "..", "core"));
if (!Directory.Exists(coreRoot))
{
    throw new DirectoryNotFoundException($"Shared NaWebUI core directory not found at '{coreRoot}'.");
}

var contentTypes = new FileExtensionContentTypeProvider();
contentTypes.Mappings[".mjs"] = "text/javascript; charset=utf-8";
contentTypes.Mappings[".woff"] = "font/woff";
contentTypes.Mappings[".woff2"] = "font/woff2";

app.UseWebSockets(new WebSocketOptions
{
    KeepAliveInterval = TimeSpan.FromSeconds(15)
});

app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(coreRoot),
    RequestPath = "/na",
    ContentTypeProvider = contentTypes
});

app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = contentTypes
});

app.MapGet("/health", (ControllerSimulatorService sim) =>
{
    var s = sim.GetSnapshot();
    return Results.Ok(new
    {
        status = "ok",
        chip = s.Chip,
        seq = s.Sequence,
        uptimeSeconds = s.UptimeSeconds,
        timestampUtc = DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ")
    });
});

app.MapGet("/api/v1/info", (ControllerSimulatorService sim) =>
{
    sim.RecordHttpRequest();
    return Results.Ok(sim.BuildInfo());
});

app.MapGet("/api/v1/summary", (ControllerSimulatorService sim) =>
{
    sim.RecordHttpRequest();
    if (sim.IsForce503Active(out var remainingMs))
    {
        return Results.Json(new
        {
            error = "service_unavailable",
            message = "Simulated HTTP 503 fault injection active",
            remainingMs
        }, statusCode: StatusCodes.Status503ServiceUnavailable);
    }

    return Results.Ok(sim.GetSnapshot());
});

app.MapGet("/api/v1/tasks", (ControllerSimulatorService sim) =>
{
    sim.RecordHttpRequest();
    var snap = sim.GetSnapshot();
    return Results.Ok(new
    {
        sequence = snap.Sequence,
        timestampMs = snap.TimestampMs,
        tasks = snap.Tasks
    });
});

app.Map("/ws", async (HttpContext context, ControllerSimulatorService sim) =>
{
    if (!context.WebSockets.IsWebSocketRequest)
    {
        context.Response.StatusCode = StatusCodes.Status400BadRequest;
        await context.Response.WriteAsJsonAsync(new { error = "WebSocket upgrade required" });
        return;
    }

    using var ws = await context.WebSockets.AcceptWebSocketAsync();
    using var linkedCts = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);
    var pageId = context.Request.Query["page_id"].ToString();

    var (subId, reader) = sim.Subscribe(() =>
    {
        linkedCts.Cancel();
    });

    var sendLock = new SemaphoreSlim(1, 1);
    async Task SendTextAsync(string payload, CancellationToken ct)
    {
        var bytes = Encoding.UTF8.GetBytes(payload);
        await sendLock.WaitAsync(ct);
        try
        {
            if (ws.State == WebSocketState.Open)
            {
                await ws.SendAsync(bytes, WebSocketMessageType.Text, endOfMessage: true, ct);
                sim.RecordWsTx();
            }
        }
        finally
        {
            sendLock.Release();
        }
    }

    var writerTask = Task.Run(async () =>
    {
        try
        {
            var initial = JsonSerializer.Serialize(new
            {
                type = "summary",
                pageId,
                data = sim.GetSnapshot()
            }, jsonOptions);
            await SendTextAsync(initial, linkedCts.Token);

            await foreach (var snap in reader.ReadAllAsync(linkedCts.Token))
            {
                var frame = JsonSerializer.Serialize(new
                {
                    type = "summary",
                    pageId,
                    data = snap
                }, jsonOptions);
                await SendTextAsync(frame, linkedCts.Token);
            }
        }
        catch (OperationCanceledException)
        {
            // Normal close or forced simulator WS drop.
        }
        catch (WebSocketException)
        {
            // Client disconnected abruptly.
        }
    });

    try
    {
        var buffer = new byte[4096];
        while (ws.State == WebSocketState.Open && !linkedCts.Token.IsCancellationRequested)
        {
            var result = await ws.ReceiveAsync(buffer, linkedCts.Token);
            if (result.MessageType == WebSocketMessageType.Close)
            {
                break;
            }

            sim.RecordWsRx();
            if (result.MessageType == WebSocketMessageType.Binary)
            {
                var copy = buffer[..result.Count];
                await sendLock.WaitAsync(linkedCts.Token);
                try
                {
                    await ws.SendAsync(copy, WebSocketMessageType.Binary, endOfMessage: result.EndOfMessage, linkedCts.Token);
                    sim.RecordWsTx();
                }
                finally
                {
                    sendLock.Release();
                }
                continue;
            }

            var incoming = Encoding.UTF8.GetString(buffer, 0, result.Count);
            string echoPayload;
            try
            {
                using var doc = JsonDocument.Parse(incoming);
                if (doc.RootElement.ValueKind == JsonValueKind.Object &&
                    doc.RootElement.TryGetProperty("type", out var tProp) &&
                    string.Equals(tProp.GetString(), "echo.request", StringComparison.OrdinalIgnoreCase))
                {
                    var reqId = doc.RootElement.TryGetProperty("id", out var idProp) ? idProp.ToString() : "";
                    var msg = doc.RootElement.TryGetProperty("payload", out var pProp) ? pProp.ToString() : "";
                    echoPayload = JsonSerializer.Serialize(new
                    {
                        type = "echo.response",
                        id = reqId,
                        payload = msg,
                        byteLength = Encoding.UTF8.GetByteCount(msg),
                        serverTimeMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                    }, jsonOptions);
                }
                else
                {
                    echoPayload = JsonSerializer.Serialize(new
                    {
                        type = "echo.response",
                        payload = incoming,
                        byteLength = result.Count,
                        serverTimeMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                    }, jsonOptions);
                }
            }
            catch (JsonException)
            {
                echoPayload = JsonSerializer.Serialize(new
                {
                    type = "echo.response",
                    payload = incoming,
                    byteLength = result.Count,
                    serverTimeMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()
                }, jsonOptions);
            }

            await SendTextAsync(echoPayload, linkedCts.Token);
        }
    }
    catch (OperationCanceledException)
    {
        // Normal cancellation / forced simulator drop.
    }
    catch (WebSocketException)
    {
        // Client closed connection unexpectedly.
    }
    finally
    {
        linkedCts.Cancel();
        sim.Unsubscribe(subId, isWs: true);
        await writerTask;
        if (ws.State is WebSocketState.Open or WebSocketState.CloseReceived)
        {
            try
            {
                await ws.CloseAsync(WebSocketCloseStatus.NormalClosure, "closed", CancellationToken.None);
            }
            catch (WebSocketException)
            {
                // Socket already aborted by remote end.
            }
        }
    }
});

app.MapGet("/api/v1/events", async (HttpContext context, ControllerSimulatorService sim) =>
{
    context.Response.Headers.ContentType = "text/event-stream; charset=utf-8";
    context.Response.Headers.CacheControl = "no-cache";
    context.Response.Headers.Connection = "keep-alive";

    var pageId = context.Request.Query["page_id"].ToString();
    var (subId, reader) = sim.Subscribe(disconnectAction: null);
    try
    {
        var initial = BuildSseDiagnostic(sim.GetSnapshot(), pageId, jsonOptions);
        await context.Response.WriteAsync($"event: diagnostic\ndata: {initial}\n\n", context.RequestAborted);
        await context.Response.Body.FlushAsync(context.RequestAborted);
        sim.RecordSseTx();

        await foreach (var snap in reader.ReadAllAsync(context.RequestAborted))
        {
            var data = BuildSseDiagnostic(snap, pageId, jsonOptions);
            await context.Response.WriteAsync($"event: diagnostic\ndata: {data}\n\n", context.RequestAborted);
            await context.Response.Body.FlushAsync(context.RequestAborted);
            sim.RecordSseTx();
        }
    }
    catch (OperationCanceledException)
    {
        // Client closed SSE stream.
    }
    finally
    {
        sim.Unsubscribe(subId, isWs: false);
    }
});

app.MapMethods("/api/v1/echo", ["GET", "POST"], async (HttpContext context, ControllerSimulatorService sim) =>
{
    var sw = Stopwatch.StartNew();
    sim.RecordHttpRequest();

    string body = string.Empty;
    if (HttpMethods.IsPost(context.Request.Method))
    {
        using var sr = new StreamReader(context.Request.Body, Encoding.UTF8);
        body = await sr.ReadToEndAsync();
    }

    var simFault = sim.IsForce503Active(out var remMs);
    sw.Stop();

    var payload = new
    {
        method = context.Request.Method,
        path = context.Request.Path.ToString(),
        query = context.Request.Query.ToDictionary(k => k.Key, v => v.Value.ToString()),
        contentType = context.Request.ContentType ?? "",
        body,
        byteLength = Encoding.UTF8.GetByteCount(body),
        serverTimeUtc = DateTimeOffset.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ"),
        elapsedMs = Math.Round(sw.Elapsed.TotalMilliseconds, 3),
        fault503Active = simFault,
        faultRemainingMs = remMs
    };

    return simFault
        ? Results.Json(payload, statusCode: StatusCodes.Status503ServiceUnavailable)
        : Results.Ok(payload);
});

app.MapPost("/api/v1/led", async (HttpContext context, ControllerSimulatorService sim) =>
{
    sim.RecordHttpRequest();
    using var doc = await JsonDocument.ParseAsync(context.Request.Body);
    var root = doc.RootElement;
    bool? enabled = root.TryGetProperty("enabled", out var e) ? e.GetBoolean() : null;
    int? periodUs = root.TryGetProperty("periodUs", out var p) ? p.GetInt32() : null;
    double? duty = root.TryGetProperty("dutyPercent", out var d) ? d.GetDouble() : null;
    return Results.Ok(sim.UpdateLed(enabled, periodUs, duty));
});

app.MapPost("/api/v1/strip", async (HttpContext context, ControllerSimulatorService sim) =>
{
    sim.RecordHttpRequest();
    using var doc = await JsonDocument.ParseAsync(context.Request.Body);
    var root = doc.RootElement;
    bool? enabled = root.TryGetProperty("enabled", out var e) ? e.GetBoolean() : null;
    string? driver = root.TryGetProperty("driver", out var dr) ? dr.GetString() : null;
    string? effect = root.TryGetProperty("effect", out var ef) ? ef.GetString() : null;
    string? color = root.TryGetProperty("colorHex", out var c) ? c.GetString() : null;
    int? periodMs = root.TryGetProperty("periodMs", out var p) ? p.GetInt32() : null;
    int? brightness = root.TryGetProperty("brightnessPercent", out var b) ? b.GetInt32() : null;
    return Results.Ok(sim.UpdateStrip(enabled, driver, effect, color, periodMs, brightness));
});

app.MapPost("/api/v1/experiments", async (HttpContext context, ControllerSimulatorService sim) =>
{
    sim.RecordHttpRequest();
    using var doc = await JsonDocument.ParseAsync(context.Request.Body);
    var root = doc.RootElement;
    string action = root.TryGetProperty("action", out var a) ? (a.GetString() ?? "start") : "start";
    string? mode = root.TryGetProperty("mode", out var m) ? m.GetString() : null;
    int? targetCore = root.TryGetProperty("targetCore", out var tc) ? tc.GetInt32() : null;
    int? duty = root.TryGetProperty("dutyPercent", out var d) ? d.GetInt32() : null;
    int? duration = root.TryGetProperty("durationSeconds", out var dur) ? dur.GetInt32() : null;
    return Results.Ok(sim.UpdateExperiment(action, mode, targetCore, duty, duration));
});

app.MapGet("/api/v1/keys", (ControllerSimulatorService sim) =>
{
    sim.RecordHttpRequest();
    return Results.Ok(new { slots = sim.GetApiKeys() });
});

app.MapPost("/api/v1/keys", async (HttpContext context, ControllerSimulatorService sim) =>
{
    sim.RecordHttpRequest();
    using var doc = await JsonDocument.ParseAsync(context.Request.Body);
    var root = doc.RootElement;
    int slot = root.TryGetProperty("slot", out var s) ? s.GetInt32() : 1;
    string action = root.TryGetProperty("action", out var a) ? (a.GetString() ?? "create") : "create";
    string? label = root.TryGetProperty("label", out var l) ? l.GetString() : null;
    try
    {
        var (updated, oneTimeSecret) = sim.MutateApiKey(slot, action, label);
        return Results.Ok(new
        {
            slot = updated,
            secret = oneTimeSecret,
            slots = sim.GetApiKeys()
        });
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapGet("/api/v1/captures", (ControllerSimulatorService sim) =>
{
    sim.RecordHttpRequest();
    return Results.Ok(new { captures = ControllerCaptureGenerator.GetManifest() });
});

app.MapGet("/api/v1/captures/{id}.svg", (string id, ControllerSimulatorService sim) =>
{
    sim.RecordHttpRequest();
    var svg = ControllerCaptureGenerator.RenderSvg(id);
    if (svg is null)
    {
        return Results.NotFound(new { error = $"Unknown capture '{id}'." });
    }

    return Results.Content(svg, "image/svg+xml; charset=utf-8");
});

app.MapGet("/sim/api/v1/state", (ControllerSimulatorService sim) =>
{
    return Results.Ok(sim.GetSimState());
});

app.MapPost("/sim/api/v1/command", async (HttpContext context, ControllerSimulatorService sim) =>
{
    using var doc = await JsonDocument.ParseAsync(context.Request.Body);
    var root = doc.RootElement;
    string command = root.TryGetProperty("command", out var c) ? (c.GetString() ?? "") : "";
    string? value = root.TryGetProperty("value", out var v) ? v.ToString() : null;
    int? durationMs = root.TryGetProperty("durationMs", out var d) ? d.GetInt32() : null;
    try
    {
        var state = sim.ExecuteSimCommand(command, value, durationMs);
        return Results.Ok(state);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.Run();

static string BuildSseDiagnostic(ControllerTelemetrySnapshot snap, string pageId, JsonSerializerOptions options)
{
    return JsonSerializer.Serialize(new
    {
        pageId,
        seq = snap.Sequence,
        timestampMs = snap.TimestampMs,
        chip = snap.Chip,
        scenario = snap.Scenario,
        cpuTotalPercent = snap.CpuTotalPercent,
        ramFreeBytes = snap.RamFreeBytes,
        rssiDbm = snap.RssiDbm,
        queueActive = snap.QueueActive,
        queueQueued = snap.QueueQueued,
        force503Active = snap.Force503Active
    }, options);
}
