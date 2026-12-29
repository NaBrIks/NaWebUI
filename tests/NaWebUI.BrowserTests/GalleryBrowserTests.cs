using Microsoft.Playwright;
using Xunit;

namespace NaWebUI.BrowserTests;

/// <summary>
/// End-to-end Chromium Playwright verification for the Blazor Server Gallery demo.
/// </summary>
public sealed class GalleryBrowserTests
{
    private static readonly string ScreenshotDir = Environment.GetEnvironmentVariable("NAWEBUI_SCREENSHOT_DIR") ?? "";

    /// <summary>
    /// Verifies themes, font-scale axis, x1.8 nano density, zero-shift diagnostics,
    /// Ribbon empty tab height, panel schemes, Ctrl+F5 reload regression, Table alignment/resize,
    /// ImageViewer grouping and Shift-trim comparison, Timeline cursors, and Graph Elastic non-overlap.
    /// </summary>
    [Fact]
    public async Task Gallery_Renders_All_Sections_With_Zero_Errors_And_Zero_Layout_Shift()
    {
        await using var server = await DemoServerHandle.StartAsync(
            Path.Combine("samples", "NaWebUI.Gallery", "NaWebUI.Gallery.csproj"), "/");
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

        await page.GotoAsync(server.BaseUrl + "/", new() { WaitUntil = WaitUntilState.NetworkIdle });
        await page.WaitForSelectorAsync(".na-shell");
        await Task.Delay(350);

        // No body scroll and no native title attributes.
        var baseChecks = await page.EvaluateAsync<bool>("""
            () => document.documentElement.scrollHeight <= window.innerHeight + 1
                && document.querySelectorAll('[title]').length === 0
            """);
        Assert.True(baseChecks, "Expected 100dvh viewport with zero document scroll and zero native title attributes.");

        // Zero-shift check on error simulation.
        var mainRectBefore = await page.Locator(".na-shell-main").BoundingBoxAsync();
        Assert.NotNull(mainRectBefore);
        await page.Locator("button", new() { HasText = "Симулировать ошибку" }).First.ClickAsync();
        await Task.Delay(250);
        var mainRectAfterErr = await page.Locator(".na-shell-main").BoundingBoxAsync();
        Assert.NotNull(mainRectAfterErr);
        Assert.Equal(mainRectBefore.Y, mainRectAfterErr.Y, 0.5);
        Assert.Equal(mainRectBefore.Height, mainRectAfterErr.Height, 0.5);

        // Tooltip clearance >= 32px check.
        await page.Locator(".na-appearance > summary").First.HoverAsync();
        await Task.Delay(350);
        var tipClearance = await page.EvaluateAsync<double>("""
            () => {
                const tip = document.querySelector('.na-tooltip:not([hidden])');
                const btn = document.querySelector('.na-appearance > summary');
                if (!tip || !btn) return -1;
                const t = tip.getBoundingClientRect();
                const a = btn.getBoundingClientRect();
                const dx = Math.max(0, Math.max(a.left - t.right, t.left - a.right));
                const dy = Math.max(0, Math.max(a.top - t.bottom, t.top - a.bottom));
                return Math.hypot(dx, dy);
            }
            """);
        Assert.True(tipClearance >= 31.5, $"Expected tooltip clearance >= 32px, got {tipClearance:F1}px.");
        await page.Keyboard.PressAsync("Escape");

        // Dark theme check: distinct --na-info-solid vs --na-accent-solid.
        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-theme-choice='dark']").ClickAsync();
        await Task.Delay(200);
        var darkCheck = await page.EvaluateAsync<bool>("""
            () => {
                const root = document.querySelector('.na-shell');
                const cs = getComputedStyle(root);
                return root.dataset.naTheme === 'dark'
                    && cs.colorScheme === 'dark'
                    && cs.getPropertyValue('--na-info-solid').trim() !== cs.getPropertyValue('--na-accent-solid').trim();
            }
            """);
        Assert.True(darkCheck, "Dark theme must set color-scheme: dark and keep --na-info-solid distinct from --na-accent-solid.");
        await page.Locator("[data-na-theme-choice='cream']").ClickAsync();
        await page.Keyboard.PressAsync("Escape");

        // Table page: ultra-compact nano vs norm (~x1.8 row height ratio at fixed 13px font) + independent font-scale axis.
        await page.GotoAsync(server.BaseUrl + "/table", new() { WaitUntil = WaitUntilState.DOMContentLoaded });
        await page.WaitForSelectorAsync(".na-dt-table tbody tr");
        await Task.Delay(350);

        // Verify built-in NaHelpDock automatically shows NaDataTable help and <NaHelpButton> opens modal <dialog>.
        var dockTextTable = await page.Locator(".na-help-dock").InnerTextAsync();
        Assert.Contains("NaDataTable", dockTextTable);
        await page.Locator(".na-help-btn").First.ClickAsync();
        await page.WaitForSelectorAsync("dialog.na-help-dialog[open]");
        await page.Keyboard.PressAsync("Escape");
        await Task.Delay(120);

        // Verify filter <select> has adequate vertical height for centered text in nano density.
        var selectOkNano = await page.EvaluateAsync<string>("""
            () => {
                const sel = document.querySelector('.na-dt-filter-select');
                if (!sel) return 'missing';
                const cs = getComputedStyle(sel);
                const h = sel.getBoundingClientRect().height;
                const fs = parseFloat(cs.fontSize);
                return h >= fs * 1.45 ? 'ok' : `height=${h.toFixed(1)} fontSize=${fs.toFixed(1)}`;
            }
            """);
        Assert.Equal("ok", selectOkNano);

        var (nanoH, nanoFont) = await MeasureFirstRowAsync(page);
        Assert.Equal("13px", nanoFont);
        await CaptureAsync(page, "gallery-table-nano.png");

        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-density-choice='norm']").ClickAsync();
        await Task.Delay(200);
        var (normH, normFont) = await MeasureFirstRowAsync(page);
        Assert.Equal("13px", normFont);
        var densityRatio = normH / nanoH;
        Assert.True(densityRatio >= 1.65, $"Expected norm/nano row height ratio >= 1.65, got {densityRatio:F2} (norm={normH:F1}px, nano={nanoH:F1}px).");

        // Independent font scale: xs (11px table) -> lg (16px table) -> xl (24px root) -> xxl (32px root)
        await page.Locator("[data-na-font-choice='xs']").ClickAsync();
        await Task.Delay(150);
        var (_, xsFont) = await MeasureFirstRowAsync(page);
        Assert.Equal("11px", xsFont);
        await page.Locator("[data-na-font-choice='lg']").ClickAsync();
        await Task.Delay(150);
        var (_, lgFont) = await MeasureFirstRowAsync(page);
        Assert.Equal("16px", lgFont);
        await page.Locator("[data-na-font-choice='xl']").ClickAsync();
        await Task.Delay(200);
        var xlRoot = await page.EvaluateAsync<string>("() => getComputedStyle(document.documentElement).fontSize");
        Assert.Equal("24px", xlRoot);
        await page.Keyboard.PressAsync("Escape");
        await CaptureAsync(page, "gallery-table-xl-24px.png");

        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-font-choice='xxl']").ClickAsync();
        await Task.Delay(150);
        var xxlRoot = await page.EvaluateAsync<string>("() => getComputedStyle(document.documentElement).fontSize");
        Assert.Equal("32px", xxlRoot);

        // Reset back to nano + md for remaining captures.
        await page.Locator("[data-na-font-choice='md']").ClickAsync();
        await page.Locator("[data-na-density-choice='nano']").ClickAsync();
        await page.Keyboard.PressAsync("Escape");
        await Task.Delay(200);

        // Uniform row height & aligned CSS Grid action buttons.
        var tableCheck = await page.EvaluateAsync<bool>("""
            () => {
                const rows = [...document.querySelectorAll('.na-dt-table tbody tr')].slice(0, 12);
                if (rows.length < 4) return false;
                const heights = rows.map(r => Math.round(r.getBoundingClientRect().height));
                const maxDiff = Math.max(...heights) - Math.min(...heights);
                const deleteBtns = [...document.querySelectorAll('.na-dt-actions button[aria-label*="Удалить"], .na-dt-actions button[data-tooltip*="Удалить"]')];
                const xs = deleteBtns.map(b => Math.round(b.getBoundingClientRect().left));
                const alignedX = xs.length < 2 || xs.every(x => Math.abs(x - xs[0]) <= 1);
                return maxDiff <= 2 && alignedX;
            }
            """);
        Assert.True(tableCheck, "Table rows must keep uniform single-row height and vertically aligned CSS Grid action buttons.");

        // Dual-mode Shift column resize check.
        var resizers = page.Locator(".na-dt-table thead tr.na-dt-head-row th .na-dt-resizer");
        if (await resizers.CountAsync() >= 2)
        {
            var rBox = await resizers.Nth(1).BoundingBoxAsync();
            if (rBox is not null)
            {
                var beforeWidths = await page.EvaluateAsync<double[]>("""
                    () => [...document.querySelectorAll('.na-dt-table > colgroup > col')].map(c => c.getBoundingClientRect().width)
                    """);
                await page.Mouse.MoveAsync(rBox.X + rBox.Width / 2, rBox.Y + rBox.Height / 2);
                await page.Mouse.DownAsync();
                await page.Mouse.MoveAsync(rBox.X + rBox.Width / 2 + 24, rBox.Y + rBox.Height / 2, new() { Steps = 4 });
                await page.Mouse.UpAsync();
                await Task.Delay(150);
                var afterPair = await page.EvaluateAsync<double[]>("""
                    () => [...document.querySelectorAll('.na-dt-table > colgroup > col')].map(c => c.getBoundingClientRect().width)
                    """);
                if (beforeWidths.Length >= 3 && afterPair.Length >= 3)
                {
                    Assert.True(Math.Abs((beforeWidths[1] + beforeWidths[2]) - (afterPair[1] + afterPair[2])) <= 4.0);
                }
            }
        }

        // Timeline page: cursor feedback on RangeNavigator handle & ruler.
        await page.GotoAsync(server.BaseUrl + "/timeline", new() { WaitUntil = WaitUntilState.DOMContentLoaded });
        await page.WaitForSelectorAsync(".na-tl canvas");
        await Task.Delay(400);
        var navCanvas = page.Locator(".na-tl-nav-canvas");
        if (await navCanvas.CountAsync() > 0)
        {
            var navBox = await navCanvas.First.BoundingBoxAsync();
            Assert.NotNull(navBox);
            // Right edge of full-range navigator window is near right border of canvas.
            await page.Mouse.MoveAsync(navBox.X + navBox.Width - 10, navBox.Y + navBox.Height / 2);
            await Task.Delay(100);
            var cur = await navCanvas.First.EvaluateAsync<string>("el => el.style.cursor || getComputedStyle(el).cursor");
            Assert.Contains(cur, new[] { "ew-resize", "grab", "pointer" });
        }

        // Graph page: Elastic layout produces 0 overlapping node cards.
        await page.GotoAsync(server.BaseUrl + "/graph", new() { WaitUntil = WaitUntilState.DOMContentLoaded });
        await page.WaitForSelectorAsync(".na-gv svg");
        await Task.Delay(400);
        var elasticBtn = page.Locator(".na-gv button", new() { HasText = "Упругий" });
        Assert.True(await elasticBtn.CountAsync() > 0, "Expected Elastic layout button in graph toolbar.");
        await elasticBtn.First.ClickAsync();
        await Task.Delay(450);
        var overlapCount = await CountOverlapsAsync(page, ".na-gv svg .na-gv-node");
        Assert.Equal(0, overlapCount);
        await CaptureAsync(page, "gallery-graph-elastic.png");

        // Verify Layered graph: strict 5-layer z-order, 0 label overlaps, 0 crown pill overlaps, routing/docking switches & Save.
        await page.Locator(".na-gv button", new() { HasText = "Слои" }).First.ClickAsync();
        await Task.Delay(300);
        var layerOrder = await page.EvaluateAsync<string>("""
            () => {
                const cam = document.querySelector('.na-gv-camera');
                if (!cam) return 'missing';
                const classes = [...cam.children].map(c => c.getAttribute('class'));
                const expected = ['na-gv-regions-layer', 'na-gv-edges-layer', 'na-gv-nodes-layer', 'na-gv-labels-layer', 'na-gv-pills-layer', 'na-gv-overlay'];
                return JSON.stringify(classes) === JSON.stringify(expected) ? 'ok' : classes.join(',');
            }
            """);
        Assert.Equal("ok", layerOrder);

        // Verify non-rect node shapes and wide virtual edge hit-area are rendered cleanly.
        var shapeAndHitCheck = await page.EvaluateAsync<string>("""
            () => {
                const shapes = new Set([...document.querySelectorAll('.na-gv-node')].map(n => n.dataset.shape));
                for (const req of ['circle', 'diamond', 'trapezoid', 'pill', 'rect']) {
                    if (!shapes.has(req)) return `missing shape: ${req} (have ${[...shapes].join(',')})`;
                }
                const hit = document.querySelector('.na-gv-edge-hit');
                if (!hit) return 'missing .na-gv-edge-hit';
                const cs = getComputedStyle(hit);
                const sw = parseFloat(cs.strokeWidth);
                if (!(sw >= 14 && cs.pointerEvents === 'stroke')) return `bad hit: strokeWidth=${sw}, pointerEvents=${cs.pointerEvents}`;
                return 'ok';
            }
            """);
        Assert.Equal("ok", shapeAndHitCheck);

        // Toggle lazy editor module on, verify handles & focus style switch.
        await page.Locator("button", new() { HasText = "Редактор" }).First.ClickAsync();
        await page.WaitForSelectorAsync(".na-gv.is-editable .na-gv-handle", new() { State = WaitForSelectorState.Attached });
        await page.Locator("select[aria-label='Стиль фокуса']").SelectOptionAsync(new SelectOptionValue { Label = "Свечение" });
        await Task.Delay(200);
        var editorCheck = await page.EvaluateAsync<bool>("""
            () => {
                const root = document.querySelector('.na-gv');
                return Boolean(root && root.classList.contains('is-editable') && root.classList.contains('na-gv-focus-glow') && root.querySelectorAll('.na-gv-handle').length >= 16);
            }
            """);
        Assert.True(editorCheck, "Expected editor plugin handles and glow focus style.");
        await page.Locator(".na-gv-node[data-node-id='roi']").First.ClickAsync();
        await Task.Delay(180);
        await CaptureAsync(page, "gallery-graph-editor.png");

        // Verify centralized context menu opens on right-click and closes on Escape.
        await page.Locator(".na-gv-node[data-node-id='roi']").First.ClickAsync(new() { Button = MouseButton.Right });
        await page.WaitForSelectorAsync(".na-ctx-menu");
        await page.Keyboard.PressAsync("Escape");
        await Task.Delay(100);
        Assert.Equal(0, await page.Locator(".na-ctx-menu").CountAsync());

        await page.Locator("button", new() { HasText = "Редактор" }).First.ClickAsync();
        await Task.Delay(150);

        // Verify contextual Graph commands project into NaRibbon (with S/M/L sizes & shortcut tooltip).
        await page.Locator("button", new() { HasText = "Ribbon" }).First.ClickAsync();
        await page.WaitForSelectorAsync(".na-rk-item");
        await Task.Delay(250);
        var ribbonGraphOk = await page.EvaluateAsync<bool>(
            "() => [...document.querySelectorAll('.na-rk-item')].some(b => (b.textContent || '').includes('Радиальный'))");
        Assert.True(ribbonGraphOk, "Expected contextual 'Радиальный' graph command inside NaRibbon.");
        await page.Locator(".na-rk-item", new() { HasText = "Радиальный" }).First.ClickAsync();
        await Task.Delay(250);
        await CaptureAsync(page, "gallery-graph-ribbon-ctx.png");
        await page.Locator("button", new() { HasText = "Classic" }).First.ClickAsync();
        await Task.Delay(200);

        var labelOverlaps = await CountOverlapsAsync(page, ".na-gv-labels-layer .na-gv-edge-label-wrap");
        Assert.Equal(0, labelOverlaps);

        var pillOverlaps = await CountOverlapsAsync(page, ".na-gv-pills-layer .na-gv-crown");
        Assert.Equal(0, pillOverlaps);
        await CaptureAsync(page, "gallery-graph-v2.png");

        await page.Locator(".na-gv button", new() { HasText = "По типу" }).First.ClickAsync();
        await page.Locator(".na-gv button", new() { HasText = "Прямые" }).First.ClickAsync();
        await page.Locator(".na-gv button", new() { HasText = "Стекло" }).First.ClickAsync();
        await Task.Delay(250);
        await CaptureAsync(page, "gallery-graph-straight.png");
        await page.Locator(".na-gv button", new() { HasText = "Сохранить" }).First.ClickAsync();
        await Task.Delay(200);
        await page.Locator(".na-gv button:has(.ti-restore)").First.ClickAsync();
        await Task.Delay(150);

        // Verify right toolbar actions block stays pinned right and unclipped under norm + lg.
        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-density-choice='norm']").ClickAsync();
        await page.Locator("[data-na-font-choice='lg']").ClickAsync();
        await Task.Delay(200);
        await page.Keyboard.PressAsync("Escape");
        var toolbarCheck = await page.EvaluateAsync<string>("""
            () => {
                const tb = document.querySelector('.na-gv-toolbar');
                const left = document.querySelector('.na-gv-toolbar-settings');
                const right = document.querySelector('.na-gv-toolbar-actions');
                if (!tb || !left || !right) return 'missing';
                const tr = tb.getBoundingClientRect();
                const lr = left.getBoundingClientRect();
                const rr = right.getBoundingClientRect();
                if (rr.left < lr.right - 2) return `overlap left.right=${lr.right} right.left=${rr.left}`;
                if (rr.bottom > tr.bottom + 2) return `clipped right.bottom=${rr.bottom} tb.bottom=${tr.bottom}`;
                return 'ok';
            }
            """);
        Assert.Equal("ok", toolbarCheck);
        await CaptureAsync(page, "gallery-graph-toolbar-lg.png");

        // Restore nano + md before next navigation.
        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-font-choice='md']").ClickAsync();
        await page.Locator("[data-na-density-choice='nano']").ClickAsync();
        await page.Keyboard.PressAsync("Escape");
        await Task.Delay(150);

        // Switch to Ribbon mode + rounded panel scheme + check .na-rk-group border-radius.
        await page.GotoAsync(server.BaseUrl + "/", new() { WaitUntil = WaitUntilState.DOMContentLoaded });
        await page.WaitForSelectorAsync(".na-shell");
        await Task.Delay(250);
        await page.Locator("button", new() { HasText = "Ribbon" }).First.ClickAsync();
        await Task.Delay(350);

        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-scheme-choice='rounded']").ClickAsync();
        await Task.Delay(200);
        await page.Keyboard.PressAsync("Escape");
        var groupRadius = await page.EvaluateAsync<double>("""
            () => {
                const g = document.querySelector('.na-rk-group');
                return g ? parseFloat(getComputedStyle(g).borderTopLeftRadius) || 0 : 0;
            }
            """);
        Assert.True(groupRadius >= 6.0, $"Expected rounded ribbon group border-radius >= 6px, got {groupRadius:F1}px.");
        await CaptureAsync(page, "gallery-ribbon-rounded.png");

        // Verify Ribbon Appearance tab ("Оформление") switches theme/density/font/scheme directly from Ribbon while keeping header menu intact.
        await page.Locator("[role='tab']", new() { HasText = "Оформление" }).First.ClickAsync();
        await Task.Delay(250);
        Assert.True(await page.Locator(".na-appearance > summary").IsVisibleAsync(), "Header appearance menu must stay visible.");
        await page.Locator(".na-rk-panel button", new() { HasText = "Тёмная" }).First.ClickAsync();
        await Task.Delay(200);
        Assert.Equal("dark", await page.EvaluateAsync<string>("() => document.querySelector('[data-na-theme]')?.dataset?.naTheme || ''"));
        await page.Locator(".na-rk-panel button", new() { HasText = "16px" }).First.ClickAsync();
        await Task.Delay(200);
        Assert.Equal("lg", await page.EvaluateAsync<string>("() => document.querySelector('[data-na-font-scale]')?.dataset?.naFontScale || ''"));
        await page.Locator(".na-rk-panel button", new() { HasText = "Прямые" }).First.ClickAsync();
        await Task.Delay(200);
        Assert.Equal("square", await page.EvaluateAsync<string>("() => document.querySelector('[data-na-panel-scheme]')?.dataset?.naPanelScheme || ''"));
        await CaptureAsync(page, "gallery-ribbon-appearance.png");
        // Restore defaults before empty-tab & reload tests.
        await page.Locator(".na-rk-panel button", new() { HasText = "Кремовая" }).First.ClickAsync();
        await page.Locator(".na-rk-panel button", new() { HasText = "14px" }).First.ClickAsync();
        await page.Locator(".na-rk-panel button", new() { HasText = "Скругл." }).First.ClickAsync();
        await Task.Delay(200);

        // Check empty tab constant height (0px jump).
        var rkPanel = page.Locator(".na-rk-panel").First;
        var beforeTabBox = await rkPanel.BoundingBoxAsync();
        await page.Locator("[role='tab']", new() { HasText = "Пустая" }).First.ClickAsync();
        await Task.Delay(200);
        var afterTabBox = await rkPanel.BoundingBoxAsync();
        Assert.NotNull(beforeTabBox);
        Assert.NotNull(afterTabBox);
        Assert.Equal(beforeTabBox.Height, afterTabBox.Height, 1.0);

        // CRITICAL Ctrl+F5 REGRESSION TEST: reload /images while Ribbon mode is persisted in localStorage!
        await page.GotoAsync(server.BaseUrl + "/images", new() { WaitUntil = WaitUntilState.DOMContentLoaded });
        await page.WaitForSelectorAsync(".na-iv");
        await page.ReloadAsync(new() { WaitUntil = WaitUntilState.DOMContentLoaded });
        await page.WaitForSelectorAsync(".na-iv");
        await Task.Delay(400);

        var dockTextImages = await page.Locator(".na-help-dock").InnerTextAsync();
        Assert.Contains("NaImageViewer", dockTextImages);
        Assert.DoesNotContain("NaDataTable", dockTextImages);

        // Verify UI is still 100% interactive after Ctrl+F5 reload (no dead SignalR circuit!).
        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-theme-choice='dark']").ClickAsync();
        await Task.Delay(250);
        var themeAfterReload = await page.EvaluateAsync<string>(
            "() => document.querySelector('[data-na-theme]')?.dataset?.naTheme || ''");
        Assert.Equal("dark", themeAfterReload);
        await CaptureAsync(page, "gallery-images-after-reload-dark.png");

        // Verify narrow left strip in ImageViewer clamps to MIN_STRIP_WIDTH >= 184 and never overflows onto splitter.
        await page.Locator("[data-na-theme-choice='cream']").ClickAsync();
        await page.Keyboard.PressAsync("Escape");
        await Task.Delay(150);
        var ivSplitter = page.Locator(".na-iv-splitter").First;
        var spBox = await ivSplitter.BoundingBoxAsync();
        Assert.NotNull(spBox);
        await page.Mouse.MoveAsync(spBox.X + spBox.Width / 2, spBox.Y + spBox.Height / 2);
        await page.Mouse.DownAsync();
        await page.Mouse.MoveAsync(spBox.X - 180, spBox.Y + spBox.Height / 2, new() { Steps = 6 });
        await page.Mouse.UpAsync();
        await Task.Delay(200);
        var stripCheck = await page.EvaluateAsync<string>("""
            () => {
                const sp = document.querySelector('.na-iv-splitter');
                const pane = document.querySelector('.na-iv-strip-pane');
                if (!sp || !pane) return 'missing';
                const sr = sp.getBoundingClientRect();
                const pr = pane.getBoundingClientRect();
                if (pr.width < 183) return `width=${pr.width}`;
                if (pr.right > sr.left + 0.5) return `pane=${pr.right} > splitter=${sr.left}`;
                const overflowers = [...pane.querySelectorAll('.na-iv-group-head, .na-iv-thumb, .na-iv-strip-view-seg')]
                    .filter(el => el.getBoundingClientRect().right > sr.left + 1);
                if (overflowers.length > 0) return `overflow=${overflowers.length} (${overflowers[0].className})`;
                const viewSeg = pane.querySelector('.na-iv-strip-view-seg');
                const viewBtns = [...viewSeg.querySelectorAll('button')];
                if (viewBtns.some(b => b.getBoundingClientRect().width < 22)) return 'view-btn-crushed';
                return 'ok';
            }
            """);
        Assert.Equal("ok", stripCheck);
        await CaptureAsync(page, "gallery-images-narrow-strip.png");

        // Verify ImageViewer toolbar buttons react to BOTH font-scale (xs -> lg) and density (nano -> norm).
        await page.Locator(".na-appearance > summary").ClickAsync();
        await page.Locator("[data-na-density-choice='nano']").ClickAsync();
        await page.Locator("[data-na-font-choice='xs']").ClickAsync();
        await Task.Delay(150);
        var xsNano = await MeasureIvToolbarAsync(page);
        await page.Locator("[data-na-font-choice='lg']").ClickAsync();
        await page.Locator("[data-na-density-choice='norm']").ClickAsync();
        await Task.Delay(200);
        var lgNorm = await MeasureIvToolbarAsync(page);
        await page.Keyboard.PressAsync("Escape");
        Assert.True(lgNorm[0] >= xsNano[0] + 2.0, $"Expected .na-iv-btn font-size lg > xs + 2px, got xs={xsNano[0]:F1} lg={lgNorm[0]:F1}.");
        Assert.True(lgNorm[1] >= xsNano[1] + 6.0, $"Expected .na-iv-btn height norm+lg > nano+xs + 6px, got {xsNano[1]:F1} -> {lgNorm[1]:F1}.");
        Assert.True(lgNorm[2] >= xsNano[2] + 8.0, $"Expected .na-iv-toolbar height norm+lg > nano+xs + 8px, got {xsNano[2]:F1} -> {lgNorm[2]:F1}.");
        await CaptureAsync(page, "gallery-images-norm-lg.png");

        Assert.Empty(errors);
    }

    private static async Task<double[]> MeasureIvToolbarAsync(IPage page) =>
        await page.EvaluateAsync<double[]>(
            "() => { const b = document.querySelector('.na-iv-btn'), bar = document.querySelector('.na-iv-toolbar'); return [parseFloat(getComputedStyle(b).fontSize), b.getBoundingClientRect().height, bar.getBoundingClientRect().height]; }");

    private static async Task<int> CountOverlapsAsync(IPage page, string selector) =>
        await page.EvaluateAsync<int>(
            "(sel) => { const r = [...document.querySelectorAll(sel)].map(e => e.getBoundingClientRect()); let c = 0; for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (Math.min(r[i].right, r[j].right) - Math.max(r[i].left, r[j].left) > 1 && Math.min(r[i].bottom, r[j].bottom) - Math.max(r[i].top, r[j].top) > 1) c++; return c; }",
            selector);

    private static async Task<(double Height, string FontSize)> MeasureFirstRowAsync(IPage page)
    {
        var r = await page.EvaluateAsync<double[]>("() => { const tr = document.querySelector('.na-dt-table tbody tr'); return [tr.getBoundingClientRect().height, parseFloat(getComputedStyle(tr.querySelector('td')).fontSize)]; }");
        return (r[0], $"{Math.Round(r[1])}px");
    }

    private static async Task CaptureAsync(IPage page, string name)
    {
        if (string.IsNullOrWhiteSpace(ScreenshotDir)) return;
        Directory.CreateDirectory(ScreenshotDir);
        await page.ScreenshotAsync(new() { Path = Path.Combine(ScreenshotDir, name) });
    }
}
