using Jellyfin.Plugin.Glacier.Configuration;

namespace Jellyfin.Plugin.Glacier.Spotlight;

/// <summary>
/// The Spotlight settings after normalisation: every value is one the client
/// script can use as it is, whatever the stored configuration holds.
/// </summary>
/// <remarks>
/// The configuration page constrains its inputs, but the stored XML can be
/// edited by hand or written by another version, so the rules are enforced
/// once here instead of being trusted from the page. Pure - no Jellyfin
/// types, no I/O.
/// </remarks>
/// <param name="Sources">A non-empty, comma-separated selection of <see cref="SpotlightSourceCatalog"/> identifiers, in catalog order.</param>
/// <param name="MaxItems">How many titles the banner cycles through.</param>
/// <param name="IntervalSeconds">Seconds between automatic advances; <c>0</c> means never.</param>
/// <param name="IncludeMovies">Whether movies are eligible.</param>
/// <param name="IncludeSeries">Whether series are eligible.</param>
/// <param name="HideWatched">Whether fully watched titles are left out.</param>
/// <param name="ReleaseDays">How many days back a release counts as new; <c>0</c> means no limit.</param>
internal sealed record SpotlightSettings(
    string Sources,
    int MaxItems,
    int IntervalSeconds,
    bool IncludeMovies,
    bool IncludeSeries,
    bool HideWatched,
    int ReleaseDays)
{
    /// <summary>The fewest titles the banner shows.</summary>
    public const int MinItems = 1;

    /// <summary>The most titles the banner shows.</summary>
    public const int MaxItemsLimit = 10;

    /// <summary>The shortest automatic interval; anything shorter reads as flicker.</summary>
    public const int MinIntervalSeconds = 3;

    /// <summary>The longest automatic interval.</summary>
    public const int MaxIntervalSeconds = 30;

    /// <summary>The shortest window in which a release counts as new.</summary>
    public const int MinReleaseDays = 1;

    /// <summary>The longest window in which a release counts as new.</summary>
    public const int MaxReleaseDays = 365;

    /// <summary>
    /// Builds settings from the stored plugin configuration - the one place
    /// both the injected tag and the server-side titles take them from.
    /// </summary>
    /// <param name="configuration">The plugin configuration.</param>
    /// <returns>Normalised settings.</returns>
    public static SpotlightSettings FromConfiguration(PluginConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(configuration);

        return Normalize(
            configuration.SpotlightSources,
            configuration.SpotlightMaxItems,
            configuration.SpotlightIntervalSeconds,
            configuration.SpotlightIncludeMovies,
            configuration.SpotlightIncludeSeries,
            configuration.SpotlightHideWatched,
            configuration.SpotlightReleaseDays);
    }

    /// <summary>
    /// Builds settings from raw configuration values, repairing anything out
    /// of range instead of rejecting it.
    /// </summary>
    /// <param name="sources">The configured, comma-separated source identifiers; may be <c>null</c> or hold unknown ones.</param>
    /// <param name="maxItems">The configured number of titles.</param>
    /// <param name="intervalSeconds">The configured interval; zero or less turns auto-advance off.</param>
    /// <param name="includeMovies">Whether movies are configured as eligible.</param>
    /// <param name="includeSeries">Whether series are configured as eligible.</param>
    /// <param name="hideWatched">Whether watched titles are configured to be left out.</param>
    /// <param name="releaseDays">The configured new-release window; zero or less means no limit.</param>
    /// <returns>Settings the client script can use without further checks.</returns>
    public static SpotlightSettings Normalize(
        string? sources,
        int maxItems,
        int intervalSeconds,
        bool includeMovies,
        bool includeSeries,
        bool hideWatched,
        int releaseDays)
    {
        // Neither type selected would make every query come back empty. A
        // blank banner is a worse reading of that than "no restriction".
        var noTypeSelected = !includeMovies && !includeSeries;

        return new SpotlightSettings(
            SpotlightSourceCatalog.Resolve(sources),
            Math.Clamp(maxItems, MinItems, MaxItemsLimit),
            intervalSeconds <= 0 ? 0 : Math.Clamp(intervalSeconds, MinIntervalSeconds, MaxIntervalSeconds),
            includeMovies || noTypeSelected,
            includeSeries || noTypeSelected,
            hideWatched,
            // Zero is a setting ("no limit"), like the interval's zero.
            releaseDays <= 0 ? 0 : Math.Clamp(releaseDays, MinReleaseDays, MaxReleaseDays));
    }
}
