using Jellyfin.Plugin.Glacier.Injection;
using Jellyfin.Plugin.Glacier.Spotlight;
using MediaBrowser.Controller;
using MediaBrowser.Controller.Plugins;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Jellyfin.Plugin.Glacier;

/// <summary>
/// Registers this plugin's services with Jellyfin's dependency injection
/// container. Jellyfin 12 replaced the old <c>IServerEntryPoint</c>
/// startup-hook interface with this registrator + standard ASP.NET Core
/// <see cref="Microsoft.Extensions.Hosting.IHostedService"/> pattern (see
/// PROJECT.md Gotchas).
/// </summary>
public class PluginServiceRegistrator : IPluginServiceRegistrator
{
    /// <inheritdoc />
    public void RegisterServices(IServiceCollection serviceCollection, IServerApplicationHost applicationHost)
    {
        serviceCollection.AddHostedService<GlacierCssService>();

        // One store for the controller, the refresh events and the scheduled
        // task (ADR-0004); Jellyfin finds RefreshSpotlightTask on its own.
        serviceCollection.AddSingleton<SpotlightCache>();
        serviceCollection.AddHostedService<SpotlightRefreshService>();

        // Checks SpotlightEnabled per request, so toggling it needs no restart.
        serviceCollection.AddSingleton<IStartupFilter, ScriptInjectionStartupFilter>();
    }
}
