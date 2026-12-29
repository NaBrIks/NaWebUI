namespace NaWebUI.Core;

/// <summary>
/// Severity levels aligned with the 5-token NaWebUI semantic status palette.
/// </summary>
public enum NaSeverity
{
    /// <summary>Informational event.</summary>
    Info,

    /// <summary>Successful operation.</summary>
    Success,

    /// <summary>Warning condition.</summary>
    Warning,

    /// <summary>Error or failure condition.</summary>
    Danger,
}
