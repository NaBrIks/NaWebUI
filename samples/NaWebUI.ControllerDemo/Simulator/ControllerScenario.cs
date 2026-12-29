namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// Telemetry simulation scenario controlling load, memory, stack, Wi-Fi, and TX queue behavior.
/// </summary>
public enum ControllerScenario
{
    /// <summary>Baseline healthy operation.</summary>
    Normal,

    /// <summary>Sustained CPU spike across active cores.</summary>
    CpuSpike,

    /// <summary>Gradual heap leak lowering free internal RAM.</summary>
    MemLeak,

    /// <summary>Reduced task stack high-water mark below 512 B.</summary>
    LowStack,

    /// <summary>Weak Wi-Fi signal with elevated RSSI attenuation.</summary>
    WeakWifi,

    /// <summary>High-frequency TX queue burst with queued/active backlog.</summary>
    TxBurst
}
