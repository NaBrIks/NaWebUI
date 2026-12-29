using NaWebUI.Core;
using NaWebUI.Gallery.Components;
using NaWebUI.Gallery.Data;
using NaWebUI.Shell;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddRazorComponents()
    .AddInteractiveServerComponents();

var appearanceOptions = new NaAppearanceOptions
{
    StoragePrefix = "na.gallery",
    DefaultTheme = "cream",
    DefaultDensity = NaDensity.Nano,
    DefaultPanelScheme = NaPanelScheme.Compact,
    DefaultLanguage = "ru",
    DefaultTooltips = true
};
builder.Services.AddSingleton(appearanceOptions);
builder.Services.AddScoped<NaUiText>(sp =>
{
    var text = new NaUiText(appearanceOptions.DefaultLanguage);
    var env = sp.GetRequiredService<IWebHostEnvironment>();
    if (!string.IsNullOrWhiteSpace(env.WebRootPath))
    {
        text.LoadDirectory(Path.Combine(env.WebRootPath, "i18n"));
    }

    return text;
});
builder.Services.AddScoped<NaAppearanceState>();
builder.Services.AddScoped<NaConfirmService>();
builder.Services.AddScoped<NaNotificationLog>();
builder.Services.AddScoped<NaHelpRegistry>();
builder.Services.AddScoped<NaCommandRegistry>();

builder.Services.AddNaWebUIShell(options =>
{
    options.AppName = "NaWebUI Gallery";
    options.Version = "v0.1.0";
    options.Environment = "DEMO";
    options.Navigation =
    [
        new("Обзор и темы", "/", "ti-layout-dashboard", Exact: true, Hint: "Сводный обзор, 14 тем и нулевой сдвиг"),
        new("Таблица", "/table", "ti-table", Hint: "NaDataTable: 32 записи, сетка действий и фильтры"),
        new("Изображения", "/images", "ti-photo-scan", Hint: "NaImageViewer: сравнение, ROI и группировка"),
        new("Таймлайн", "/timeline", "ti-timeline-event", Hint: "NaTimeline и синхронный просмотр кадров"),
        new("Граф", "/graph", "ti-topology-star-3", Hint: "NaGraph: 5 раскладок, регионы и экспорт"),
        new("Настройки", "/settings", "ti-settings", Settings: true, Hint: "О библиотеке и сброс сохранённого вида")
    ];
});

builder.Services.AddScoped<GalleryShellState>();

var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Error", createScopeForErrors: true);
}

app.UseAntiforgery();
app.MapStaticAssets();

app.MapGet("/api/demo-images/{id}.svg", (string id) =>
{
    var svg = DemoSvgImageGenerator.Generate(id);
    return svg is null
        ? Results.NotFound()
        : Results.Content(svg, "image/svg+xml; charset=utf-8");
});

app.MapRazorComponents<App>()
    .AddInteractiveServerRenderMode();

app.Run();
