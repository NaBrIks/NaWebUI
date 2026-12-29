using Microsoft.JSInterop;

namespace NaWebUI.Core;

/// <summary>
/// Scoped reactive state holding the active theme, density, panel scheme, and tooltip toggle.
/// Persists preferences in <c>localStorage</c> under <see cref="NaAppearanceOptions.StoragePrefix"/>.
/// </summary>
public sealed class NaAppearanceState
{
    private readonly NaAppearanceOptions _options;
    private readonly NaUiText _text;

    /// <summary>
    /// Initializes a new instance from configured defaults.
    /// </summary>
    /// <param name="options">Appearance defaults and storage prefix.</param>
    /// <param name="text">Shared UI language state.</param>
    public NaAppearanceState(NaAppearanceOptions options, NaUiText text)
    {
        _options = options;
        _text = text;
        Theme = NaThemeCatalog.FindOrDefault(options.DefaultTheme).Id;
        Density = options.DefaultDensity;
        FontScale = options.DefaultFontScale;
        PanelScheme = options.DefaultPanelScheme;
        TooltipsEnabled = options.DefaultTooltips;
    }

    /// <summary>Active theme identifier.</summary>
    public string Theme { get; private set; }

    /// <summary>Active spacing density mode.</summary>
    public NaDensity Density { get; private set; }

    /// <summary>Active independent font-size scale.</summary>
    public NaFontScale FontScale { get; private set; }

    /// <summary>Active panel boundary scheme.</summary>
    public NaPanelScheme PanelScheme { get; private set; }

    /// <summary>Whether declarative tooltips are enabled.</summary>
    public bool TooltipsEnabled { get; private set; }

    /// <summary>Configured storage prefix.</summary>
    public string StoragePrefix => _options.StoragePrefix;

    /// <summary>Raised whenever any appearance property changes.</summary>
    public event Action? Changed;

    /// <summary>Returns the active theme metadata.</summary>
    public NaThemeDefinition CurrentTheme => NaThemeCatalog.FindOrDefault(Theme);

    /// <summary>Returns lowercase density token (<c>nano</c>, <c>mini</c>, <c>norm</c>).</summary>
    public string DensityToken => Density switch
    {
        NaDensity.Mini => "mini",
        NaDensity.Norm => "norm",
        _ => "nano",
    };

    /// <summary>Returns lowercase font-scale token (<c>xs</c>, <c>sm</c>, <c>md</c>, <c>lg</c>, <c>xl</c>, <c>xxl</c>).</summary>
    public string FontScaleToken => FontScale switch
    {
        NaFontScale.ExtraSmall => "xs",
        NaFontScale.Small => "sm",
        NaFontScale.Large => "lg",
        NaFontScale.ExtraLarge => "xl",
        NaFontScale.Huge => "xxl",
        _ => "md",
    };

    /// <summary>Returns lowercase panel scheme token (<c>compact</c>, <c>rounded</c>, <c>square</c>).</summary>
    public string PanelSchemeToken => PanelScheme switch
    {
        NaPanelScheme.Rounded => "rounded",
        NaPanelScheme.Square => "square",
        _ => "compact",
    };

    /// <summary>Sets the active theme and optionally persists it.</summary>
    /// <param name="themeId">Theme identifier.</param>
    /// <param name="js">Optional JS runtime for persistence.</param>
    public async ValueTask SetThemeAsync(string themeId, IJSRuntime? js = null)
    {
        var resolved = NaThemeCatalog.FindOrDefault(themeId).Id;
        if (resolved == Theme)
        {
            return;
        }

        Theme = resolved;
        Changed?.Invoke();
        if (js is not null)
        {
            await WriteStorageAsync(js, "theme", Theme);
            await SyncDocumentAttributesAsync(js);
        }
    }

    /// <summary>Sets the active density and optionally persists it.</summary>
    /// <param name="density">Density value.</param>
    /// <param name="js">Optional JS runtime for persistence.</param>
    public async ValueTask SetDensityAsync(NaDensity density, IJSRuntime? js = null)
    {
        if (density == Density)
        {
            return;
        }

        Density = density;
        Changed?.Invoke();
        if (js is not null)
        {
            await WriteStorageAsync(js, "density", DensityToken);
            await SyncDocumentAttributesAsync(js);
        }
    }

    /// <summary>Sets the independent font-size scale and optionally persists it.</summary>
    /// <param name="fontScale">Font scale value.</param>
    /// <param name="js">Optional JS runtime for persistence.</param>
    public async ValueTask SetFontScaleAsync(NaFontScale fontScale, IJSRuntime? js = null)
    {
        if (fontScale == FontScale)
        {
            return;
        }

        FontScale = fontScale;
        Changed?.Invoke();
        if (js is not null)
        {
            await WriteStorageAsync(js, "fontScale", FontScaleToken);
            await SyncDocumentAttributesAsync(js);
        }
    }

    /// <summary>Sets the active panel boundary scheme and optionally persists it.</summary>
    /// <param name="scheme">Panel scheme value.</param>
    /// <param name="js">Optional JS runtime for persistence.</param>
    public async ValueTask SetPanelSchemeAsync(NaPanelScheme scheme, IJSRuntime? js = null)
    {
        if (scheme == PanelScheme)
        {
            return;
        }

        PanelScheme = scheme;
        Changed?.Invoke();
        if (js is not null)
        {
            await WriteStorageAsync(js, "panelScheme", PanelSchemeToken);
            await SyncDocumentAttributesAsync(js);
        }
    }

    /// <summary>Toggles declarative tooltips and optionally persists the setting.</summary>
    /// <param name="enabled">Whether tooltips are enabled.</param>
    /// <param name="js">Optional JS runtime for persistence.</param>
    public async ValueTask SetTooltipsAsync(bool enabled, IJSRuntime? js = null)
    {
        if (enabled == TooltipsEnabled)
        {
            return;
        }

        TooltipsEnabled = enabled;
        Changed?.Invoke();
        if (js is not null)
        {
            await WriteStorageAsync(js, "tooltips", enabled ? "true" : "false");
            await SyncDocumentAttributesAsync(js);
        }
    }

    /// <summary>Sets the UI language and persists it.</summary>
    /// <param name="language">Language code (<c>ru</c> or <c>en</c>).</param>
    /// <param name="js">Optional JS runtime for persistence.</param>
    public async ValueTask SetLanguageAsync(string language, IJSRuntime? js = null)
    {
        _text.SetLanguage(language);
        Changed?.Invoke();
        if (js is not null)
        {
            await WriteStorageAsync(js, "language", _text.Language);
            await SyncDocumentAttributesAsync(js);
        }
    }

    /// <summary>
    /// Loads persisted appearance settings from <c>localStorage</c>.
    /// </summary>
    /// <param name="js">JS runtime instance.</param>
    public async ValueTask LoadFromStorageAsync(IJSRuntime js)
    {
        var savedTheme = await ReadStorageAsync(js, "theme");
        var savedDensity = await ReadStorageAsync(js, "density");
        var savedFontScale = await ReadStorageAsync(js, "fontScale");
        var savedScheme = await ReadStorageAsync(js, "panelScheme");
        var savedTooltips = await ReadStorageAsync(js, "tooltips");
        var savedLang = await ReadStorageAsync(js, "language");

        var changed = false;
        if (!string.IsNullOrWhiteSpace(savedTheme))
        {
            var resolved = NaThemeCatalog.FindOrDefault(savedTheme).Id;
            if (resolved != Theme) { Theme = resolved; changed = true; }
        }

        if (savedDensity is "nano" or "mini" or "norm")
        {
            var d = savedDensity switch { "mini" => NaDensity.Mini, "norm" => NaDensity.Norm, _ => NaDensity.Nano };
            if (d != Density) { Density = d; changed = true; }
        }

        if (savedFontScale is "xs" or "sm" or "md" or "lg" or "xl" or "xxl")
        {
            var f = savedFontScale switch
            {
                "xs" => NaFontScale.ExtraSmall,
                "sm" => NaFontScale.Small,
                "lg" => NaFontScale.Large,
                "xl" => NaFontScale.ExtraLarge,
                "xxl" => NaFontScale.Huge,
                _ => NaFontScale.Medium,
            };
            if (f != FontScale) { FontScale = f; changed = true; }
        }

        if (savedScheme is "compact" or "rounded" or "square")
        {
            var s = savedScheme switch { "rounded" => NaPanelScheme.Rounded, "square" => NaPanelScheme.Square, _ => NaPanelScheme.Compact };
            if (s != PanelScheme) { PanelScheme = s; changed = true; }
        }

        if (savedTooltips is "true" or "false")
        {
            var t = savedTooltips == "true";
            if (t != TooltipsEnabled) { TooltipsEnabled = t; changed = true; }
        }

        if (NaLocaleCatalog.IsKnown(savedLang) && savedLang != _text.Language)
        {
            _text.SetLanguage(savedLang!);
            changed = true;
        }

        if (changed)
        {
            Changed?.Invoke();
        }

        await SyncDocumentAttributesAsync(js);
    }

    /// <summary>
    /// Synchronizes appearance attributes onto <c>document.documentElement</c> so global CSS
    /// variables (<c>html { font-size }</c>, <c>rem</c>, and top-layer <c>&lt;dialog&gt;</c> elements)
    /// reflect the active theme, density, font scale, panel scheme, and tooltip preference.
    /// </summary>
    /// <param name="js">JS runtime instance.</param>
    public async ValueTask SyncDocumentAttributesAsync(IJSRuntime js)
    {
        await NaJsInterop.TryInvokeVoidAsync(js, "document.documentElement.setAttribute", "data-na-theme", Theme);
        await NaJsInterop.TryInvokeVoidAsync(js, "document.documentElement.setAttribute", "data-na-density", DensityToken);
        await NaJsInterop.TryInvokeVoidAsync(js, "document.documentElement.setAttribute", "data-na-font-scale", FontScaleToken);
        await NaJsInterop.TryInvokeVoidAsync(js, "document.documentElement.setAttribute", "data-na-panel-scheme", PanelSchemeToken);
        await NaJsInterop.TryInvokeVoidAsync(js, "document.documentElement.setAttribute", "data-na-tooltips", TooltipsEnabled ? "true" : "false");
        await NaJsInterop.TryInvokeVoidAsync(js, "document.documentElement.setAttribute", "data-na-lang", _text.Language);
        try
        {
            await using var mod = await js.InvokeAsync<IJSObjectReference>("import", "./_content/NaWebUI.Core/js/na-dialog.mjs");
            await mod.InvokeVoidAsync("syncLocale", _text.Language);
        }
        catch (Exception ex) when (ex is JSDisconnectedException or ObjectDisposedException or TaskCanceledException or OperationCanceledException or JSException)
        {
            NaJsInterop.HandleDisconnect(ex, null, nameof(SyncDocumentAttributesAsync));
        }
    }

    private ValueTask<string?> ReadStorageAsync(IJSRuntime js, string key) =>
        NaJsInterop.TryReadStringAsync(js, "localStorage.getItem", $"{_options.StoragePrefix}.{key}");

    private ValueTask WriteStorageAsync(IJSRuntime js, string key, string value) =>
        NaJsInterop.TryInvokeVoidAsync(js, "localStorage.setItem", $"{_options.StoragePrefix}.{key}", value);
}
