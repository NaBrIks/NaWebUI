using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;

namespace NaWebUI.Core;

/// <summary>
/// Helper utilities for safe Blazor JS interop teardown and error-aware execution.
/// </summary>
public static class NaJsInterop
{
    /// <summary>
    /// Handles expected circuit teardown exceptions without swallowing unexpected failures.
    /// </summary>
    /// <param name="exception">Caught interop exception.</param>
    /// <param name="logger">Optional logger for debug tracing.</param>
    /// <param name="operation">Name of the JS operation being torn down.</param>
    public static void HandleDisconnect(Exception exception, ILogger? logger = null, string? operation = null)
    {
        if (exception is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            logger?.LogDebug(exception, "JS interop disconnected during {Operation}.", operation ?? "interop");
            return;
        }

        throw exception;
    }

    /// <summary>
    /// Invokes a JS function returning a string while gracefully ignoring circuit disconnects.
    /// </summary>
    /// <param name="js">JS runtime instance.</param>
    /// <param name="identifier">JS function identifier.</param>
    /// <param name="args">Arguments forwarded to JS.</param>
    /// <returns>The returned value, or <c>null</c> if the circuit disconnected.</returns>
    public static async ValueTask<string?> TryReadStringAsync(IJSRuntime js, string identifier, params object?[] args)
    {
        try
        {
            return await js.InvokeAsync<string?>(identifier, args);
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            HandleDisconnect(ex, null, identifier);
            return null;
        }
        catch (JSException)
        {
            return null;
        }
    }

    /// <summary>
    /// Invokes a void JS function while gracefully ignoring circuit disconnects.
    /// </summary>
    /// <param name="js">JS runtime instance.</param>
    /// <param name="identifier">JS function identifier.</param>
    /// <param name="args">Arguments forwarded to JS.</param>
    public static async ValueTask TryInvokeVoidAsync(IJSRuntime js, string identifier, params object?[] args)
    {
        try
        {
            await js.InvokeVoidAsync(identifier, args);
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            HandleDisconnect(ex, null, identifier);
        }
    }

    /// <summary>
    /// Disposes a JS object reference while ignoring expected circuit disconnection errors.
    /// </summary>
    /// <param name="reference">JS object reference to dispose.</param>
    public static async ValueTask DisposeSafeAsync(IJSObjectReference? reference)
    {
        if (reference is null)
        {
            return;
        }

        try
        {
            await reference.DisposeAsync();
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException)
        {
            HandleDisconnect(ex, null, "DisposeAsync");
        }
    }
}
