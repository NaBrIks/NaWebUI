using System.Globalization;
using System.Threading.Channels;

namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// Singleton background service simulating an embedded ESP32 controller at 1 Hz.
/// Provides thread-safe telemetry snapshots, live WS/SSE broadcasts, and fault injection.
/// </summary>
public sealed class ControllerSimulatorService : BackgroundService
{
    private const int HistoryLength = 60;
    private const int MaxEvents = 200;

    private readonly object _sync = new();
    private readonly Random _rng = new(20261228);
    private readonly List<double> _cpuTotalHistory = new(HistoryLength);
    private readonly List<double> _cpuCore0History = new(HistoryLength);
    private readonly List<double> _cpuCore1History = new(HistoryLength);
    private readonly List<int> _ramFreeHistory = new(HistoryLength);
    private readonly List<ControllerEventEntry> _events = new(MaxEvents);
    private readonly Dictionary<Guid, Channel<ControllerTelemetrySnapshot>> _subscribers = new();
    private readonly Dictionary<Guid, Action> _wsDisconnectActions = new();
    private readonly ControllerKeyStore _keyStore = new();

    private ControllerProfile _profile = ControllerProfile.Esp32S3;
    private ControllerScenario _scenario = ControllerScenario.Normal;
    private bool _paused;
    private long _seq;
    private long _uptimeSeconds;
    private int _leakBytes;
    private long _httpRequests;
    private long _wsMessagesTx;
    private long _wsMessagesRx;
    private int _sseClients;
    private long _sseEventsTx;
    private long _queueDropped;
    private int _queuePeak = 3;
    private long _force503UntilMs;
    private long _eventSeq;

    private LedState _led = new(Enabled: true, PeriodUs: 20000, DutyPercent: 35.0, FrequencyHz: 50.0);
    private StripState _strip = ControllerStripRenderer.BuildStrip(true, "RMT", "rainbow", "#2563eb", 1200, 65, 0);
    private ExperimentState _experiment = new(false, "pulse", 0, 75, 15, 0, 0, 3.1415926, null);
    private ControllerTelemetrySnapshot _currentSnapshot;

    /// <summary>Creates and seeds the deterministic controller simulator.</summary>
    public ControllerSimulatorService()
    {
        var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        for (int i = HistoryLength; i >= 1; i--)
        {
            var c0 = Math.Round(18 + 6 * Math.Sin(i * 0.25) + _rng.NextDouble() * 4, 1);
            var c1 = Math.Round(14 + 5 * Math.Cos(i * 0.2) + _rng.NextDouble() * 4, 1);
            _cpuCore0History.Add(c0);
            _cpuCore1History.Add(c1);
            _cpuTotalHistory.Add(Math.Round((c0 + c1) / 2.0, 1));
            _ramFreeHistory.Add(Math.Max(64 * 1024, _profile.InternalRamBytes - 118 * 1024 - _rng.Next(0, 6000)));
        }

        AddEventLocked("system", nowMs - 55_000, "point", "success", "Boot OK", "Simulated ESP32-S3 booted in 412 ms");
        AddEventLocked("wifi", nowMs - 48_000, "interval", "info", "STA Assoc", "Connected to simulated AP ch 6", nowMs - 42_000);
        AddEventLocked("http", nowMs - 38_000, "point", "info", "GET /info", "Client queried device passport");
        AddEventLocked("ws", nowMs - 26_000, "point", "success", "WS ready", "WebSocket endpoint armed at /ws");
        AddEventLocked("sse", nowMs - 14_000, "point", "info", "SSE ready", "Event stream armed at /api/v1/events");
        _currentSnapshot = BuildSnapshotLocked(nowMs);
    }

    /// <summary>Gets the latest telemetry snapshot.</summary>
    public ControllerTelemetrySnapshot GetSnapshot() { lock (_sync) { return _currentSnapshot; } }

    /// <summary>Increments the HTTP request counter.</summary>
    public void RecordHttpRequest() { lock (_sync) { _httpRequests++; } }

    /// <summary>Records an incoming WebSocket message.</summary>
    public void RecordWsRx() { lock (_sync) { _wsMessagesRx++; } }

    /// <summary>Records an outgoing WebSocket message.</summary>
    public void RecordWsTx() { lock (_sync) { _wsMessagesTx++; } }

    /// <summary>Increments the outgoing SSE events counter.</summary>
    public void RecordSseTx() { lock (_sync) { _sseEventsTx++; } }

    /// <summary>Returns metadata for all 4 API key slots without plaintext secrets.</summary>
    public IReadOnlyList<ApiKeySlot> GetApiKeys() { lock (_sync) { return _keyStore.GetAll(); } }

    /// <summary>Builds device passport metadata for <c>GET /api/v1/info</c>.</summary>
    public object BuildInfo()
    {
        lock (_sync)
        {
            return new
            {
                profileId = _profile.Id,
                chip = _profile.Chip,
                displayName = _profile.DisplayName,
                cores = _profile.Cores,
                cpuMhz = _profile.CpuMhz,
                internalRamBytes = _profile.InternalRamBytes,
                psramBytes = _profile.PsramBytes,
                flashBytes = _profile.FlashBytes,
                mac = _profile.MacAddress,
                ip = _profile.IpAddress,
                rssiDbm = _currentSnapshot.RssiDbm,
                firmware = _profile.FirmwareVersion,
                build = _profile.BuildStamp,
                stripDrivers = _profile.StripDrivers,
                uptimeSeconds = _uptimeSeconds
            };
        }
    }

    /// <summary>Checks whether simulated HTTP 503 fault injection is currently active.</summary>
    public bool IsForce503Active(out long remainingMs)
    {
        lock (_sync)
        {
            remainingMs = Math.Max(0, _force503UntilMs - DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
            return remainingMs > 0;
        }
    }

    /// <summary>Registers a live telemetry subscriber (WS or SSE).</summary>
    public (Guid Id, ChannelReader<ControllerTelemetrySnapshot> Reader) Subscribe(Action? disconnectAction = null)
    {
        var id = Guid.NewGuid();
        var channel = Channel.CreateBounded<ControllerTelemetrySnapshot>(new BoundedChannelOptions(8)
        {
            FullMode = BoundedChannelFullMode.DropOldest,
            SingleReader = true
        });
        lock (_sync)
        {
            _subscribers[id] = channel;
            if (disconnectAction is not null) _wsDisconnectActions[id] = disconnectAction;
            else _sseClients++;
            AddEventLocked(disconnectAction is not null ? "ws" : "sse", DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
                "point", "success", disconnectAction is not null ? "WS open" : "SSE open",
                disconnectAction is not null ? "WebSocket client connected" : "EventStream subscriber connected");
        }

        return (id, channel.Reader);
    }

    /// <summary>Unregisters a live telemetry subscriber.</summary>
    public void Unsubscribe(Guid id, bool isWs)
    {
        lock (_sync)
        {
            if (_subscribers.Remove(id, out var ch)) ch.Writer.TryComplete();
            if (isWs) _wsDisconnectActions.Remove(id);
            else if (_sseClients > 0) _sseClients--;
        }
    }

    /// <summary>Returns the current simulator control state.</summary>
    public object GetSimState()
    {
        lock (_sync)
        {
            var rem = Math.Max(0, _force503UntilMs - DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
            return new
            {
                profileId = _profile.Id,
                profileName = _profile.DisplayName,
                cores = _profile.Cores,
                scenario = ControllerTelemetryBuilder.ToWireScenario(_scenario),
                paused = _paused,
                force503Active = rem > 0,
                force503RemainingMs = rem,
                wsConnections = _wsDisconnectActions.Count,
                sseClients = _sseClients,
                seq = _seq,
                uptimeSeconds = _uptimeSeconds
            };
        }
    }

    /// <summary>Executes a simulator control command.</summary>
    public object ExecuteSimCommand(string command, string? value, int? durationMs)
    {
        List<Action>? toDrop = null;
        ControllerTelemetrySnapshot? broadcastSnap = null;

        lock (_sync)
        {
            var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            switch (command.Trim().ToLowerInvariant())
            {
                case "profile":
                    _profile = ControllerProfile.FromId(value);
                    _leakBytes = 0;
                    AddEventLocked("system", nowMs, "point", "info", _profile.Chip, $"Switched to {_profile.DisplayName}");
                    broadcastSnap = _currentSnapshot = BuildSnapshotLocked(nowMs);
                    break;
                case "scenario":
                    _scenario = ControllerTelemetryBuilder.ParseScenario(value);
                    if (_scenario != ControllerScenario.MemLeak) _leakBytes = 0;
                    var wire = ControllerTelemetryBuilder.ToWireScenario(_scenario);
                    AddEventLocked("system", nowMs, "point", _scenario == ControllerScenario.Normal ? "success" : "warning",
                        $"scen:{wire}", $"Scenario set to {wire}");
                    broadcastSnap = _currentSnapshot = BuildSnapshotLocked(nowMs);
                    break;
                case "pause":
                    _paused = string.Equals(value, "toggle", StringComparison.OrdinalIgnoreCase)
                        ? !_paused
                        : !string.Equals(value, "false", StringComparison.OrdinalIgnoreCase) && value != "0";
                    AddEventLocked("system", nowMs, "point", "info", _paused ? "Paused" : "Resumed",
                        _paused ? "Simulator ticker paused" : "Simulator ticker resumed");
                    broadcastSnap = _currentSnapshot = BuildSnapshotLocked(nowMs);
                    break;
                case "step":
                    AdvanceTickLocked(nowMs);
                    broadcastSnap = _currentSnapshot;
                    break;
                case "inject_503":
                    var ms = Math.Clamp(durationMs ?? 8000, 1000, 60000);
                    _force503UntilMs = nowMs + ms;
                    AddEventLocked("http", nowMs, "interval", "danger", "HTTP 503", $"Injected 503 for {ms / 1000}s", nowMs + ms);
                    broadcastSnap = _currentSnapshot = BuildSnapshotLocked(nowMs);
                    break;
                case "drop_ws":
                    toDrop = _wsDisconnectActions.Values.ToList();
                    AddEventLocked("ws", nowMs, "point", "danger", "WS drop", $"Forced disconnect of {toDrop.Count} WS client(s)");
                    break;
                case "reset":
                    _profile = ControllerProfile.Esp32S3;
                    _scenario = ControllerScenario.Normal;
                    _paused = false;
                    _leakBytes = 0;
                    _force503UntilMs = 0;
                    _queueDropped = 0;
                    _queuePeak = 3;
                    _experiment = _experiment with { Running = false, ElapsedSeconds = 0, StartedAtUtc = null };
                    AddEventLocked("system", nowMs, "point", "success", "Reset", "Simulator restored to normal defaults");
                    broadcastSnap = _currentSnapshot = BuildSnapshotLocked(nowMs);
                    break;
                default:
                    throw new ArgumentException($"Unknown simulator command '{command}'.");
            }
        }

        if (toDrop is not null) foreach (var action in toDrop) action();
        if (broadcastSnap is not null) Broadcast(broadcastSnap);
        return GetSimState();
    }

    /// <summary>Updates the onboard PWM LED settings.</summary>
    public LedState UpdateLed(bool? enabled, int? periodUs, double? dutyPercent)
    {
        ControllerTelemetrySnapshot snap;
        lock (_sync)
        {
            var nextPeriod = Math.Clamp(periodUs ?? _led.PeriodUs, 200, 100000);
            var nextDuty = Math.Round(Math.Clamp(dutyPercent ?? _led.DutyPercent, 0, 100), 1);
            _led = new LedState(enabled ?? _led.Enabled, nextPeriod, nextDuty, Math.Round(1_000_000.0 / nextPeriod, 1));
            var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            AddEventLocked("system", nowMs, "point", "info", "LED PWM", $"period={nextPeriod}us, duty={nextDuty:F1}%");
            snap = _currentSnapshot = BuildSnapshotLocked(nowMs);
        }

        Broadcast(snap);
        return _led;
    }

    /// <summary>Updates the WS2812 10-pixel RGB strip settings.</summary>
    public StripState UpdateStrip(bool? enabled, string? driver, string? effect, string? colorHex, int? periodMs, int? brightnessPercent)
    {
        ControllerTelemetrySnapshot snap;
        lock (_sync)
        {
            var nextDriver = string.Equals(driver, "SPI", StringComparison.OrdinalIgnoreCase) ? "SPI" : "RMT";
            var nextEffect = (effect ?? _strip.Effect).Trim().ToLowerInvariant() is "solid" or "chase" ? effect!.Trim().ToLowerInvariant() : "rainbow";
            var nextColor = ControllerStripRenderer.NormalizeHex(colorHex ?? _strip.ColorHex);
            _strip = ControllerStripRenderer.BuildStrip(
                enabled ?? _strip.Enabled, nextDriver, nextEffect, nextColor,
                Math.Clamp(periodMs ?? _strip.PeriodMs, 120, 10000),
                Math.Clamp(brightnessPercent ?? _strip.BrightnessPercent, 0, 100), _seq);
            snap = _currentSnapshot = BuildSnapshotLocked(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
        }

        Broadcast(snap);
        return _strip;
    }

    /// <summary>Starts or stops the CPU load experiment.</summary>
    public ExperimentState UpdateExperiment(string action, string? mode, int? targetCore, int? dutyPercent, int? durationSeconds)
    {
        ControllerTelemetrySnapshot snap;
        lock (_sync)
        {
            var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            if (string.Equals(action, "stop", StringComparison.OrdinalIgnoreCase))
            {
                _experiment = _experiment with { Running = false, ElapsedSeconds = 0, StartedAtUtc = null };
                AddEventLocked("system", nowMs, "point", "info", "Exp stop", "CPU load experiment stopped");
            }
            else
            {
                var nextMode = string.Equals(mode, "pi", StringComparison.OrdinalIgnoreCase) ? "pi" : "pulse";
                var nextCore = Math.Clamp(targetCore ?? 0, 0, Math.Max(0, _profile.Cores - 1));
                var nextDuty = Math.Clamp(dutyPercent ?? 75, 10, 100);
                var nextDur = Math.Clamp(durationSeconds ?? 15, 3, 120);
                var started = DateTimeOffset.UtcNow.ToString("yyyy.MM.dd HH:mm:ss", CultureInfo.InvariantCulture) + " UTC";
                _experiment = new ExperimentState(true, nextMode, nextCore, nextDuty, nextDur, 0, 0, 3.1415926, started);
                AddEventLocked("system", nowMs, "interval", "warning", $"Exp:{nextMode}", $"Core {nextCore} {nextDuty}% / {nextDur}s", nowMs + nextDur * 1000L);
            }

            snap = _currentSnapshot = BuildSnapshotLocked(nowMs);
        }

        Broadcast(snap);
        return _experiment;
    }

    /// <summary>Mutates an API key slot (create, rotate, revoke), returning secret only in this response.</summary>
    public (ApiKeySlot Slot, string? OneTimeSecret) MutateApiKey(int slotNumber, string action, string? label)
    {
        (ApiKeySlot Slot, string? OneTimeSecret) result;
        lock (_sync)
        {
            result = _keyStore.Mutate(slotNumber, action, label);
            var nowMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            var sev = string.Equals(action, "revoke", StringComparison.OrdinalIgnoreCase) ? "warning" : "success";
            AddEventLocked("security", nowMs, "point", sev, $"Key #{slotNumber} {action}", $"Slot {slotNumber} ({result.Slot.Label}) -> {result.Slot.Status}");
            _currentSnapshot = BuildSnapshotLocked(nowMs);
        }

        Broadcast(_currentSnapshot);
        return result;
    }

    /// <inheritdoc />
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            ControllerTelemetrySnapshot? snap = null;
            lock (_sync)
            {
                if (!_paused)
                {
                    AdvanceTickLocked(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
                    snap = _currentSnapshot;
                }
            }

            if (snap is not null) Broadcast(snap);
        }
    }

    private void AdvanceTickLocked(long nowMs)
    {
        _seq++;
        _uptimeSeconds++;
        if (_experiment.Running)
        {
            var elapsed = _experiment.ElapsedSeconds + 1;
            var iters = _experiment.Iterations + (_experiment.Mode == "pi" ? 120_000 : 45_000);
            var piEst = Math.Round(3.14159265 + Math.Sin(_seq) * (0.0004 / Math.Sqrt(Math.Max(1, elapsed))), 7);
            var done = elapsed >= _experiment.DurationSeconds;
            _experiment = _experiment with { Running = !done, ElapsedSeconds = elapsed, Iterations = iters, LastPiEstimate = piEst };
            if (done) AddEventLocked("system", nowMs, "point", "success", "Exp done", $"Completed {_experiment.Mode} ({iters} ops)");
        }

        if (_scenario == ControllerScenario.MemLeak) _leakBytes = Math.Min(_profile.InternalRamBytes - 165 * 1024, _leakBytes + 4096);
        if (_scenario == ControllerScenario.TxBurst && _seq % 4 == 0) { _queueDropped += _rng.Next(0, 2); AddEventLocked("tx", nowMs, "point", "warning", "TX burst", "Queue backpressure"); }
        if (_scenario == ControllerScenario.CpuSpike && _seq % 6 == 0) AddEventLocked("system", nowMs, "point", "warning", "CPU spike", "Load > 85%");
        if (_scenario == ControllerScenario.LowStack && _seq % 7 == 0) AddEventLocked("rtos", nowMs, "point", "danger", "Low stack", "net_worker < 512 B");

        _strip = ControllerStripRenderer.BuildStrip(_strip.Enabled, _strip.Driver, _strip.Effect, _strip.ColorHex, _strip.PeriodMs, _strip.BrightnessPercent, _seq);
        _currentSnapshot = BuildSnapshotLocked(nowMs);
    }

    private ControllerTelemetrySnapshot BuildSnapshotLocked(long nowMs)
    {
        var baseC0 = _scenario switch { ControllerScenario.CpuSpike => 86 + _rng.NextDouble() * 11, ControllerScenario.TxBurst => 58 + _rng.NextDouble() * 16, ControllerScenario.MemLeak => 36 + _rng.NextDouble() * 12, _ => 18 + 7 * Math.Sin(_seq * 0.23) + _rng.NextDouble() * 5 };
        var baseC1 = _scenario switch { ControllerScenario.CpuSpike => 79 + _rng.NextDouble() * 16, ControllerScenario.TxBurst => 52 + _rng.NextDouble() * 18, _ => 14 + 6 * Math.Cos(_seq * 0.19) + _rng.NextDouble() * 5 };
        if (_experiment.Running)
        {
            var bump = _experiment.DutyPercent * 0.72;
            if (_experiment.TargetCore == 0 || _profile.Cores == 1) baseC0 = Math.Min(99.5, baseC0 + bump);
            else baseC1 = Math.Min(99.5, baseC1 + bump);
        }

        var c0 = Math.Round(Math.Clamp(baseC0, 1.5, 99.8), 1);
        var c1 = Math.Round(Math.Clamp(baseC1, 1.5, 99.8), 1);
        var cores = _profile.Cores == 1 ? new[] { c0 } : new[] { c0, c1 };
        var totalCpu = Math.Round(cores.Average(), 1);
        if (_seq > 0 && !_paused) { PushHistory(_cpuCore0History, c0); PushHistory(_cpuCore1History, c1); PushHistory(_cpuTotalHistory, totalCpu); }

        var usedKernel = _profile.Cores == 1 ? 68 * 1024 : 84 * 1024;
        var usedBuffers = _scenario == ControllerScenario.TxBurst ? 42 * 1024 : 24 * 1024;
        var usedTasks = (_profile.Cores == 1 ? 30 * 1024 : 40 * 1024) + _leakBytes + _rng.Next(-1024, 2048);
        var usedTotal = Math.Clamp(usedKernel + usedBuffers + usedTasks, usedKernel, _profile.InternalRamBytes - 16 * 1024);
        var ramFree = _profile.InternalRamBytes - usedTotal;
        if (_seq > 0 && !_paused) PushHistory(_ramFreeHistory, ramFree);

        var psramFree = _profile.PsramBytes > 0 ? Math.Max(1024 * 1024, _profile.PsramBytes - (1680 * 1024 + _rng.Next(0, 65536))) : 0;
        var rssi = _scenario == ControllerScenario.WeakWifi ? -86 + _rng.Next(-6, 4) : -54 + _rng.Next(-4, 5);
        var filling = _scenario == ControllerScenario.TxBurst ? _rng.Next(4, 10) : _rng.Next(0, 3);
        var queued = _scenario == ControllerScenario.TxBurst ? _rng.Next(10, 24) : _rng.Next(0, 4);
        var active = _scenario == ControllerScenario.TxBurst ? _rng.Next(3, 8) : (_wsDisconnectActions.Count > 0 ? 1 : 0);
        if (filling + queued + active > _queuePeak) _queuePeak = filling + queued + active;

        var tasks = ControllerTelemetryBuilder.BuildTasks(_profile, _scenario, _strip, _experiment, _seq, c0, c1);
        var histCores = _profile.Cores == 1 ? new IReadOnlyList<double>[] { _cpuCore0History.ToArray() } : new IReadOnlyList<double>[] { _cpuCore0History.ToArray(), _cpuCore1History.ToArray() };
        var rem503 = Math.Max(0, _force503UntilMs - nowMs);

        return new ControllerTelemetrySnapshot(_seq, nowMs, _uptimeSeconds, _profile.Id, _profile.Chip, _profile.DisplayName, _profile.Cores,
            ControllerTelemetryBuilder.ToWireScenario(_scenario), _paused, rem503 > 0, rem503, totalCpu, cores, _cpuTotalHistory.ToArray(), histCores,
            _profile.InternalRamBytes, ramFree, usedKernel, usedBuffers, Math.Max(0, usedTotal - usedKernel - usedBuffers), _profile.PsramBytes, psramFree,
            _ramFreeHistory.ToArray(), rssi, filling, queued, active, _queuePeak, _queueDropped, _httpRequests, _wsDisconnectActions.Count,
            _wsMessagesTx, _wsMessagesRx, _sseClients, _sseEventsTx, tasks, _led, _strip, _experiment, _events.ToArray());
    }

    private void AddEventLocked(string laneId, long startMs, string kind, string status, string label, string detail, long? endMs = null)
    {
        _eventSeq++;
        _events.Add(new ControllerEventEntry($"ev-{_eventSeq}", laneId, startMs, endMs ?? startMs, kind, status, label, detail));
        if (_events.Count > MaxEvents) _events.RemoveRange(0, _events.Count - MaxEvents);
    }

    private static void PushHistory<T>(List<T> list, T value)
    {
        list.Add(value);
        if (list.Count > HistoryLength) list.RemoveAt(0);
    }

    private void Broadcast(ControllerTelemetrySnapshot snapshot)
    {
        List<Channel<ControllerTelemetrySnapshot>> targets;
        lock (_sync) { targets = _subscribers.Values.ToList(); }
        foreach (var ch in targets) ch.Writer.TryWrite(snapshot);
    }
}
