namespace NaWebUI.Core;

/// <summary>
/// Configuration defaults and storage prefix for NaWebUI appearance preferences.
/// </summary>
public sealed class NaAppearanceOptions
{
    /// <summary>Prefix applied to all <c>localStorage</c> appearance keys.</summary>
    public string StoragePrefix { get; set; } = "na.ui";

    /// <summary>Default theme identifier from <see cref="NaThemeCatalog"/>.</summary>
    public string DefaultTheme { get; set; } = "cream";

    /// <summary>Default spacing density mode.</summary>
    public NaDensity DefaultDensity { get; set; } = NaDensity.Nano;

    /// <summary>Default independent font-size scale.</summary>
    public NaFontScale DefaultFontScale { get; set; } = NaFontScale.Medium;

    /// <summary>Default panel boundary scheme.</summary>
    public NaPanelScheme DefaultPanelScheme { get; set; } = NaPanelScheme.Compact;

    /// <summary>Default UI language code (<c>ru</c> or <c>en</c>).</summary>
    public string DefaultLanguage { get; set; } = "ru";

    /// <summary>Whether declarative tooltips are enabled initially.</summary>
    public bool DefaultTooltips { get; set; } = true;
}
