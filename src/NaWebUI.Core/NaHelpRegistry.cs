namespace NaWebUI.Core;

/// <summary>
/// Scoped registry tracking <see cref="NaComponentHelp"/> descriptors for currently mounted NaWebUI components.
/// Components register automatically when rendered and unregister on disposal, enabling dynamic help docks and dialogs.
/// </summary>
public sealed class NaHelpRegistry
{
    private readonly List<RegistrationEntry> _entries = [];
    private readonly Lock _gate = new();
    private long _nextToken;

    /// <summary>Raised whenever active component help registrations change.</summary>
    public event Action? Changed;

    /// <summary>
    /// Returns active component help descriptors deduplicated by <see cref="NaComponentHelp.Key"/>
    /// in registration order.
    /// </summary>
    public IReadOnlyList<NaComponentHelp> ActiveEntries
    {
        get
        {
            lock (_gate)
            {
                var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                var result = new List<NaComponentHelp>();
                foreach (var entry in _entries)
                {
                    if (seen.Add(entry.Help.Key))
                    {
                        result.Add(entry.Help);
                    }
                }

                return result;
            }
        }
    }

    /// <summary>
    /// Registers a component help descriptor until the returned handle is disposed.
    /// </summary>
    /// <param name="help">Help descriptor to register.</param>
    /// <returns>Disposable handle that removes this registration.</returns>
    public IDisposable Register(NaComponentHelp help)
    {
        ArgumentNullException.ThrowIfNull(help);
        long token;
        lock (_gate)
        {
            token = ++_nextToken;
            _entries.Add(new RegistrationEntry(token, help));
        }

        Changed?.Invoke();
        return new UnregisterHandle(this, token);
    }

    private void Unregister(long token)
    {
        var removed = false;
        lock (_gate)
        {
            var idx = _entries.FindIndex(e => e.Token == token);
            if (idx >= 0)
            {
                _entries.RemoveAt(idx);
                removed = true;
            }
        }

        if (removed)
        {
            Changed?.Invoke();
        }
    }

    private readonly record struct RegistrationEntry(long Token, NaComponentHelp Help);

    private sealed class UnregisterHandle(NaHelpRegistry owner, long token) : IDisposable
    {
        private int _disposed;

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _disposed, 1) == 0)
            {
                owner.Unregister(token);
            }
        }
    }
}
