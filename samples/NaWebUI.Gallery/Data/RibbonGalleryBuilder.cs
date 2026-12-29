using NaWebUI.Core;
using NaWebUI.Ribbon;

namespace NaWebUI.Gallery.Data;

/// <summary>
/// Builds the <see cref="RibbonDocument"/> and <see cref="ActionDescription"/> set for Direction B (<c>NaRibbon</c>).
/// </summary>
public static class RibbonGalleryBuilder
{
    /// <summary>Maps a relative URL path to the corresponding ribbon tab identifier.</summary>
    public static string TabIdForRoute(string relativePath)
    {
        var path = "/" + relativePath.Trim('/').Split('?', '#')[0].ToLowerInvariant();
        return path switch
        {
            "/table" => "tab-table",
            "/images" => "tab-images",
            "/timeline" => "tab-timeline",
            "/graph" => "tab-graph",
            "/guide" => "tab-guide",
            "/settings" => "tab-settings",
            _ => "tab-home"
        };
    }

    /// <summary>Constructs the projected <see cref="RibbonView"/> localized using <see cref="NaUiText"/>.</summary>
    public static RibbonView BuildView(
        NaUiText text,
        NaAppearanceState appearance,
        bool cheatCollapsed,
        bool ribbonCollapsed,
        string activeTabId,
        NaCommandRegistry? commands = null)
    {
        var lightThemes = NaThemeCatalog.ByFamily(NaThemeFamily.Light)
            .Select(t => new RibbonPlacement($"it-theme-{t.Id}", $"theme.{t.Id}", Size: RibbonSize.Small));
        var darkThemes = NaThemeCatalog.ByFamily(NaThemeFamily.Dark)
            .Select(t => new RibbonPlacement($"it-theme-{t.Id}", $"theme.{t.Id}", Size: RibbonSize.Small));
        var seasonalThemes = NaThemeCatalog.ByFamily(NaThemeFamily.Seasonal)
            .Select(t => new RibbonPlacement($"it-theme-{t.Id}", $"theme.{t.Id}", Size: RibbonSize.Small));
        RibbonPlacement[] themeItems =
        [
            .. lightThemes,
            new("sep-theme-dark", "theme.sep.dark", Size: RibbonSize.Large, StartNewColumn: true),
            .. darkThemes,
            new("sep-theme-seasonal", "theme.sep.seasonal", Size: RibbonSize.Large, StartNewColumn: true),
            .. seasonalThemes,
        ];

        var graphGroups = new List<RibbonGroup>
        {
            new(
                "grp-gv-main",
                text.Resolve("gallery.ribbon.grpTopology", "Topology"),
                [
                    new("it-gv-open", "nav.graph", Size: RibbonSize.Large),
                    new("it-gv-note", "demo.graphTip", Size: RibbonSize.Medium)
                ])
        };
        var graphActions = new List<ActionDescription>();
        if (commands is not null && commands.IsScopeMounted("graph"))
        {
            foreach (var grp in commands.GetGroups("graph"))
            {
                var grpCmds = commands.GetCommands("graph").Where(c => c.GroupId == grp.Id).ToArray();
                if (grpCmds.Length == 0) continue;
                graphGroups.Add(new RibbonGroup(
                    grp.Id,
                    text.Resolve(grp.TextKey, grp.Label ?? grp.Id),
                    grpCmds.Select(c => new RibbonPlacement(
                        $"it-{c.Id}",
                        c.Id,
                        Size: c.Size switch
                        {
                            NaCommandSize.Large => RibbonSize.Large,
                            NaCommandSize.Small => RibbonSize.Small,
                            _ => RibbonSize.Medium
                        })).ToArray()));
                foreach (var c in grpCmds)
                {
                    graphActions.Add(new ActionDescription(
                        c.Id,
                        text.Resolve(c.TextKey, c.Label),
                        c.Icon?.ToCssToken() ?? "ti-circle",
                        c.FormatTooltip(text),
                        Kind: c.Kind is NaCommandKind.Toggle or NaCommandKind.Radio ? RibbonControlKind.Toggle : RibbonControlKind.Button,
                        Checked: c.IsChecked,
                        Enabled: c.IsEnabled));
                }
            }
        }

        var doc = new RibbonDocument
        {
            Tabs =
            [
                new RibbonTab(
                    "tab-home",
                    text.Resolve("gallery.nav.homeShort", "Overview"),
                    [
                        new RibbonGroup(
                            "grp-home-nav",
                            text.Resolve("gallery.ribbon.grpNavigation", "Navigation"),
                            [
                                new("it-home", "nav.home", Size: RibbonSize.Large),
                                new("it-table", "nav.table", Size: RibbonSize.Large),
                                new("it-images", "nav.images", Size: RibbonSize.Large)
                            ]),
                        new RibbonGroup(
                            "grp-home-shift",
                            text.Resolve("gallery.ribbon.grpZeroShift", "Zero-shift"),
                            [
                                new("it-sim-err", "demo.error", Size: RibbonSize.Medium),
                                new("it-sim-ok", "demo.success", Size: RibbonSize.Medium),
                                new("it-sim-dlg", "demo.confirm", Size: RibbonSize.Medium)
                            ])
                    ],
                    ActivationKey: "nav.home",
                    Alignment: RibbonTabAlignment.Start),
                new RibbonTab(
                    "tab-table",
                    text.Resolve("gallery.nav.tableShort", "Table"),
                    [
                        new RibbonGroup(
                            "grp-tbl-main",
                            text.Resolve("gallery.ribbon.grpStreams", "Streams"),
                            [
                                new("it-tbl-open", "nav.table", Size: RibbonSize.Large),
                                new("it-tbl-note", "demo.tableTip", Size: RibbonSize.Medium)
                            ])
                    ],
                    ActivationKey: "nav.table",
                    Alignment: RibbonTabAlignment.Start),
                new RibbonTab(
                    "tab-images",
                    text.Resolve("gallery.nav.images", "Images"),
                    [
                        new RibbonGroup(
                            "grp-img-main",
                            text.Resolve("gallery.ribbon.grpCompare", "Compare"),
                            [
                                new("it-img-open", "nav.images", Size: RibbonSize.Large),
                                new("it-img-note", "demo.imageTip", Size: RibbonSize.Medium)
                            ])
                    ],
                    ActivationKey: "nav.images",
                    Alignment: RibbonTabAlignment.Start),
                new RibbonTab(
                    "tab-timeline",
                    text.Resolve("gallery.nav.timeline", "Timeline"),
                    [
                        new RibbonGroup(
                            "grp-tl-main",
                            text.Resolve("gallery.ribbon.grpEvents", "Events"),
                            [
                                new("it-tl-open", "nav.timeline", Size: RibbonSize.Large),
                                new("it-tl-note", "demo.timelineTip", Size: RibbonSize.Medium)
                            ])
                    ],
                    ActivationKey: "nav.timeline",
                    Alignment: RibbonTabAlignment.Start),
                new RibbonTab(
                    "tab-graph",
                    text.Resolve("gallery.nav.graph", "Graph"),
                    graphGroups.ToArray(),
                    ActivationKey: "nav.graph",
                    Alignment: RibbonTabAlignment.Start),
                new RibbonTab(
                    "tab-guide",
                    text.Resolve("gallery.nav.guideShort", "Guides"),
                    [
                        new RibbonGroup(
                            "grp-gd-main",
                            text.Resolve("gallery.ribbon.grpStands", "Stands"),
                            [
                                new("it-gd-open", "nav.guide", Size: RibbonSize.Large),
                                new("it-gd-note", "demo.guideTip", Size: RibbonSize.Medium)
                            ])
                    ],
                    ActivationKey: "nav.guide",
                    Alignment: RibbonTabAlignment.Start),
                // Empty tab intentionally kept with zero groups to verify constant --na-rk-panel-size (0px jump).
                new RibbonTab(
                    "tab-empty",
                    text.Resolve("gallery.ribbon.tabEmpty", "Empty"),
                    [],
                    Alignment: RibbonTabAlignment.Start),
                new RibbonTab(
                    "tab-appearance",
                    text.Resolve("gallery.ribbon.tabAppearance", "Appearance"),
                    [
                        new RibbonGroup(
                            "grp-app-themes",
                            text.Resolve("gallery.ribbon.grpTheme", "Theme"),
                            themeItems),
                        new RibbonGroup(
                            "grp-app-density",
                            text.Resolve("gallery.ribbon.grpDensity", "Density"),
                            [
                                new("it-den-nano", "density.nano", Size: RibbonSize.Small),
                                new("it-den-mini", "density.mini", Size: RibbonSize.Small),
                                new("it-den-norm", "density.norm", Size: RibbonSize.Small)
                            ]),
                        new RibbonGroup(
                            "grp-app-font",
                            text.Resolve("gallery.ribbon.grpFont", "Font"),
                            [
                                new("it-fnt-xs", "font.xs", Size: RibbonSize.Small),
                                new("it-fnt-sm", "font.sm", Size: RibbonSize.Small),
                                new("it-fnt-md", "font.md", Size: RibbonSize.Small),
                                new("it-fnt-lg", "font.lg", Size: RibbonSize.Small),
                                new("it-fnt-xl", "font.xl", Size: RibbonSize.Small),
                                new("it-fnt-xxl", "font.xxl", Size: RibbonSize.Small)
                            ]),
                        new RibbonGroup(
                            "grp-app-panels",
                            text.Resolve("gallery.ribbon.grpPanels", "Panels & Hints"),
                            [
                                new("it-sch-compact", "scheme.compact", Size: RibbonSize.Small),
                                new("it-sch-rounded", "scheme.rounded", Size: RibbonSize.Small),
                                new("it-sch-square", "scheme.square", Size: RibbonSize.Small),
                                new("it-tips-toggle", "tooltips.toggle", Size: RibbonSize.Small)
                            ]),
                        new RibbonGroup(
                            "grp-app-lang",
                            text.Resolve("na.appearance.language", "Language"),
                            NaLocaleCatalog.All
                                .Select(l => new RibbonPlacement($"it-lang-{l.Code}", $"lang.{l.Code}", Size: RibbonSize.Small))
                                .ToArray())
                    ],
                    Alignment: RibbonTabAlignment.End),
                new RibbonTab(
                    "tab-settings",
                    text.Resolve("gallery.ribbon.tabSystem", "System"),
                    [
                        new RibbonGroup(
                            "grp-sys-shell",
                            text.Resolve("gallery.ribbon.grpShell", "Shell"),
                            [
                                new("it-sys-settings", "nav.settings", Size: RibbonSize.Large),
                                new("it-sys-classic", "shell.classic", Size: RibbonSize.Medium),
                                new("it-sys-cheat", "shell.cheat", Size: RibbonSize.Medium),
                                new("it-sys-collapse", "shell.ribbonCollapse", Size: RibbonSize.Medium)
                            ])
                    ],
                    ActivationKey: "nav.settings",
                    Alignment: RibbonTabAlignment.End)
            ]
        };

        List<ActionDescription> actions =
        [
            new("nav.home", text.Resolve("gallery.nav.home", "Overview & Themes"), "ti-layout-dashboard", text.Resolve("gallery.nav.homeTip", "Overview and 14 themes"), Checked: activeTabId == "tab-home"),
            new("nav.table", text.Resolve("gallery.nav.tableShort", "Table"), "ti-table", text.Resolve("gallery.nav.tableTip", "NaDataTable: 32 rows"), Checked: activeTabId == "tab-table"),
            new("nav.images", text.Resolve("gallery.nav.images", "Images"), "ti-photo-scan", text.Resolve("gallery.nav.imagesTip", "NaImageViewer: compare"), Checked: activeTabId == "tab-images"),
            new("nav.timeline", text.Resolve("gallery.nav.timeline", "Timeline"), "ti-timeline-event", text.Resolve("gallery.nav.timelineTip", "NaTimeline + frame sync"), Checked: activeTabId == "tab-timeline"),
            new("nav.graph", text.Resolve("gallery.nav.graph", "Graph"), "ti-topology-star-3", text.Resolve("gallery.nav.graphTip", "NaGraph: 5 layouts"), Checked: activeTabId == "tab-graph"),
            new("nav.guide", text.Resolve("gallery.nav.guide", "Help Guides"), "ti-map-2", text.Resolve("gallery.nav.guideTip", "NaGuide: 4 interactive guides"), Checked: activeTabId == "tab-guide"),
            new("nav.settings", text.Resolve("gallery.nav.settings", "Settings"), "ti-settings", text.Resolve("gallery.nav.settingsTip", "Packages and reset"), Checked: activeTabId == "tab-settings"),

            new("demo.error", text.Resolve("gallery.demo.error", "API Error"), "ti-alert-circle", text.Resolve("gallery.demo.errorTip", "Log error in footer slot with 0px shift")),
            new("demo.success", text.Resolve("gallery.demo.success", "Success"), "ti-circle-check", text.Resolve("gallery.demo.successTip", "Log success without toast banner")),
            new("demo.confirm", text.Resolve("gallery.demo.confirm", "Confirm"), "ti-help-circle", text.Resolve("gallery.demo.confirmTip", "Open modal <dialog> confirmation")),

            new("demo.tableTip", text.Resolve("gallery.demo.tableTip", "Shift+border"), "ti-arrows-horizontal", text.Resolve("gallery.demo.tableTipHint", "Shift-drag resizes a single column"), Kind: RibbonControlKind.Status),
            new("demo.imageTip", text.Resolve("gallery.demo.imageTip", "Space: Blink"), "ti-eye", text.Resolve("gallery.demo.imageTipHint", "Space in Overlay mode blinks A and B"), Kind: RibbonControlKind.Status),
            new("demo.timelineTip", text.Resolve("gallery.demo.timelineTip", "Scrubbing"), "ti-pointer", text.Resolve("gallery.demo.timelineTipHint", "Drag top ruler to sync frame"), Kind: RibbonControlKind.Status),
            new("demo.graphTip", text.Resolve("gallery.demo.graphTip", "1-hop focus"), "ti-focus-2", text.Resolve("gallery.demo.graphTipHint", "Click node to isolate 1-hop neighbors"), Kind: RibbonControlKind.Status),
            new("demo.guideTip", text.Resolve("gallery.demo.guideTip", "Flow FX"), "ti-player-play", text.Resolve("gallery.demo.guideTipHint", "Click a card to play marching ants and comet"), Kind: RibbonControlKind.Status),

            new("density.nano", "Nano", "ti-baseline-density-small", text.Resolve("gallery.ribbon.densityNanoTip", "Ultra-compact density (gaps and rows only)"), Kind: RibbonControlKind.Toggle, Checked: appearance.Density == NaDensity.Nano),
            new("density.mini", "Mini", "ti-baseline-density-medium", text.Resolve("gallery.ribbon.densityMiniTip", "Compact density"), Kind: RibbonControlKind.Toggle, Checked: appearance.Density == NaDensity.Mini),
            new("density.norm", "Norm", "ti-baseline-density-large", text.Resolve("gallery.ribbon.densityNormTip", "Normal density"), Kind: RibbonControlKind.Toggle, Checked: appearance.Density == NaDensity.Norm),

            new("font.xs", "12px", "ti-typography", text.Resolve("gallery.ribbon.fontXsTip", "Small font (12px)"), Kind: RibbonControlKind.Toggle, Checked: appearance.FontScale == NaFontScale.ExtraSmall),
            new("font.sm", "13px", "ti-typography", text.Resolve("gallery.ribbon.fontSmTip", "Compact font (13px)"), Kind: RibbonControlKind.Toggle, Checked: appearance.FontScale == NaFontScale.Small),
            new("font.md", "14px", "ti-typography", text.Resolve("gallery.ribbon.fontMdTip", "Default font (14px)"), Kind: RibbonControlKind.Toggle, Checked: appearance.FontScale == NaFontScale.Medium),
            new("font.lg", "16px", "ti-typography", text.Resolve("gallery.ribbon.fontLgTip", "Large font (16px)"), Kind: RibbonControlKind.Toggle, Checked: appearance.FontScale == NaFontScale.Large),
            new("font.xl", "24px", "ti-typography", text.Resolve("gallery.ribbon.fontXlTip", "Extra-large font (24px)"), Kind: RibbonControlKind.Toggle, Checked: appearance.FontScale == NaFontScale.ExtraLarge),
            new("font.xxl", "32px", "ti-typography", text.Resolve("gallery.ribbon.fontXxlTip", "Huge font (32px)"), Kind: RibbonControlKind.Toggle, Checked: appearance.FontScale == NaFontScale.Huge),

            new("scheme.compact", text.Resolve("gallery.ribbon.schemeCompact", "Compact"), "ti-border-none", text.Resolve("gallery.ribbon.schemeCompactTip", "Compact borderless panels"), Kind: RibbonControlKind.Toggle, Checked: appearance.PanelScheme == NaPanelScheme.Compact),
            new("scheme.rounded", text.Resolve("gallery.ribbon.schemeRounded", "Rounded"), "ti-border-corners", text.Resolve("gallery.ribbon.schemeRoundedTip", "Rounded panel cards"), Kind: RibbonControlKind.Toggle, Checked: appearance.PanelScheme == NaPanelScheme.Rounded),
            new("scheme.square", text.Resolve("gallery.ribbon.schemeSquare", "Square"), "ti-square", text.Resolve("gallery.ribbon.schemeSquareTip", "Square panel borders"), Kind: RibbonControlKind.Toggle, Checked: appearance.PanelScheme == NaPanelScheme.Square),
            new("tooltips.toggle", text.Resolve("gallery.ribbon.tooltips", "Tooltips"), appearance.TooltipsEnabled ? "ti-eye" : "ti-eye-off", text.Resolve("gallery.ribbon.tooltipsTip", "Toggle data-tooltip hints"), Kind: RibbonControlKind.Toggle, Checked: appearance.TooltipsEnabled),

            new("shell.classic", text.Resolve("gallery.shell.classicShort", "Classic"), "ti-layout-sidebar-left-expand", text.Resolve("gallery.shell.classicBtnTip", "Switch to Direction A (NaAppShell)")),
            new("shell.cheat", cheatCollapsed ? text.Resolve("gallery.shell.cheatShow", "Cheat +") : text.Resolve("gallery.shell.cheatHide", "Cheat -"), "ti-keyboard", text.Resolve("gallery.shell.cheatTip", "Toggle right cheat sheet panel"), Kind: RibbonControlKind.Toggle, Checked: !cheatCollapsed),
            new("shell.ribbonCollapse", ribbonCollapsed ? text.Resolve("gallery.shell.expand", "Expand") : text.Resolve("gallery.shell.collapse", "Collapse"), ribbonCollapsed ? "ti-chevron-down" : "ti-chevron-up", text.Resolve("gallery.shell.collapseTip", "Collapse or expand ribbon panel"), Kind: RibbonControlKind.Toggle, Checked: ribbonCollapsed)
        ];

        actions.Add(new ActionDescription("theme.sep.dark", "", Kind: RibbonControlKind.Separator));
        actions.Add(new ActionDescription("theme.sep.seasonal", "", Kind: RibbonControlKind.Separator));

        foreach (var theme in NaThemeCatalog.All)
        {
            var localizedTheme = text.Resolve($"gallery.theme.{theme.Id}", theme.NameEn);
            var themeTooltip = string.Equals(localizedTheme, theme.NameEn, StringComparison.OrdinalIgnoreCase)
                ? theme.NameEn
                : $"{localizedTheme} ({theme.NameEn})";
            actions.Add(new ActionDescription(
                $"theme.{theme.Id}",
                localizedTheme,
                theme.IsDark ? "ti-moon" : "ti-sun",
                themeTooltip,
                Kind: RibbonControlKind.Toggle,
                Checked: string.Equals(appearance.Theme, theme.Id, StringComparison.OrdinalIgnoreCase)));
        }

        foreach (var loc in NaLocaleCatalog.All)
        {
            actions.Add(new ActionDescription(
                $"lang.{loc.Code}",
                loc.Label,
                "ti-world",
                $"{loc.NativeName} ({loc.Label})",
                Kind: RibbonControlKind.Toggle,
                Checked: string.Equals(text.Language, loc.Code, StringComparison.OrdinalIgnoreCase)));
        }

        actions.AddRange(graphActions);

        return RibbonView.Create(doc, actions);
    }
}
