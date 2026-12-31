using Jellyfin.Plugin.Glacier.Theme;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Model.Branding;
using MediaBrowser.Model.Plugins;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Glacier;

/// <summary>
/// Applies (or removes) the Glacier theme's CSS block in
/// <see cref="BrandingOptions.CustomCss"/> on server startup and whenever the
/// plugin's own configuration is saved.
/// </summary>
public sealed class GlacierCssService : IHostedService
{
    private const string BrandingConfigurationKey = "branding";
    private const string EmbeddedCssResourceName = "Jellyfin.Plugin.Glacier.Theme.glacier.css";

    /// <summary>
    /// The option stylesheet that restores Jellyfin's logo in the header.
    /// </summary>
    internal const string JellyfinLogoResourceName = "Jellyfin.Plugin.Glacier.Theme.options.jellyfin-logo.css";

    private readonly IConfigurationManager _configurationManager;
    private readonly ILogger<GlacierCssService> _logger;
    private EventHandler<BasePluginConfiguration>? _configurationChangedHandler;

    /// <summary>
    /// Initializes a new instance of the <see cref="GlacierCssService"/> class.
    /// </summary>
    /// <param name="configurationManager">The server configuration manager.</param>
    /// <param name="logger">The logger.</param>
    public GlacierCssService(IConfigurationManager configurationManager, ILogger<GlacierCssService> logger)
    {
        _configurationManager = configurationManager;
        _logger = logger;
    }

    /// <inheritdoc />
    public Task StartAsync(CancellationToken cancellationToken)
    {
        ApplyCurrentConfiguration();

        _configurationChangedHandler = (_, _) => ApplyCurrentConfiguration();
        if (Plugin.Instance is not null)
        {
            Plugin.Instance.ConfigurationChanged += _configurationChangedHandler;
        }

        return Task.CompletedTask;
    }

    /// <inheritdoc />
    public Task StopAsync(CancellationToken cancellationToken)
    {
        if (Plugin.Instance is not null && _configurationChangedHandler is not null)
        {
            Plugin.Instance.ConfigurationChanged -= _configurationChangedHandler;
        }

        return Task.CompletedTask;
    }

    private void ApplyCurrentConfiguration()
    {
        var plugin = Plugin.Instance;
        if (plugin is null)
        {
            return;
        }

        var branding = _configurationManager.GetConfiguration<BrandingOptions>(BrandingConfigurationKey);
        var updatedCss = plugin.Configuration.Enabled
            ? CssBlockMerger.Apply(branding.CustomCss, BuildCss(plugin.Configuration))
            : CssBlockMerger.Remove(branding.CustomCss);

        if (string.Equals(updatedCss, branding.CustomCss ?? string.Empty, StringComparison.Ordinal))
        {
            return;
        }

        branding.CustomCss = updatedCss;
        _configurationManager.SaveConfiguration(BrandingConfigurationKey, branding);
        _logger.LogInformation(
            "Glacier theme {State} in Branding custom CSS.",
            plugin.Configuration.Enabled ? "applied" : "removed");
    }

    /// <summary>
    /// Assembles the CSS to write: the theme, then the chosen accent if it has
    /// a file of its own. Nothing is substituted into the theme itself - each
    /// part is a complete stylesheet, and the accent overrides the theme on
    /// source order at equal specificity. That is why <c>glacier.css</c>
    /// carries a working accent of its own: the default stage is the theme
    /// alone.
    /// </summary>
    /// <param name="configuration">The plugin's current configuration.</param>
    /// <returns>The CSS for the Glacier block.</returns>
    private string BuildCss(Configuration.PluginConfiguration configuration)
    {
        var parts = new List<string>(3) { ReadResource(EmbeddedCssResourceName) };

        var accent = AccentCatalog.Resolve(configuration.Accent);
        if (!AccentCatalog.Exists(configuration.Accent))
        {
            _logger.LogWarning(
                "Unknown Glacier accent {Configured}; falling back to {Accent}.",
                configuration.Accent,
                accent);
        }

        // Always appended, the default included: which accent a user gets is
        // the catalog's decision, not whatever glacier.css happens to declare.
        parts.Add(ReadResource(AccentCatalog.ResourceName(accent)));

        // Like an accent, an option is a deviation from the design and is
        // appended; the design itself appends nothing.
        if (configuration.KeepJellyfinLogo)
        {
            parts.Add(ReadResource(JellyfinLogoResourceName));
        }

        return string.Join("\n\n", parts);
    }

    private static string ReadResource(string resourceName)
    {
        using var stream = typeof(GlacierCssService).Assembly.GetManifestResourceStream(resourceName)
            ?? throw new InvalidOperationException($"Embedded resource {resourceName} not found.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}
