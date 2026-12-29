namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// Builds FreeRTOS task tables and converts scenario enums for the telemetry simulator.
/// </summary>
public static class ControllerTelemetryBuilder
{
    /// <summary>Parses a wire scenario identifier into <see cref="ControllerScenario"/>.</summary>
    public static ControllerScenario ParseScenario(string? raw)
    {
        return (raw ?? "normal").Trim().ToLowerInvariant() switch
        {
            "cpu_spike" => ControllerScenario.CpuSpike,
            "mem_leak" => ControllerScenario.MemLeak,
            "low_stack" => ControllerScenario.LowStack,
            "weak_wifi" => ControllerScenario.WeakWifi,
            "tx_burst" => ControllerScenario.TxBurst,
            _ => ControllerScenario.Normal
        };
    }

    /// <summary>Converts a scenario enum value to its canonical wire string.</summary>
    public static string ToWireScenario(ControllerScenario scenario)
    {
        return scenario switch
        {
            ControllerScenario.CpuSpike => "cpu_spike",
            ControllerScenario.MemLeak => "mem_leak",
            ControllerScenario.LowStack => "low_stack",
            ControllerScenario.WeakWifi => "weak_wifi",
            ControllerScenario.TxBurst => "tx_burst",
            _ => "normal"
        };
    }

    /// <summary>Constructs the simulated FreeRTOS task list with pinned IDLE tasks.</summary>
    public static IReadOnlyList<RtosTaskState> BuildTasks(
        ControllerProfile profile,
        ControllerScenario scenario,
        StripState strip,
        ExperimentState experiment,
        long seq,
        double c0,
        double c1)
    {
        var lowStack = scenario == ControllerScenario.LowStack;
        var list = new List<RtosTaskState>
        {
            new("IDLE0", "Ready", 0, 0, Math.Round(Math.Max(0.5, 100 - c0), 1), 1024, 1536, 900_000 + seq * 65, true)
        };
        if (profile.Cores > 1)
        {
            list.Add(new("IDLE1", "Ready", 0, 1, Math.Round(Math.Max(0.5, 100 - c1), 1), 1056, 1536, 880_000 + seq * 62, true));
        }

        list.AddRange(
        [
            new("httpd_srv", "Running", 5, 0, Math.Round(c0 * 0.24, 1), lowStack ? 464 : 2312, 8192, 145_200 + seq * 20, false),
            new("ws_broker", "Running", 6, profile.Cores > 1 ? 1 : 0, Math.Round(c1 * 0.22, 1), lowStack ? 392 : 1896, 6144, 128_400 + seq * 18, false),
            new("net_worker", "Blocked", 8, 0, Math.Round(c0 * 0.19, 1), lowStack ? 312 : 1640, 4096, 210_900 + seq * 31, false),
            new("sse_pump", "Ready", 4, profile.Cores > 1 ? 1 : 0, Math.Round(c1 * 0.12, 1), 1488, 4096, 74_300 + seq * 11, false),
            new("wifi_driver", "Blocked", 23, 0, Math.Round(c0 * 0.15, 1), 1920, 6144, 311_600 + seq * 40, false),
            new("led_strip", "Ready", 3, profile.Cores > 1 ? 1 : 0, Math.Round(strip.Enabled ? 2.4 : 0.2, 1), 984, 2048, 22_800 + seq * 5, false),
            new("Tmr Svc", "Blocked", 1, 0, 0.4, 1344, 2048, 19_200 + seq * 2, false),
            new("exp_load", experiment.Running ? "Running" : "Suspended", 7, experiment.TargetCore,
                experiment.Running ? Math.Round(experiment.DutyPercent * 0.68, 1) : 0.0, 2120, 4096, experiment.Iterations / 100, false)
        ]);
        return list;
    }
}
