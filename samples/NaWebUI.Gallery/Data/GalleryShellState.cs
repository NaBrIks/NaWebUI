using Microsoft.JSInterop;
using NaWebUI.Core;

namespace NaWebUI.Gallery.Data;

/// <summary>
/// Scoped reactive state tracking the gallery shell mode, collapsible cheat sheet, and active ribbon tab.
/// </summary>
public sealed class GalleryShellState
{
    private readonly NaAppearanceState _appearance;
    private readonly NaUiText _text;

    /// <summary>Initializes gallery state bound to core appearance preferences.</summary>
    public GalleryShellState(NaAppearanceState appearance, NaUiText text)
    {
        _appearance = appearance;
        _text = text;
    }

    /// <summary>Active shell layout mode (Classic sidebar vs Command Ribbon).</summary>
    public GalleryShellMode Mode { get; private set; } = GalleryShellMode.Classic;

    /// <summary>Whether the right-hand cheat sheet panel is collapsed.</summary>
    public bool CheatSheetCollapsed { get; private set; }

    /// <summary>Whether the command panel of Direction B ribbon is collapsed.</summary>
    public bool RibbonCollapsed { get; private set; }

    /// <summary>Raised whenever shell mode, cheat sheet visibility, or ribbon state changes.</summary>
    public event Action? Changed;

    /// <summary>Switches between Classic Shell and Command Ribbon modes and persists the choice.</summary>
    public async ValueTask SetModeAsync(GalleryShellMode mode, IJSRuntime? js = null)
    {
        if (Mode == mode)
        {
            return;
        }

        Mode = mode;
        Changed?.Invoke();
        if (js is not null)
        {
            await NaJsInterop.TryInvokeVoidAsync(
                js,
                "localStorage.setItem",
                $"{_appearance.StoragePrefix}.shellMode",
                mode == GalleryShellMode.Ribbon ? "ribbon" : "classic");
        }
    }

    /// <summary>Toggles the collapsible right cheat sheet panel.</summary>
    public async ValueTask ToggleCheatSheetAsync(IJSRuntime? js = null)
    {
        CheatSheetCollapsed = !CheatSheetCollapsed;
        Changed?.Invoke();
        if (js is not null)
        {
            await NaJsInterop.TryInvokeVoidAsync(
                js,
                "localStorage.setItem",
                $"{_appearance.StoragePrefix}.cheatCollapsed",
                CheatSheetCollapsed ? "true" : "false");
        }
    }

    /// <summary>Toggles the command ribbon panel collapsed state.</summary>
    public void ToggleRibbonCollapsed()
    {
        RibbonCollapsed = !RibbonCollapsed;
        Changed?.Invoke();
    }

    /// <summary>Loads persisted gallery shell preferences from <c>localStorage</c>.</summary>
    public async ValueTask LoadFromStorageAsync(IJSRuntime js)
    {
        var savedMode = await NaJsInterop.TryReadStringAsync(js, "localStorage.getItem", $"{_appearance.StoragePrefix}.shellMode");
        var savedCheat = await NaJsInterop.TryReadStringAsync(js, "localStorage.getItem", $"{_appearance.StoragePrefix}.cheatCollapsed");
        var changed = false;

        if (savedMode is "ribbon" or "classic")
        {
            var next = savedMode == "ribbon" ? GalleryShellMode.Ribbon : GalleryShellMode.Classic;
            if (next != Mode)
            {
                Mode = next;
                changed = true;
            }
        }

        if (savedCheat is "true" or "false")
        {
            var collapsed = savedCheat == "true";
            if (collapsed != CheatSheetCollapsed)
            {
                CheatSheetCollapsed = collapsed;
                changed = true;
            }
        }

        if (changed)
        {
            Changed?.Invoke();
        }
    }

    /// <summary>Resets persisted appearance, table layout, and shell preferences to defaults.</summary>
    public async ValueTask ResetAllAsync(IJSRuntime js)
    {
        await _appearance.SetThemeAsync("cream", js);
        await _appearance.SetDensityAsync(NaDensity.Nano, js);
        await _appearance.SetFontScaleAsync(NaFontScale.Medium, js);
        await _appearance.SetPanelSchemeAsync(NaPanelScheme.Compact, js);
        await _appearance.SetTooltipsAsync(true, js);
        await _appearance.SetLanguageAsync("ru", js);

        Mode = GalleryShellMode.Classic;
        CheatSheetCollapsed = false;
        RibbonCollapsed = false;
        Changed?.Invoke();

        string[] keys =
        [
            $"{_appearance.StoragePrefix}.shellMode",
            $"{_appearance.StoragePrefix}.cheatCollapsed",
            $"{_appearance.StoragePrefix}.menuCollapsed",
            "na.dt.gallery.streams"
        ];
        foreach (var key in keys)
        {
            await NaJsInterop.TryInvokeVoidAsync(js, "localStorage.removeItem", key);
        }

        _ = _text;
    }
}
