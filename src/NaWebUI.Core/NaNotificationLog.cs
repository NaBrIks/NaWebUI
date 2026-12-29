namespace NaWebUI.Core;

/// <summary>
/// Bounded scoped log of operation results and errors displayed through a fixed indicator slot
/// and an on-demand modal <c>&lt;dialog&gt;</c> (never via toast banners or layout shifts).
/// </summary>
public sealed class NaNotificationLog
{
    private const int MaxEntries = 32;
    private readonly List<NaNotificationEntry> _entries = [];
    private long _nextId;

    /// <summary>Newest-first entries currently retained (at most 32).</summary>
    public IReadOnlyList<NaNotificationEntry> Entries => _entries;

    /// <summary>Highest severity among retained entries, or <c>null</c> when empty.</summary>
    public NaSeverity? HighestSeverity =>
        _entries.Count == 0 ? null : _entries.Max(e => e.Severity);

    /// <summary>Raised whenever entries are added or cleared.</summary>
    public event Action? Changed;

    /// <summary>
    /// Appends a new notification entry without shifting the active UI layout.
    /// </summary>
    /// <param name="severity">Entry severity level.</param>
    /// <param name="summary">Concise summary line.</param>
    /// <param name="detail">Optional diagnostic details.</param>
    public void Add(NaSeverity severity, string summary, string? detail = null)
    {
        _nextId++;
        _entries.Insert(0, new NaNotificationEntry(_nextId, DateTimeOffset.Now, severity, summary, detail));
        if (_entries.Count > MaxEntries)
        {
            _entries.RemoveRange(MaxEntries, _entries.Count - MaxEntries);
        }

        Changed?.Invoke();
    }

    /// <summary>Clears all retained entries.</summary>
    public void Clear()
    {
        if (_entries.Count == 0)
        {
            return;
        }

        _entries.Clear();
        Changed?.Invoke();
    }
}
