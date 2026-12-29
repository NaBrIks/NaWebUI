namespace NaWebUI.Ribbon;

/// <summary>
/// Serializes per-action ribbon command execution and ties invocations to a disposable lifetime token.
/// </summary>
public sealed class RibbonCommandDispatcher : IDisposable
{
    private readonly CancellationTokenSource _lifetime = new();
    private readonly HashSet<string> _busy = new(StringComparer.Ordinal);
    private readonly object _sync = new();
    private bool _disposed;

    /// <summary>
    /// Checks whether the specified action is currently executing.
    /// </summary>
    /// <param name="actionKey">Logical action key.</param>
    /// <returns><c>true</c> if an execution is in flight.</returns>
    public bool IsBusy(string actionKey)
    {
        lock (_sync)
        {
            return _busy.Contains(actionKey);
        }
    }

    /// <summary>
    /// Executes an action handler while enforcing availability, edit-mode rules, and single-flight execution per action key.
    /// </summary>
    /// <param name="invocation">Command invocation payload.</param>
    /// <param name="description">Current action metadata and state.</param>
    /// <param name="editing">Whether the ribbon is currently in edit mode.</param>
    /// <param name="handler">Asynchronous handler executing the command.</param>
    /// <param name="cancellationToken">Optional caller cancellation token.</param>
    /// <returns>The command outcome.</returns>
    public async Task<CommandResult> ExecuteAsync(
        CommandInvocation invocation,
        ActionDescription description,
        bool editing,
        Func<CommandInvocation, CancellationToken, Task<CommandResult>> handler,
        CancellationToken cancellationToken = default)
    {
        if (!string.Equals(invocation.ActionKey, description.ActionKey, StringComparison.Ordinal) ||
            !description.Visible ||
            !description.Enabled ||
            description.Busy ||
            description.Kind is RibbonControlKind.Status or RibbonControlKind.Separator ||
            (editing && !description.AllowInEdit))
        {
            return new CommandResult(false, "Action is currently unavailable.");
        }

        CancellationTokenSource token;
        lock (_sync)
        {
            if (_disposed)
            {
                return new CommandResult(false, "Ribbon dispatcher is disposed.");
            }

            if (!_busy.Add(invocation.ActionKey))
            {
                return new CommandResult(false, "Action is already running.");
            }

            token = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken, _lifetime.Token);
        }

        using (token)
        {
            try
            {
                token.Token.ThrowIfCancellationRequested();
                return await handler(invocation, token.Token);
            }
            catch (OperationCanceledException) when (token.IsCancellationRequested)
            {
                return new CommandResult(false, "Action was cancelled.");
            }
            catch (Exception ex)
            {
                return new CommandResult(false, $"Action failed: {ex.Message}");
            }
            finally
            {
                lock (_sync)
                {
                    _busy.Remove(invocation.ActionKey);
                }
            }
        }
    }

    /// <summary>
    /// Cancels all in-flight command tokens and releases underlying resources.
    /// </summary>
    public void Dispose()
    {
        lock (_sync)
        {
            if (_disposed)
            {
                return;
            }

            _disposed = true;
        }

        try
        {
            _lifetime.Cancel();
        }
        finally
        {
            _lifetime.Dispose();
        }
    }
}
