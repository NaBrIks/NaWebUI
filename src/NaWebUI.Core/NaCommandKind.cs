namespace NaWebUI.Core;

/// <summary>
/// Interaction kind of a registered command.
/// </summary>
public enum NaCommandKind
{
    /// <summary>Stateless push action.</summary>
    Action,

    /// <summary>Boolean toggle command reflecting checked state.</summary>
    Toggle,

    /// <summary>Mutually exclusive choice inside a group.</summary>
    Radio,
}
