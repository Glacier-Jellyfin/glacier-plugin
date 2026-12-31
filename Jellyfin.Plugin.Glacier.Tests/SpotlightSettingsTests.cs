using Jellyfin.Plugin.Glacier.Configuration;
using Jellyfin.Plugin.Glacier.Spotlight;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class SpotlightSourceCatalogTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" , ,")]
    [InlineData("trending,mix")]
    public void Resolve_WithNoKnownSource_FallsBackToTheDefaultSelection(string? configured)
    {
        // A stored value can outlive the sources it names, and "mix" is the
        // retired 1.1.0.0 id; a Spotlight that shows the default is better
        // than one that shows nothing.
        Assert.Equal(SpotlightSourceCatalog.DefaultSelection, SpotlightSourceCatalog.Resolve(configured));
        Assert.Equal("continue,recent", SpotlightSourceCatalog.DefaultSelection);
    }

    [Theory]
    [InlineData("Favorites", "favorites")]
    [InlineData("  random , favorites ", "favorites,random")]
    [InlineData("random,continue,random", "continue,random")]
    [InlineData("releases,nonsense", "releases")]
    public void Resolve_NormalisesToCatalogSpellingOrderAndUniqueness(string configured, string expected)
    {
        // The client script compares identifiers exactly and mixes in the
        // order it is given; continue watching must come first.
        Assert.Equal(expected, SpotlightSourceCatalog.Resolve(configured));
    }

    [Fact]
    public void Ids_AreTheFiveDecidedSources_MostPersonalFirst()
    {
        // ADR-0002 fixes the set; a sixth source is a decision, not a drive-by.
        Assert.Equal(
            new[] { "continue", "recent", "releases", "favorites", "random" },
            SpotlightSourceCatalog.Ids);
    }
}

public class SpotlightSettingsTests
{
    [Theory]
    [InlineData(-5, 1)]
    [InlineData(0, 1)]
    [InlineData(1, 1)]
    [InlineData(5, 5)]
    [InlineData(10, 10)]
    [InlineData(11, 10)]
    public void Normalize_ClampsMaxItems(int configured, int expected)
    {
        Assert.Equal(expected, Normalize(maxItems: configured).MaxItems);
    }

    [Theory]
    [InlineData(-1, 0)]
    [InlineData(0, 0)]
    [InlineData(1, 3)]
    [InlineData(8, 8)]
    [InlineData(30, 30)]
    [InlineData(99, 30)]
    public void Normalize_KeepsZeroAsOffAndClampsEverythingElse(int configured, int expected)
    {
        // Zero is a setting ("never advance"), not a value too small to use -
        // it must not be lifted to the minimum like 1 or 2 are.
        Assert.Equal(expected, Normalize(intervalSeconds: configured).IntervalSeconds);
    }

    [Theory]
    [InlineData(-3, 0)]
    [InlineData(0, 0)]
    [InlineData(1, 1)]
    [InlineData(30, 30)]
    [InlineData(365, 365)]
    [InlineData(1000, 365)]
    public void Normalize_KeepsZeroReleaseDaysAsNoLimitAndClampsTheRest(int configured, int expected)
    {
        Assert.Equal(expected, Normalize(releaseDays: configured).ReleaseDays);
    }

    [Fact]
    public void Normalize_WithNeitherTypeSelected_SelectsBoth()
    {
        var settings = Normalize(includeMovies: false, includeSeries: false);

        Assert.True(settings.IncludeMovies);
        Assert.True(settings.IncludeSeries);
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public void Normalize_WithOneTypeSelected_KeepsTheSelection(bool movies, bool series)
    {
        var settings = Normalize(includeMovies: movies, includeSeries: series);

        Assert.Equal(movies, settings.IncludeMovies);
        Assert.Equal(series, settings.IncludeSeries);
    }

    [Fact]
    public void Normalize_ResolvesTheSourcesThroughTheCatalog()
    {
        Assert.Equal("continue,recent", Normalize(sources: "nonsense").Sources);
        Assert.Equal("favorites,random", Normalize(sources: "RANDOM,favorites").Sources);
    }

    [Fact]
    public void TheConfigurationDefaults_AreTheDecidedDefaults_AndAlreadyNormal()
    {
        // Pins the defaults to ADR-0002, and proves a fresh configuration needs
        // no repair - if it did, a default would sit outside its own range.
        var configuration = new PluginConfiguration();
        var settings = SpotlightSettings.Normalize(
            configuration.SpotlightSources,
            configuration.SpotlightMaxItems,
            configuration.SpotlightIntervalSeconds,
            configuration.SpotlightIncludeMovies,
            configuration.SpotlightIncludeSeries,
            configuration.SpotlightHideWatched,
            configuration.SpotlightReleaseDays);

        Assert.True(configuration.SpotlightEnabled);
        Assert.Equal(new SpotlightSettings("continue,recent", 5, 8, true, true, true, 30), settings);
        Assert.Equal(configuration.SpotlightSources, settings.Sources);
    }

    private static SpotlightSettings Normalize(
        string? sources = "continue,recent",
        int maxItems = 5,
        int intervalSeconds = 8,
        bool includeMovies = true,
        bool includeSeries = true,
        bool hideWatched = true,
        int releaseDays = 30) =>
        SpotlightSettings.Normalize(sources, maxItems, intervalSeconds, includeMovies, includeSeries, hideWatched, releaseDays);
}
