using Microsoft.Extensions.DependencyInjection;

namespace NaWebUI.Shell;

/// <summary>
/// Dependency injection registration helpers for <c>NaWebUI.Shell</c>.
/// </summary>
public static class NaShellServiceCollectionExtensions
{
    /// <summary>
    /// Registers <see cref="NaShellOptions"/> as a singleton configured via <paramref name="configure"/>.
    /// Call <c>AddNaWebUICore()</c> alongside this registration.
    /// </summary>
    /// <param name="services">Target service collection.</param>
    /// <param name="configure">Optional configuration delegate for shell metadata and navigation.</param>
    /// <returns>The updated service collection.</returns>
    public static IServiceCollection AddNaWebUIShell(
        this IServiceCollection services,
        Action<NaShellOptions>? configure = null)
    {
        var options = new NaShellOptions();
        configure?.Invoke(options);
        services.AddSingleton(options);
        return services;
    }
}
