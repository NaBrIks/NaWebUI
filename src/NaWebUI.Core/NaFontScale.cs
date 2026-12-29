namespace NaWebUI.Core;

/// <summary>
/// Independent font-size scale axis, orthogonal to spacing <see cref="NaDensity"/>.
/// </summary>
public enum NaFontScale
{
    /// <summary>Extra-small font scale (<c>xs</c>, 12px base / 11px tables).</summary>
    ExtraSmall,

    /// <summary>Small font scale (<c>sm</c>, 13px base / 12px tables).</summary>
    Small,

    /// <summary>Default medium font scale (<c>md</c>, 14px base / 13px tables).</summary>
    Medium,

    /// <summary>Large font scale (<c>lg</c>, 16px base / 15.5px tables).</summary>
    Large,

    /// <summary>Extra-large font scale (<c>xl</c>, 24px base / 22px tables).</summary>
    ExtraLarge,

    /// <summary>Huge accessibility font scale (<c>xxl</c>, 32px base / 28px tables).</summary>
    Huge,
}
