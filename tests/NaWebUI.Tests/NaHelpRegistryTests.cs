using NaWebUI.Core;
using NaWebUI.Graph;
using NaWebUI.ImageViewer;
using NaWebUI.Ribbon;
using NaWebUI.Shell;
using NaWebUI.Table;
using NaWebUI.Timeline;
using Xunit;

namespace NaWebUI.Tests;

/// <summary>
/// Verifies <see cref="NaHelpRegistry"/> lifecycle deduplication and new <see cref="NaFontScale"/> tokens.
/// </summary>
public sealed class NaHelpRegistryTests
{
    /// <summary>
    /// Ensures mounted components register deduplicated help entries, raise Changed, and unregister on Dispose.
    /// </summary>
    [Fact]
    public void Registry_Tracks_Lifecycle_And_Deduplicates_By_Key()
    {
        var registry = new NaHelpRegistry();
        var events = 0;
        registry.Changed += () => events++;

        var h1 = registry.Register(NaTableHelp.Default);
        var h2 = registry.Register(NaTableHelp.Default);
        var h3 = registry.Register(NaImageViewerHelp.Default);

        Assert.Equal(2, registry.ActiveEntries.Count);
        Assert.Equal("na-table", registry.ActiveEntries[0].Key);
        Assert.Equal("na-image-viewer", registry.ActiveEntries[1].Key);
        Assert.Equal(3, events);

        h1.Dispose();
        Assert.Equal(2, registry.ActiveEntries.Count); // second table handle keeps na-table active

        h2.Dispose();
        Assert.Single(registry.ActiveEntries);
        Assert.Equal("na-image-viewer", registry.ActiveEntries[0].Key);

        h3.Dispose();
        Assert.Empty(registry.ActiveEntries);
    }

    /// <summary>
    /// Confirms all 6 component packages expose non-empty built-in help descriptors.
    /// </summary>
    [Fact]
    public void All_Component_Packages_Provide_Default_Help()
    {
        NaComponentHelp[] all =
        [
            NaTableHelp.Default,
            NaImageViewerHelp.Default,
            NaTimelineHelp.Default,
            NaGraphHelp.Default,
            NaRibbonHelp.Default,
            NaShellHelp.Default,
        ];

        Assert.All(all, h =>
        {
            Assert.False(string.IsNullOrWhiteSpace(h.Key));
            Assert.NotEmpty(h.Sections);
            Assert.All(h.Sections, s => Assert.NotEmpty(s.Items));
        });
    }

    /// <summary>
    /// Verifies <see cref="NaFontScale.ExtraLarge"/> and <see cref="NaFontScale.Huge"/> token mapping.
    /// </summary>
    [Fact]
    public async Task AppearanceState_Maps_ExtraLarge_And_Huge_FontScale_Tokens()
    {
        var state = new NaAppearanceState(new NaAppearanceOptions(), new NaUiText("ru"));
        await state.SetFontScaleAsync(NaFontScale.ExtraLarge);
        Assert.Equal("xl", state.FontScaleToken);

        await state.SetFontScaleAsync(NaFontScale.Huge);
        Assert.Equal("xxl", state.FontScaleToken);
    }
}
