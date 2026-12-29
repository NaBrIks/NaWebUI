namespace NaWebUI.Ribbon;

/// <summary>
/// Interaction control kind rendered for a ribbon action.
/// </summary>
public enum RibbonControlKind
{
    /// <summary>Standard clickable command button or navigation link.</summary>
    Button,

    /// <summary>Two-state toggle button exposing <c>aria-pressed</c>.</summary>
    Toggle,

    /// <summary>Single-line text input emitting its updated value.</summary>
    TextInput,

    /// <summary>Numeric input supporting optional <c>Min</c>, <c>Max</c>, and <c>Step</c>.</summary>
    NumberInput,

    /// <summary>Dropdown selection bound to <see cref="ActionDescription.Choices"/>.</summary>
    Select,

    /// <summary>Inline segmented choice group bound to <see cref="ActionDescription.Choices"/>.</summary>
    Choice,

    /// <summary>Non-interactive visual divider.</summary>
    Separator,

    /// <summary>Read-only status indicator.</summary>
    Status
}
