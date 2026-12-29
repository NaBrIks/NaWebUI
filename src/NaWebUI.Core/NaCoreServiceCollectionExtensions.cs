using Microsoft.Extensions.DependencyInjection;

namespace NaWebUI.Core;

/// <summary>
/// Dependency injection registration helpers for NaWebUI core services.
/// </summary>
public static class NaCoreServiceCollectionExtensions
{
    /// <summary>
    /// Registers NaWebUI core appearance, localization, modal confirmation, and notification log services.
    /// </summary>
    /// <param name="services">Target service collection.</param>
    /// <param name="configure">Optional configuration delegate for <see cref="NaAppearanceOptions"/>.</param>
    /// <returns>The updated service collection.</returns>
    public static IServiceCollection AddNaWebUICore(
        this IServiceCollection services,
        Action<NaAppearanceOptions>? configure = null)
    {
        var options = new NaAppearanceOptions();
        configure?.Invoke(options);

        services.AddSingleton(options);
        services.AddScoped(_ => new NaUiText(options.DefaultLanguage));
        services.AddScoped<NaAppearanceState>();
        services.AddScoped<NaConfirmService>();
        services.AddScoped<NaNotificationLog>();
        services.AddScoped<NaHelpRegistry>();
        services.AddScoped<NaCommandRegistry>();
        return services;
    }
}
