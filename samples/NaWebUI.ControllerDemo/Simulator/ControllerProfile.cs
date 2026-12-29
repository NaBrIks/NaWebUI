namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// Hardware profile for the simulated embedded microcontroller target.
/// </summary>
public sealed record ControllerProfile(
    string Id,
    string Chip,
    string DisplayName,
    int Cores,
    int CpuMhz,
    int InternalRamBytes,
    int PsramBytes,
    int FlashBytes,
    string MacAddress,
    string IpAddress,
    string FirmwareVersion,
    string BuildStamp,
    string StripDrivers)
{
    /// <summary>Dual-core ESP32-S3 profile with PSRAM.</summary>
    public static readonly ControllerProfile Esp32S3 = new(
        Id: "esp32-s3",
        Chip: "ESP32-S3",
        DisplayName: "ESP32-S3 · 2 CPU · PSRAM",
        Cores: 2,
        CpuMhz: 240,
        InternalRamBytes: 320 * 1024,
        PsramBytes: 8 * 1024 * 1024,
        FlashBytes: 16 * 1024 * 1024,
        MacAddress: "7C:DF:A1:E4:2B:90",
        IpAddress: "192.168.4.1",
        FirmwareVersion: "2.4.0-sim",
        BuildStamp: "2026.12.28",
        StripDrivers: "RMT|SPI");

    /// <summary>Single-core RISC-V ESP32-C3 profile without PSRAM.</summary>
    public static readonly ControllerProfile Esp32C3 = new(
        Id: "esp32-c3",
        Chip: "ESP32-C3",
        DisplayName: "ESP32-C3 · 1 CPU",
        Cores: 1,
        CpuMhz: 160,
        InternalRamBytes: 256 * 1024,
        PsramBytes: 0,
        FlashBytes: 4 * 1024 * 1024,
        MacAddress: "84:F7:03:91:5A:14",
        IpAddress: "192.168.4.2",
        FirmwareVersion: "2.4.0-sim",
        BuildStamp: "2026.12.28",
        StripDrivers: "RMT|SPI");

    /// <summary>Resolves a hardware profile identifier, defaulting to ESP32-S3.</summary>
    public static ControllerProfile FromId(string? id)
    {
        if (string.Equals(id, "esp32-c3", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(id, "c3", StringComparison.OrdinalIgnoreCase))
        {
            return Esp32C3;
        }

        return Esp32S3;
    }
}
