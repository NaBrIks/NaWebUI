namespace NaWebUI.Core;

/// <summary>
/// Scoped service presenting modal <c>&lt;dialog&gt;</c> confirmations with zero layout shift.
/// </summary>
public sealed class NaConfirmService
{
    private TaskCompletionSource<bool>? _pending;

    /// <summary>Currently active confirmation request, or <c>null</c> when closed.</summary>
    public NaConfirmRequest? Current { get; private set; }

    /// <summary>Raised when a confirmation dialog should be opened or closed.</summary>
    public event Action? Changed;

    /// <summary>
    /// Requests confirmation from the user via <c>NaConfirmDialog</c>.
    /// </summary>
    /// <param name="request">Confirmation request details.</param>
    /// <returns><c>true</c> if confirmed; <c>false</c> if cancelled or dismissed.</returns>
    public Task<bool> ConfirmAsync(NaConfirmRequest request)
    {
        ArgumentNullException.ThrowIfNull(request);
        _pending?.TrySetResult(false);
        Current = request;
        _pending = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
        Changed?.Invoke();
        return _pending.Task;
    }

    /// <summary>
    /// Completes the active confirmation prompt with the specified result.
    /// </summary>
    /// <param name="accepted">Operator decision.</param>
    public void Complete(bool accepted)
    {
        var tcs = _pending;
        _pending = null;
        Current = null;
        Changed?.Invoke();
        tcs?.TrySetResult(accepted);
    }
}
