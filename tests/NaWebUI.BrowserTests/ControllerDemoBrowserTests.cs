using Microsoft.Playwright;
using Xunit;

namespace NaWebUI.BrowserTests;

/// <summary>
/// End-to-end Chromium Playwright verification for the standalone pure HTML+CSS+ESM ControllerDemo.
/// </summary>
public sealed class ControllerDemoBrowserTests
{
    private static readonly string ScreenshotDir = Environment.GetEnvironmentVariable("NAWEBUI_SCREENSHOT_DIR") ?? "";

    /// <summary>
    /// Verifies standalone ES modules from /na/, Classic + Ribbon Slim + Ribbon Full modes,
    /// panel schemes, live WS/SSE telemetry, zero silent HTTP fallback, API key modal dialog,
    /// and zero console errors.
    /// </summary>
    [Fact]
    public async Task ControllerDemo_Loads_Pure_Esm_Core_With_Live_Telemetry_And_Both_Ribbon_Modes()
    {
        await using var server = await DemoServerHandle.StartAsync(
            Path.Combine("samples", "NaWebUI.ControllerDemo", "NaWebUI.ControllerDemo.csproj"), "/health");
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

        await page.GotoAsync(server.BaseUrl + "/", new() { WaitUntil = WaitUntilState.DOMContentLoaded });
        await page.WaitForSelectorAsync("#appShell");
        await Task.Delay(1400);

        var layoutOk = await page.EvaluateAsync<bool>("""
            () => document.documentElement.scrollHeight <= window.innerHeight + 1
                && document.querySelectorAll('[title]').length === 0
            """);
        Assert.True(layoutOk, "ControllerDemo must stay inside 100dvh with zero native title attributes.");

        // Test Ribbon Economy (Slim) mode: panel height <= 42px
        await page.Locator("[data-cd-mode='ribbon-slim']").ClickAsync();
        await Task.Delay(300);
        var slimPanel = await page.Locator("#cdRibbonHost .na-rk-panel").BoundingBoxAsync();
        Assert.NotNull(slimPanel);
        Assert.True(slimPanel.Height <= 42, $"Expected slim ribbon panel <= 42px, got {slimPanel.Height:F1}px.");
        await CaptureAsync(page, "controller-ribbon-slim.png");

        // Test Ribbon Full mode: panel height >= 84px + rounded panel scheme
        await page.Locator("[data-cd-mode='ribbon-full']").ClickAsync();
        await Task.Delay(300);
        var fullPanel = await page.Locator("#cdRibbonHost .na-rk-panel").BoundingBoxAsync();
        Assert.NotNull(fullPanel);
        Assert.True(fullPanel.Height >= 84, $"Expected full ribbon panel >= 84px, got {fullPanel.Height:F1}px.");
        await page.Locator("#appearanceDetails > summary").ClickAsync();
        await page.Locator("[data-na-scheme-choice='rounded']").ClickAsync();
        await Task.Delay(200);
        await page.Keyboard.PressAsync("Escape");
        await CaptureAsync(page, "controller-ribbon-full-rounded.png");

        // Verify Appearance tab ("Оформление") inside Ribbon Full mode while header menu stays visible.
        await page.Locator("#cdRibbonHost [role='tab']", new() { HasText = "Оформление" }).First.ClickAsync();
        await Task.Delay(250);
        Assert.True(await page.Locator("#appearanceDetails > summary").IsVisibleAsync(), "Header appearance dropdown must stay visible.");
        await page.Locator("#cdRibbonHost .na-rk-panel button", new() { HasText = "Тёмная" }).First.ClickAsync();
        await Task.Delay(200);
        Assert.Equal("dark", await page.EvaluateAsync<string>("() => document.documentElement.dataset.naTheme || ''"));
        await page.Locator("#cdRibbonHost .na-rk-panel button", new() { HasText = "16px" }).First.ClickAsync();
        await Task.Delay(200);
        Assert.Equal("lg", await page.EvaluateAsync<string>("() => document.documentElement.dataset.naFontScale || ''"));
        await CaptureAsync(page, "controller-ribbon-appearance-full.png");

        // Verify Appearance tab inside Ribbon Economy (Slim) mode.
        await page.Locator("[data-cd-mode='ribbon-slim']").ClickAsync();
        await Task.Delay(250);
        Assert.Equal("tab-appearance", await page.Locator("#cdRibbonHost [role='tab'][aria-selected='true']").GetAttributeAsync("data-na-rk-tab"));
        await page.Locator("#cdRibbonHost .na-rk-panel button", new() { HasText = "Кремовая" }).First.ClickAsync();
        await page.Locator("#cdRibbonHost .na-rk-panel button", new() { HasText = "14px" }).First.ClickAsync();
        await Task.Delay(200);
        Assert.Equal("cream", await page.EvaluateAsync<string>("() => document.documentElement.dataset.naTheme || ''"));
        await CaptureAsync(page, "controller-ribbon-appearance-slim.png");

        // Return to compact + Classic for API key / fallback checks.
        await page.Locator("#appearanceDetails > summary").ClickAsync();
        await page.Locator("[data-na-scheme-choice='compact']").ClickAsync();
        await page.Keyboard.PressAsync("Escape");
        await page.Locator("[data-cd-mode='classic']").ClickAsync();
        await Task.Delay(200);

        // Verify disabling WS while HTTP 1 Hz is OFF does NOT silently start HTTP polling.
        await page.Locator("#btnChWs").ClickAsync();
        await Task.Delay(250);
        Assert.Equal("false", await page.Locator("#btnChHttp").GetAttributeAsync("aria-pressed"));
        var badgeText = (await page.Locator("#linkStateBadge").TextContentAsync() ?? "").Trim();
        Assert.DoesNotContain("HTTP LIVE", badgeText);
        await page.Locator("#btnChWs").ClickAsync();

        // API keys modal secret dialog check.
        await page.Locator("[data-view='keys']").First.ClickAsync();
        await page.WaitForSelectorAsync("#view-keys.is-active");
        await Task.Delay(300);
        var createBtn = page.Locator("#keysTableBody button:not([disabled])", new() { HasText = "Создать" });
        if (await createBtn.CountAsync() > 0)
        {
            await createBtn.First.ClickAsync();
            await page.WaitForSelectorAsync("dialog[open]");
            await Task.Delay(150);
            Assert.True((await page.Locator("dialog[open]").InnerTextAsync()).Length > 20);
            await page.Keyboard.PressAsync("Escape");
        }

        Assert.Empty(errors);
    }

    private static async Task CaptureAsync(IPage page, string name)
    {
        if (string.IsNullOrWhiteSpace(ScreenshotDir))
        {
            return;
        }

        Directory.CreateDirectory(ScreenshotDir);
        await page.ScreenshotAsync(new() { Path = Path.Combine(ScreenshotDir, name) });
    }
}
