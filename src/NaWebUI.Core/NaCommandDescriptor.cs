namespace NaWebUI.Core;

/// <summary>
/// Neutral metadata and execution delegate for a discrete UI command shared across
/// built-in toolbars, ribbons, context menus, and keyboard shortcuts.
/// </summary>
public sealed class NaCommandDescriptor
{
    /// <summary>Unique logical command identifier (e.g. <c>graph.save</c>).</summary>
    public required string Id { get; init; }

    /// <summary>Optional owning group identifier.</summary>
    public string? GroupId { get; init; }

    /// <summary>Optional contextual scope (e.g. <c>graph</c>, <c>table</c>).</summary>
    public string? ContextScope { get; init; }

    /// <summary>Neutral i18n key for the command label.</summary>
    public string? TextKey { get; init; }

    /// <summary>Fallback label when <see cref="TextKey"/> is unregistered.</summary>
    public string Label { get; init; } = "";

    /// <summary>Neutral i18n key for the command description / tooltip.</summary>
    public string? DescriptionKey { get; init; }

    /// <summary>Fallback description shown inside <c>data-tooltip</c>.</summary>
    public string? Description { get; init; }

    /// <summary>Optional default polymorphic icon descriptor (overridable by presenters).</summary>
    public NaIcon? Icon { get; init; }

    /// <summary>Optional keyboard shortcut label (e.g. <c>Ctrl+S</c>).</summary>
    public string? Shortcut { get; init; }

    /// <summary>Abstract default visual importance / size hint (<c>S/M/L</c>).</summary>
    public NaCommandSize Size { get; init; } = NaCommandSize.Medium;

    /// <summary>Interaction kind.</summary>
    public NaCommandKind Kind { get; init; } = NaCommandKind.Action;

    /// <summary>Relative ordering index within the group.</summary>
    public int Order { get; init; }

    /// <summary>Optional delegate computing current checked/active state.</summary>
    public Func<bool>? IsCheckedProvider { get; init; }

    /// <summary>Optional delegate computing whether the command is currently enabled.</summary>
    public Func<bool>? IsEnabledProvider { get; init; }

    /// <summary>Optional delegate computing whether the command represents unsaved changes.</summary>
    public Func<bool>? IsDirtyProvider { get; init; }

    /// <summary>Async execution handler invoked by any presenter.</summary>
    public required Func<Task> ExecuteAsync { get; init; }

    /// <summary>Current checked/active state.</summary>
    public bool IsChecked => IsCheckedProvider?.Invoke() ?? false;

    /// <summary>Current enabled state.</summary>
    public bool IsEnabled => IsEnabledProvider?.Invoke() ?? true;

    /// <summary>Current dirty indicator.</summary>
    public bool IsDirty => IsDirtyProvider?.Invoke() ?? false;

    /// <summary>Formats an informative tooltip string including the shortcut when present.</summary>
    public string FormatTooltip(NaUiText text)
    {
        var body = text.Resolve(DescriptionKey, Description ?? text.Resolve(TextKey, Label));
        if (string.IsNullOrWhiteSpace(Shortcut))
        {
            return body;
        }

        return string.IsNullOrWhiteSpace(body) ? Shortcut : $"{body} ({Shortcut})";
    }
}
