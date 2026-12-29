namespace NaWebUI.Core;

/// <summary>
/// Polymorphic icon descriptor supporting CSS icon fonts (e.g. Tabler), image/SVG assets
/// (with optional theme tinting via CSS mask), and inline SVG markup.
/// </summary>
/// <param name="Css">CSS icon class name (for example <c>ti ti-columns</c> or <c>ti-columns</c>).</param>
/// <param name="Src">Static asset URL for SVG/PNG icons.</param>
/// <param name="Svg">Inline SVG markup string for zero-request icons.</param>
/// <param name="Tint">When <c>true</c> and <see cref="Src"/> is set, tints the icon with <c>currentColor</c> using CSS <c>mask</c>.</param>
public sealed record NaIcon(
    string? Css = null,
    string? Src = null,
    string? Svg = null,
    bool Tint = true)
{
    /// <summary>Creates a CSS font icon descriptor.</summary>
    public static NaIcon FromCss(string css) => new(Css: css);

    /// <summary>Creates an asset-backed icon descriptor.</summary>
    public static NaIcon FromAsset(string src, bool tint = true) => new(Src: src, Tint: tint);

    /// <summary>Creates an inline SVG icon descriptor.</summary>
    public static NaIcon FromSvg(string svg) => new(Svg: svg);

    /// <summary>Implicitly wraps a CSS icon name as a <see cref="NaIcon"/>.</summary>
    public static implicit operator NaIcon(string css) => FromCss(css);

    /// <summary>Returns the bare Tabler class token (without <c>ti </c> prefix) when available.</summary>
    public string ToCssToken()
    {
        if (string.IsNullOrWhiteSpace(Css))
        {
            return "ti-circle";
        }

        var trimmed = Css.Trim();
        return trimmed.StartsWith("ti ", StringComparison.Ordinal) ? trimmed[3..].Trim() : trimmed;
    }
}
