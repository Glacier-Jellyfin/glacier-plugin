using System.Globalization;
using Jellyfin.Plugin.Glacier.Configuration;
using MediaBrowser.Common.Configuration;
using MediaBrowser.Common.Plugins;
using MediaBrowser.Model.Plugins;
using MediaBrowser.Model.Serialization;

namespace Jellyfin.Plugin.Glacier;

/// <summary>
/// The Glacier theme plugin.
/// </summary>
public class Plugin : BasePlugin<PluginConfiguration>, IHasWebPages
{
    /// <summary>
    /// Initializes a new instance of the <see cref="Plugin"/> class.
    /// </summary>
    /// <param name="applicationPaths">The application paths.</param>
    /// <param name="xmlSerializer">The XML serializer.</param>
    public Plugin(IApplicationPaths applicationPaths, IXmlSerializer xmlSerializer)
        : base(applicationPaths, xmlSerializer)
    {
        Instance = this;
    }

    /// <inheritdoc />
    public override string Name => "Glacier";

    /// <inheritdoc />
    public override Guid Id => Guid.Parse("9d4d7112-2a50-4edb-b19d-8c1476bfc9c9");

    /// <inheritdoc />
    public override string Description => "A cool, translucent design system and theme for the Jellyfin web client.";

    /// <summary>
    /// The page name the configuration page's HTML is registered under.
    /// </summary>
    internal const string ConfigPageName = "glacierConfig";

    /// <summary>
    /// The page name the configuration page's script is registered under.
    /// </summary>
    /// <remarks>
    /// The page's inline script imports <c>./configurationpage?name=…</c> with
    /// exactly this. It deliberately does not use <c>data-controller</c>:
    /// jellyfin-web loads that through a <c>blob:</c> module URL, which a
    /// Content-Security-Policy without <c>blob:</c> in <c>script-src-elem</c>
    /// blocks.
    /// </remarks>
    internal const string ConfigPageScriptName = "glacierConfigJs";

    /// <summary>
    /// The page name the configuration page's string tables are registered under.
    /// </summary>
    /// <remarks>
    /// The script fetches <c>configurationpage?name=…</c> with exactly this.
    /// </remarks>
    internal const string ConfigStringsName = "glacierConfigStrings";

    /// <summary>
    /// Gets the current plugin instance.
    /// </summary>
    public static Plugin? Instance { get; private set; }

    /// <inheritdoc />
    public IEnumerable<PluginPageInfo> GetPages()
    {
        return
        [
            new PluginPageInfo
            {
                Name = ConfigPageName,
                EmbeddedResourcePath = string.Format(CultureInfo.InvariantCulture, "{0}.Web.glacierConfig.html", GetType().Namespace),
                // Lists the page under Plugins in the dashboard navigation.
                // MenuIcon is a Material icon name; jellyfin-web 12 renders it
                // (earlier versions showed a folder whatever it said).
                EnableInMainMenu = true,
                DisplayName = "Glacier",
                MenuIcon = "palette"
            },
            new PluginPageInfo
            {
                Name = ConfigPageScriptName,
                EmbeddedResourcePath = string.Format(CultureInfo.InvariantCulture, "{0}.Web.glacierConfig.js", GetType().Namespace)
            },
            new PluginPageInfo
            {
                Name = ConfigStringsName,
                EmbeddedResourcePath = string.Format(CultureInfo.InvariantCulture, "{0}.Web.glacierConfig.strings.json", GetType().Namespace)
            }
        ];
    }
}
