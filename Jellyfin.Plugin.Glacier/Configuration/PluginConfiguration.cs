using MediaBrowser.Model.Plugins;

namespace Jellyfin.Plugin.Glacier.Configuration;

/// <summary>
/// User-configurable settings for the Glacier theme.
/// </summary>
public class PluginConfiguration : BasePluginConfiguration
{
    /// <summary>
    /// Gets or sets a value indicating whether the Glacier theme is applied to
    /// the web client. When set to <c>false</c>, the plugin's block is removed
    /// from <c>BrandingOptions.CustomCss</c> instead of being written.
    /// </summary>
    public bool Enabled { get; set; } = true;

    /// <summary>
    /// Gets or sets the identifier of the accent to apply, as listed in
    /// <c>AccentCatalog</c>. An accent changes the theme's accent colour and
    /// nothing else; an unknown value falls back to the default rather than
    /// failing.
    /// </summary>
    /// <remarks>
    /// The default, <c>"crevasse"</c>, is the accent the reference design is
    /// drawn in. Every value names a real accent file; the <c>"none"</c> of
    /// earlier releases is unknown now and therefore resolves to this default.
    /// </remarks>
    public string Accent { get; set; } = "crevasse";

    /// <summary>
    /// Gets or sets a value indicating whether the header keeps Jellyfin's own
    /// logo instead of Glacier's diamond mark. Off by default: the mark is
    /// what the reference design shows.
    /// </summary>
    public bool KeepJellyfinLogo { get; set; }

    /// <summary>
    /// Gets or sets the picture beside the login form, replacing the one the
    /// reference design shows. Empty by default, which keeps the design's
    /// picture. Accepts an absolute <c>http</c>/<c>https</c> URL or a path on
    /// this server; anything else falls back to the default picture.
    /// </summary>
    public string LoginBackdropUrl { get; set; } = string.Empty;

    /// <summary>
    /// Gets or sets a value indicating whether the admin dashboard and the
    /// metadata manager are drawn in Glacier too (ADR-0006). On by default.
    /// jellyfin-web renders no custom CSS there; a script injected while the
    /// theme is on mounts only Glacier's own block on those routes, never the
    /// rest of <c>CustomCss</c>. <c>?glacier=off</c> in the address switches
    /// it off for one browser tab, should the theme ever break the dashboard.
    /// </summary>
    public bool DashboardTheme { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether the Spotlight banner is added
    /// to the web client's home screen.
    /// </summary>
    public bool SpotlightEnabled { get; set; } = true;

    /// <summary>
    /// Gets or sets where the Spotlight takes its titles from, as
    /// comma-separated identifiers listed in <c>SpotlightSourceCatalog</c>.
    /// The selected sources are mixed in turn. Unknown identifiers are
    /// ignored; if none is left, <c>"continue,recent"</c> applies.
    /// </summary>
    /// <remarks>
    /// Replaces the single <c>SpotlightSource</c> of 1.1.0.0. A stored value
    /// of that element is ignored on load, and this default takes its place -
    /// which is what its own default, <c>"mix"</c>, meant.
    /// </remarks>
    public string SpotlightSources { get; set; } = "continue,recent";

    /// <summary>
    /// Gets or sets how many titles the Spotlight cycles through, from 1 to 10.
    /// Values outside that range are clamped.
    /// </summary>
    public int SpotlightMaxItems { get; set; } = 5;

    /// <summary>
    /// Gets or sets the seconds between automatic advances, from 3 to 30, or
    /// 0 to advance only on request. Values outside that range are clamped.
    /// </summary>
    public int SpotlightIntervalSeconds { get; set; } = 8;

    /// <summary>
    /// Gets or sets a value indicating whether movies are eligible for the
    /// Spotlight. If neither movies nor series are, both are.
    /// </summary>
    public bool SpotlightIncludeMovies { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether series are eligible for the
    /// Spotlight. If neither movies nor series are, both are.
    /// </summary>
    public bool SpotlightIncludeSeries { get; set; } = true;

    /// <summary>
    /// Gets or sets a value indicating whether fully watched titles are left
    /// out of the Spotlight. Has no effect on the continue-watching source.
    /// </summary>
    public bool SpotlightHideWatched { get; set; } = true;

    /// <summary>
    /// Gets or sets how many days back a release still counts as new for the
    /// new-releases source, from 1 to 365, or 0 for no limit. Values outside
    /// that range are clamped.
    /// </summary>
    public int SpotlightReleaseDays { get; set; } = 30;
}
