namespace NaWebUI.ControllerDemo.Simulator;

/// <summary>
/// Metadata for one simulated API key slot. Never contains the plaintext secret.
/// </summary>
public sealed record ApiKeySlot(
    int Slot,
    string Label,
    string Status,
    string? Prefix,
    string? CreatedAtUtc,
    string? LastUsedAtUtc,
    int UsageCount);
