namespace NaWebUI.Core;

/// <summary>
/// Describes a single built-in theme in the NaWebUI palette catalog.
/// </summary>
/// <param name="Id">HTML attribute value applied to <c>data-na-theme</c>.</param>
/// <param name="Family">Theme family grouping.</param>
/// <param name="NameRu">Russian display name.</param>
/// <param name="NameEn">English display name.</param>
/// <param name="IsDark">Indicates whether the theme uses a dark color scheme.</param>
/// <param name="TablerIcon">Optional Tabler icon class (<c>ti ti-*</c>) used in the appearance menu.</param>
/// <param name="SvgIcon">Optional SVG icon filename under <c>_content/NaWebUI.Core/icons/svg/</c>.</param>
public sealed record NaThemeDefinition(
    string Id,
    NaThemeFamily Family,
    string NameRu,
    string NameEn,
    bool IsDark,
    string? TablerIcon = null,
    string? SvgIcon = null);
