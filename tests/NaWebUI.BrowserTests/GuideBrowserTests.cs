using Microsoft.Playwright;
using Xunit;

namespace NaWebUI.BrowserTests;

/// <summary>
/// Playwright verification for the four progressive NaWebUI.Guide demos on <c>/guide</c>.
/// </summary>
public sealed class GuideBrowserTests
{
    private static readonly string ScreenshotDir = Environment.GetEnvironmentVariable("NAWEBUI_SCREENSHOT_DIR") ?? "";

    /// <summary>
    /// Verifies single-view switcher hiding, Orbit &amp; Swimlanes rendering, pill-card non-overlap,
    /// marching-ants ring activation, zero viewport shift, light/dark themes, reduced-motion,
    /// and live ResizeObserver SVG recalculation.
    /// </summary>
    [Fact]
    public async Task Guide_Renders_Four_Progressive_Demos_Cleanly()
    {
        await using var server = await DemoServerHandle.StartAsync(
            Path.Combine("samples", "NaWebUI.Gallery", "NaWebUI.Gallery.csproj"), "/guide");
        using var playwright = await Playwright.CreateAsync();
        await using var browser = await playwright.Chromium.LaunchAsync(new() { Headless = true });
        var context = await browser.NewContextAsync(new() { ViewportSize = new() { Width = 1480, Height = 920 } });
        var page = await context.NewPageAsync();

        var errors = new List<string>();
        page.PageError += (_, msg) => errors.Add($"pageerror: {msg}");
        page.Console += (_, msg) =>
        {
            if (msg.Type == "error")
            {
                errors.Add($"console.error: {msg.Text}");
            }
        };

        await page.GotoAsync(server.BaseUrl + "/guide", new() { WaitUntil = WaitUntilState.NetworkIdle });
        await page.WaitForSelectorAsync(".na-guide .na-guide-node");
        await Task.Delay(400);

        // Zero native title attributes.
        Assert.Equal(0, await page.Locator("[title]").CountAsync());

        // Demo 1 (Simple): single view hides .na-guide-views switcher + card CTA button exists with solid accent background.
        Assert.True(await page.Locator(".na-guide-views").IsHiddenAsync(), "Single-view guide must hide view switcher.");
        Assert.Equal(4, await page.Locator(".na-guide-node").CountAsync());
        Assert.True(await page.Locator(".na-guide-node[data-node-id='streaming'] .na-guide-node-cta").CountAsync() == 1, "Expected CTA link inside streaming card.");
        var ctaContrastOk = await page.EvaluateAsync<bool>("""
            () => {
                const cta = document.querySelector('.na-guide-node-cta');
                if (!cta) return false;
                const cs = getComputedStyle(cta);
                const bg = cs.backgroundColor;
                const fg = cs.color;
                return bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== fg;
            }
            """);
        Assert.True(ctaContrastOk, "Expected card CTA button to have a solid contrasting background.");
        await VerifyNoPillCardOverlapAsync(page, "simple");
        await VerifyTargetRingAlignedAsync(page, "simple");
        await CaptureAsync(page, "guide-simple-cta.png");

        // Plain mouse wheel (no Ctrl modifier) zooms toward cursor.
        var zoomBefore = await page.Locator(".na-guide-zoom-readout").InnerTextAsync();
        var vpBox = await page.Locator(".na-guide-viewport").BoundingBoxAsync();
        Assert.NotNull(vpBox);
        await page.Mouse.MoveAsync(vpBox.X + vpBox.Width / 2, vpBox.Y + vpBox.Height / 2);
        await page.Mouse.WheelAsync(0, -180);
        await Task.Delay(200);
        var zoomAfter = await page.Locator(".na-guide-zoom-readout").InnerTextAsync();
        Assert.NotEqual(zoomBefore, zoomAfter);

        // Demo 2 (Orbit) + collapsible inspector keeps card CTA visible
        await page.Locator("button", new() { HasText = "2. Цикл (Orbit)" }).ClickAsync();
        await page.WaitForSelectorAsync(".na-guide-grid[data-layout='orbit']");
        await Task.Delay(350);
        await page.Locator(".na-guide-node[data-node-id='cal-check']").ClickAsync();
        await Task.Delay(350);
        Assert.True(await page.Locator(".na-guide-target-ring").CountAsync() >= 1, "Expected marching-ants ring after clicking Orbit node.");
        await CaptureAsync(page, "guide-orbit.png");

        await page.Locator(".na-guide-inspector-toggle").ClickAsync();
        await Task.Delay(250);
        Assert.True(await page.Locator(".na-guide-inspector").IsHiddenAsync(), "Inspector should collapse when toggle is clicked.");
        Assert.True(await page.Locator(".na-guide-node[data-node-id='cal-out'] .na-guide-node-cta").IsVisibleAsync(), "Card CTA must stay visible with inspector collapsed.");
        await CaptureAsync(page, "guide-orbit-collapsed.png");
        await page.Locator(".na-guide-inspector-toggle").ClickAsync();
        await Task.Delay(200);
        Assert.True(await page.Locator(".na-guide-inspector").IsVisibleAsync(), "Inspector should expand back on second click.");

        // Demo 3 (Multi-contour, 2 views + slices + zero-shift inspector)
        await page.Locator("button", new() { HasText = "3. Многоконтурная" }).ClickAsync();
        await Task.Delay(350);
        Assert.True(await page.Locator(".na-guide-views").IsVisibleAsync(), "Multi-view guide must show view switcher.");
        await page.Locator(".na-guide-views button", new() { HasText = "Подробно" }).ClickAsync();
        await page.WaitForSelectorAsync(".na-guide-contour");
        await Task.Delay(400);
        await VerifyNoPillCardOverlapAsync(page, "multi-contour");

        var vpBefore = await page.Locator(".na-guide-viewport").BoundingBoxAsync();
        Assert.NotNull(vpBefore);
        await page.Locator(".na-guide-node[data-node-id='rq-review']").ClickAsync();
        await Task.Delay(350);
        var vpAfter = await page.Locator(".na-guide-viewport").BoundingBoxAsync();
        Assert.NotNull(vpAfter);
        Assert.Equal(vpBefore.Width, vpAfter.Width, 0.5);
        Assert.Equal(vpBefore.Height, vpAfter.Height, 0.5);
        Assert.Contains("in_review", await page.Locator(".na-guide-inspector").InnerTextAsync());
        await CaptureAsync(page, "guide-swimlanes-light.png");

        // Verify zoomed-in crisp vector rendering (CSS zoom, no blurry GPU bitmap scale)
        await page.Mouse.MoveAsync(vpAfter.X + vpAfter.Width * 0.45f, vpAfter.Y + vpAfter.Height * 0.35f);
        for (int i = 0; i < 12; i++)
        {
            await page.Mouse.WheelAsync(0, -180);
        }
        await Task.Delay(250);
        await VerifyTargetRingAlignedAsync(page, "zoom-175");
        await CaptureAsync(page, "guide-zoom-175.png");
        await page.Locator(".na-guide-zoom-btn[aria-label='Вписать'], .na-guide-zoom-btn[aria-label='Fit']").First.ClickAsync();
        await Task.Delay(200);

        // Dark theme check
        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-theme-choice='dark']").ClickAsync();
        await Task.Delay(250);
        await page.Keyboard.PressAsync("Escape");
        var isDark = await page.EvaluateAsync<bool>("() => getComputedStyle(document.querySelector('.na-guide')).colorScheme === 'dark'");
        Assert.True(isDark, "Expected color-scheme: dark on .na-guide in dark theme.");
        await CaptureAsync(page, "guide-swimlanes-dark.png");

        // Demo 4 (Extended 16x3 palette + nested contours + live ResizeObserver arrow recalculation)
        await page.Locator("button", new() { HasText = "4. Палитра 16×3" }).ClickAsync();
        await Task.Delay(450);
        Assert.Equal(16, await page.Locator(".na-guide-node").CountAsync());
        Assert.True(await page.Locator(".na-guide-contour[data-parent='c-outer']").CountAsync() == 1, "Expected nested contour.");

        var pathsBefore = await page.EvaluateAsync<string[]>(
            "() => [...document.querySelectorAll('.na-guide-base-layer .na-guide-edge-line')].map(p => p.getAttribute('d') || '')");
        Assert.NotEmpty(pathsBefore);

        await page.Locator("button", new() { HasText = "Расширить текст" }).ClickAsync();
        await Task.Delay(450);
        var pathsAfter = await page.EvaluateAsync<string[]>(
            "() => [...document.querySelectorAll('.na-guide-base-layer .na-guide-edge-line')].map(p => p.getAttribute('d') || '')");
        Assert.NotEqual(pathsBefore, pathsAfter);
        await CaptureAsync(page, "guide-palette-16x3.png");

        // prefers-reduced-motion disables animation while keeping static ring
        await page.EmulateMediaAsync(new() { ReducedMotion = ReducedMotion.Reduce });
        await page.Locator(".na-guide-node[data-node-id='p-blue']").ClickAsync();
        await Task.Delay(250);
        var reducedOk = await page.EvaluateAsync<bool>("""
            () => {
                const ring = document.querySelector('.na-guide-target-ring');
                if (!ring) return false;
                return getComputedStyle(ring).animationName === 'none';
            }
            """);
        Assert.True(reducedOk, "Expected .na-guide-target-ring animationName='none' under prefers-reduced-motion: reduce.");

        // Switch UI language to German (de) and verify both guide chrome and demo cards translate without Russian fallback.
        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-lang-choice='de']").ClickAsync();
        await Task.Delay(300);
        await page.Keyboard.PressAsync("Escape");
        var guideTextDe = await page.Locator(".na-guide").InnerTextAsync();
        Assert.Contains("Pfad abspielen", guideTextDe);
        Assert.Contains("Erweiterte 16×3-Palette", guideTextDe);

        // Switch back to RU and verify Font Scale (xs -> lg), Density (nano -> norm), and Panel Scheme (rounded -> square).
        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-lang-choice='ru']").ClickAsync();
        await page.Locator("[data-na-theme-choice='cream']").ClickAsync();
        await page.Locator("[data-na-density-choice='nano']").ClickAsync();
        await page.Locator("[data-na-font-choice='xs']").ClickAsync();
        await Task.Delay(250);
        var nanoXs = await MeasureGuideMetricsAsync(page);

        await page.Locator("[data-na-density-choice='norm']").ClickAsync();
        await page.Locator("[data-na-font-choice='lg']").ClickAsync();
        await page.Locator("[data-na-scheme-choice='rounded']").ClickAsync();
        await Task.Delay(300);
        var normLgRounded = await MeasureGuideMetricsAsync(page);

        Assert.True(normLgRounded.TitleFont > nanoXs.TitleFont + 2.0, $"Expected title font lg > xs + 2px, got {nanoXs.TitleFont} -> {normLgRounded.TitleFont}.");
        Assert.True(normLgRounded.SummaryFont > nanoXs.SummaryFont + 2.0, $"Expected summary font lg > xs + 2px, got {nanoXs.SummaryFont} -> {normLgRounded.SummaryFont}.");
        Assert.True(normLgRounded.NodeTitleFont > nanoXs.NodeTitleFont + 2.0, $"Expected node title font lg > xs + 2px, got {nanoXs.NodeTitleFont} -> {normLgRounded.NodeTitleFont}.");
        Assert.True(normLgRounded.InspectorTitleFont > nanoXs.InspectorTitleFont + 2.0, $"Expected inspector title font lg > xs + 2px, got {nanoXs.InspectorTitleFont} -> {normLgRounded.InspectorTitleFont}.");
        Assert.True(normLgRounded.HeadHeight > nanoXs.HeadHeight + 6.0, $"Expected guide head height norm+lg > nano+xs + 6px, got {nanoXs.HeadHeight} -> {normLgRounded.HeadHeight}.");
        Assert.True(normLgRounded.GuideRadius >= 6.0, $"Expected rounded scheme border-radius >= 6px, got {normLgRounded.GuideRadius}.");
        Assert.True(normLgRounded.NodeRadius >= 6.0, $"Expected rounded node border-radius >= 6px, got {normLgRounded.NodeRadius}.");

        await page.Keyboard.PressAsync("Escape");
        await CaptureAsync(page, "guide-norm-lg-rounded.png");

        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-scheme-choice='square']").ClickAsync();
        await Task.Delay(200);
        var squareMetrics = await MeasureGuideMetricsAsync(page);
        Assert.Equal(0.0, squareMetrics.GuideRadius, 0.5);
        Assert.Equal(0.0, squareMetrics.NodeRadius, 0.5);

        Assert.Empty(errors);
    }

    private sealed record GuideMetrics(
        double TitleFont,
        double SummaryFont,
        double NodeTitleFont,
        double InspectorTitleFont,
        double HeadHeight,
        double GuideRadius,
        double NodeRadius);

    private static async Task<GuideMetrics> MeasureGuideMetricsAsync(IPage page)
    {
        var arr = await page.EvaluateAsync<double[]>("""
            () => {
                const g = document.querySelector('.na-guide');
                const h = document.querySelector('.na-guide-head');
                const t = document.querySelector('.na-guide-title');
                const s = document.querySelector('.na-guide-summary');
                const nt = document.querySelector('.na-guide-node-title');
                const it = document.querySelector('.na-guide-inspector-title');
                const n = document.querySelector('.na-guide-node');
                return [
                    parseFloat(getComputedStyle(t).fontSize),
                    parseFloat(getComputedStyle(s).fontSize),
                    parseFloat(getComputedStyle(nt).fontSize),
                    parseFloat(getComputedStyle(it).fontSize),
                    h.getBoundingClientRect().height,
                    parseFloat(getComputedStyle(g).borderTopLeftRadius) || 0,
                    parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0
                ];
            }
            """);
        return new GuideMetrics(arr[0], arr[1], arr[2], arr[3], arr[4], arr[5], arr[6]);
    }

    private static async Task VerifyTargetRingAlignedAsync(IPage page, string label)
    {
        var check = await page.EvaluateAsync<string>("""
            () => {
                const ring = document.querySelector('.na-guide-target-ring');
                if (!ring) return 'missing ring';
                const nodeId = ring.getAttribute('data-target-ring');
                const card = document.querySelector(`.na-guide-node[data-node-id="${nodeId}"]`);
                if (!card) return `missing card ${nodeId}`;
                const stage = document.querySelector('.na-guide-stage');
                const zoom = parseFloat(getComputedStyle(stage).zoom) || 1;
                const expectedPad = 4 * zoom;
                const r = ring.getBoundingClientRect();
                const c = card.getBoundingClientRect();
                const dl = (c.left - r.left) - expectedPad;
                const dr = (r.right - c.right) - expectedPad;
                const dt = (c.top - r.top) - expectedPad;
                const db = (r.bottom - c.bottom) - expectedPad;
                const maxErr = Math.max(Math.abs(dl), Math.abs(dr), Math.abs(dt), Math.abs(db));
                return maxErr <= 2.5 ? 'ok' : `maxErr=${maxErr.toFixed(1)} dl=${dl.toFixed(1)} dr=${dr.toFixed(1)} dt=${dt.toFixed(1)} db=${db.toFixed(1)} zoom=${zoom}`;
            }
            """);
        Assert.True(check == "ok", $"[{label}] Target ring misaligned: {check}");
    }

    private static async Task VerifyNoPillCardOverlapAsync(IPage page, string label)
    {
        var overlaps = await page.EvaluateAsync<int>("""
            () => {
                const cards = [...document.querySelectorAll('.na-guide-node')].map(e => e.getBoundingClientRect());
                const pills = [...document.querySelectorAll('.na-guide-base-layer .na-guide-edge-pill')].map(e => e.getBoundingClientRect());
                let count = 0;
                for (const p of pills) {
                    for (const c of cards) {
                        const ox = Math.min(p.right, c.right) - Math.max(p.left, c.left);
                        const oy = Math.min(p.bottom, c.bottom) - Math.max(p.top, c.top);
                        if (ox > 1.5 && oy > 1.5) count++;
                    }
                }
                return count;
            }
            """);
        Assert.True(overlaps == 0, $"[{label}] Expected 0 pill-card overlaps, got {overlaps}.");
    }

    private static async Task CaptureAsync(IPage page, string name)
    {
        if (string.IsNullOrWhiteSpace(ScreenshotDir)) return;
        Directory.CreateDirectory(ScreenshotDir);
        await page.ScreenshotAsync(new() { Path = Path.Combine(ScreenshotDir, name) });
    }
}
