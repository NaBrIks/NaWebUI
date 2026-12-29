namespace NaWebUI.Guide;

/// <summary>
/// Describes a referential integrity or duplicate-identifier error in a <see cref="NaGuideDocument"/>.
/// </summary>
public sealed record NaGuideValidationError(string Code, string Message);
