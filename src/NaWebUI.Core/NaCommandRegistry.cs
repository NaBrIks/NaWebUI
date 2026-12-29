namespace NaWebUI.Core;

/// <summary>
/// Scoped registry for discrete commands, group metadata, and mounted/focused context scopes
/// (enabling contextual ribbon tabs, unified context menus, and synchronized toolbars).
/// </summary>
public sealed class NaCommandRegistry
{
    private readonly Dictionary<string, NaCommandGroupDescriptor> _groups = new(StringComparer.Ordinal);
    private readonly Dictionary<string, NaCommandDescriptor> _commands = new(StringComparer.Ordinal);
    private readonly HashSet<string> _mountedScopes = new(StringComparer.Ordinal);
    private string? _focusedScope;

    /// <summary>Raised whenever commands, groups, scopes, or command states change.</summary>
    public event Action? Changed;

    /// <summary>Currently focused context scope, or <c>null</c>.</summary>
    public string? FocusedScope => _focusedScope;

    /// <summary>Registers a command group and returns a disposable handle that unregisters it.</summary>
    public IDisposable RegisterGroup(NaCommandGroupDescriptor group)
    {
        _groups[group.Id] = group;
        Changed?.Invoke();
        return new Token(() =>
        {
            if (_groups.TryGetValue(group.Id, out var cur) && ReferenceEquals(cur, group))
            {
                _groups.Remove(group.Id);
                Changed?.Invoke();
            }
        });
    }

    /// <summary>Registers a command and returns a disposable handle that unregisters it.</summary>
    public IDisposable RegisterCommand(NaCommandDescriptor command)
    {
        _commands[command.Id] = command;
        Changed?.Invoke();
        return new Token(() =>
        {
            if (_commands.TryGetValue(command.Id, out var cur) && ReferenceEquals(cur, command))
            {
                _commands.Remove(command.Id);
                Changed?.Invoke();
            }
        });
    }

    /// <summary>Marks a contextual scope as mounted or unmounted and returns a cleanup handle.</summary>
    public IDisposable RegisterMountedScope(string scope)
    {
        _mountedScopes.Add(scope);
        Changed?.Invoke();
        return new Token(() =>
        {
            if (_mountedScopes.Remove(scope))
            {
                if (string.Equals(_focusedScope, scope, StringComparison.Ordinal))
                {
                    _focusedScope = null;
                }

                Changed?.Invoke();
            }
        });
    }

    /// <summary>Updates the currently focused context scope.</summary>
    public void SetFocusedScope(string? scope)
    {
        if (string.Equals(_focusedScope, scope, StringComparison.Ordinal))
        {
            return;
        }

        _focusedScope = scope;
        Changed?.Invoke();
    }

    /// <summary>Checks whether the specified contextual scope is currently mounted.</summary>
    public bool IsScopeMounted(string scope) => _mountedScopes.Contains(scope);

    /// <summary>Returns registered groups ordered by <see cref="NaCommandGroupDescriptor.Order"/>.</summary>
    public IReadOnlyList<NaCommandGroupDescriptor> GetGroups(string? scope = null) =>
        _groups.Values
            .Where(g => scope is null || string.Equals(g.ContextScope, scope, StringComparison.Ordinal))
            .OrderBy(g => g.Order)
            .ThenBy(g => g.Id, StringComparer.Ordinal)
            .ToArray();

    /// <summary>Returns registered commands ordered by <see cref="NaCommandDescriptor.Order"/>.</summary>
    public IReadOnlyList<NaCommandDescriptor> GetCommands(string? scope = null) =>
        _commands.Values
            .Where(c => scope is null || string.Equals(c.ContextScope, scope, StringComparison.Ordinal))
            .OrderBy(c => c.Order)
            .ThenBy(c => c.Id, StringComparer.Ordinal)
            .ToArray();

    /// <summary>Looks up a registered command by identifier.</summary>
    public bool TryGetCommand(string id, out NaCommandDescriptor command) =>
        _commands.TryGetValue(id, out command!);

    /// <summary>Executes a registered command if it exists and is enabled.</summary>
    public async Task<bool> ExecuteAsync(string id)
    {
        if (!_commands.TryGetValue(id, out var cmd) || !cmd.IsEnabled)
        {
            return false;
        }

        await cmd.ExecuteAsync();
        Changed?.Invoke();
        return true;
    }

    /// <summary>Notifies presenters that command checked/enabled/dirty states changed.</summary>
    public void NotifyStateChanged() => Changed?.Invoke();

    private sealed class Token(Action onDispose) : IDisposable
    {
        private Action? _onDispose = onDispose;

        public void Dispose() => Interlocked.Exchange(ref _onDispose, null)?.Invoke();
    }
}
