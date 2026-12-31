using Jellyfin.Data.Enums;
using Jellyfin.Plugin.Glacier.Spotlight;
using MediaBrowser.Model.Entities;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class SpotlightMixerTests
{
    private static readonly IReadOnlyList<IReadOnlyList<string>> _sources =
    [
        ["c1", "c2", "c3"],
        ["r1", "c1", "r2"],
        ["n1"]
    ];

    [Fact]
    public void Mix_TakesTheSourcesInTurn()
    {
        // First of each, then second of each: every source gets a slide.
        Assert.Equal(new[] { "c1", "r1", "n1", "c2", "c3", "r2" }, SpotlightMixer.Mix(_sources, 10, s => s, _ => true));
    }

    [Fact]
    public void Mix_SkipsIneligibleAndRepeatedEntriesAndStopsAtMax()
    {
        var mixed = SpotlightMixer.Mix(_sources, 3, s => s, s => s != "r1");

        // r1 has no backdrop, the second c1 is a repeat.
        Assert.Equal(new[] { "c1", "n1", "c2" }, mixed);
    }

    [Fact]
    public void Mix_WithNoListsIsEmpty()
    {
        Assert.Empty(SpotlightMixer.Mix(Array.Empty<IReadOnlyList<string>>(), 5, s => s, _ => true));
    }

    [Fact]
    public void Interleave_AlternatesTypesUntilTheLimit()
    {
        IReadOnlyList<IReadOnlyList<string>> lists = [["m1", "m2", "m3"], ["s1"]];

        Assert.Equal(new[] { "m1", "s1", "m2" }, SpotlightMixer.Interleave(lists, 3));
        Assert.Equal(new[] { "m1", "s1", "m2", "m3" }, SpotlightMixer.Interleave(lists, 10));
    }

    [Fact]
    public void NewestFirst_JoinsByDateWithUndatedLastAndTiesInListOrder()
    {
        var day = new DateTime(2026, 9, 14, 0, 0, 0, DateTimeKind.Utc);
        var dates = new Dictionary<string, DateTime?>
        {
            ["movie-old"] = day.AddDays(-3),
            ["movie-tie"] = day,
            ["movie-undated"] = null,
            ["series-new"] = day.AddDays(1),
            ["series-tie"] = day
        };
        IReadOnlyList<IReadOnlyList<string>> lists = [["movie-tie", "movie-old", "movie-undated"], ["series-new", "series-tie"]];

        Assert.Equal(
            new[] { "series-new", "movie-tie", "series-tie", "movie-old", "movie-undated" },
            SpotlightMixer.NewestFirst(lists, id => dates[id], 10));
        Assert.Equal(new[] { "series-new", "movie-tie" }, SpotlightMixer.NewestFirst(lists, id => dates[id], 2));
    }
}

public class SpotlightInvalidationTests
{
    [Theory]
    [InlineData(UserDataSaveReason.PlaybackFinished, true)]
    [InlineData(UserDataSaveReason.TogglePlayed, true)]
    [InlineData(UserDataSaveReason.UpdateUserRating, true)]
    [InlineData(UserDataSaveReason.UpdateUserData, true)]
    [InlineData(UserDataSaveReason.PlaybackProgress, false)]
    [InlineData(UserDataSaveReason.PlaybackStart, false)]
    [InlineData(UserDataSaveReason.Import, false)]
    public void AffectsUser_OnlyForWatchedStateAndFavourites(UserDataSaveReason reason, bool expected)
    {
        // PlaybackProgress arrives every few seconds while something plays; a
        // rebuild on each would be pure load.
        Assert.Equal(expected, SpotlightInvalidation.AffectsUser(reason));
    }

    [Theory]
    [InlineData(BaseItemKind.Movie, true)]
    [InlineData(BaseItemKind.Series, true)]
    [InlineData(BaseItemKind.Episode, true)]
    [InlineData(BaseItemKind.Season, false)]
    [InlineData(BaseItemKind.Audio, false)]
    [InlineData(BaseItemKind.Photo, false)]
    public void AffectsLibrary_OnlyForWhatTheBannerCanShow(BaseItemKind kind, bool expected)
    {
        Assert.Equal(expected, SpotlightInvalidation.AffectsLibrary(kind));
    }

    [Fact]
    public void DelayAfterLibraryEvent_WaitsTheQuietPeriodButNeverPastTheMaximum()
    {
        var first = new DateTime(2026, 9, 14, 12, 0, 0, DateTimeKind.Utc);

        Assert.Equal(SpotlightInvalidation.QuietPeriod, SpotlightInvalidation.DelayAfterLibraryEvent(first, first));
        Assert.Equal(SpotlightInvalidation.QuietPeriod, SpotlightInvalidation.DelayAfterLibraryEvent(first, first.AddMinutes(5)));
        Assert.Equal(TimeSpan.FromSeconds(20), SpotlightInvalidation.DelayAfterLibraryEvent(first, first + SpotlightInvalidation.MaxWait - TimeSpan.FromSeconds(20)));
        Assert.Equal(TimeSpan.Zero, SpotlightInvalidation.DelayAfterLibraryEvent(first, first.AddHours(1)));
    }
}

public class StaleWhileRevalidateCacheTests
{
    private static readonly TimeSpan _timeout = TimeSpan.FromSeconds(10);

    [Fact]
    public async Task GetAsync_BuildsOnceAndServesTheStoredValue()
    {
        var builds = 0;
        var cache = new StaleWhileRevalidateCache<int, string>(key => "v" + Interlocked.Increment(ref builds), (_, _) => { });

        Assert.Equal("v1", await cache.GetAsync(1, CancellationToken.None));
        Assert.Equal("v1", await cache.GetAsync(1, CancellationToken.None));
        Assert.Equal(1, builds);
    }

    [Fact]
    public async Task Invalidate_ServesTheStaleValueWhileRebuilding()
    {
        var builds = 0;
        using var release = new ManualResetEventSlim(true);
        var cache = new StaleWhileRevalidateCache<int, string>(
            _ =>
            {
                release.Wait(_timeout);
                return "v" + Interlocked.Increment(ref builds);
            },
            (_, _) => { });
        await cache.GetAsync(1, CancellationToken.None);

        release.Reset();
        cache.Invalidate(1);

        // The rebuild is held; the caller still gets an answer at once.
        Assert.Equal("v1", await cache.GetAsync(1, CancellationToken.None).WaitAsync(_timeout, TestContext.Current.CancellationToken));

        release.Set();
        await Eventually(async () => await cache.GetAsync(1, CancellationToken.None) == "v2");
    }

    [Fact]
    public async Task Invalidate_DuringABuild_IsNotLost()
    {
        var builds = 0;
        using var release = new ManualResetEventSlim(true);
        var cache = new StaleWhileRevalidateCache<int, string>(
            _ =>
            {
                var value = "v" + Interlocked.Increment(ref builds);
                release.Wait(_timeout);
                return value;
            },
            (_, _) => { });
        await cache.GetAsync(1, CancellationToken.None);

        release.Reset();
        cache.Invalidate(1);
        await Eventually(() => Task.FromResult(Volatile.Read(ref builds) == 2));

        // Arrives while build 2 runs, so build 2 is outdated when it finishes.
        cache.Invalidate(1);
        release.Set();

        await Eventually(async () => await cache.GetAsync(1, CancellationToken.None) == "v3");
    }

    [Fact]
    public async Task AFailedRebuild_KeepsThePreviousValueAndIsReported()
    {
        var fail = false;
        var reported = 0;
        var cache = new StaleWhileRevalidateCache<int, string>(
            _ => Volatile.Read(ref fail) ? throw new InvalidOperationException("database gone") : "v1",
            (_, _) => Interlocked.Increment(ref reported));
        await cache.GetAsync(1, CancellationToken.None);

        Volatile.Write(ref fail, true);
        cache.Invalidate(1);

        await Eventually(() => Task.FromResult(Volatile.Read(ref reported) == 1));
        Assert.Equal("v1", await cache.GetAsync(1, CancellationToken.None));
    }

    [Fact]
    public async Task AFailedFirstBuild_ReturnsNull()
    {
        var cache = new StaleWhileRevalidateCache<int, string>(_ => null, (_, _) => { });

        Assert.Null(await cache.GetAsync(1, CancellationToken.None));
    }

    [Fact]
    public async Task Invalidate_ForAKeyNeverRequested_BuildsNothing()
    {
        var builds = 0;
        var cache = new StaleWhileRevalidateCache<int, string>(_ => "v" + Interlocked.Increment(ref builds), (_, _) => { });

        cache.Invalidate(7);
        cache.InvalidateAll();
        await Task.Delay(50, TestContext.Current.CancellationToken);

        Assert.Equal(0, builds);
    }

    [Fact]
    public async Task InvalidateAll_RebuildsEveryStoredKey()
    {
        var builds = new int[3];
        var cache = new StaleWhileRevalidateCache<int, string>(key => key + ":" + Interlocked.Increment(ref builds[key]), (_, _) => { });
        await cache.GetAsync(1, CancellationToken.None);
        await cache.GetAsync(2, CancellationToken.None);

        cache.InvalidateAll();

        await Eventually(async () =>
            await cache.GetAsync(1, CancellationToken.None) == "1:2"
            && await cache.GetAsync(2, CancellationToken.None) == "2:2");
    }

    [Fact]
    public async Task RefreshAsync_BuildsEveryKeyBeforeItCompletes()
    {
        var builds = 0;
        var reports = new List<double>();
        var cache = new StaleWhileRevalidateCache<int, string>(key => key + ":" + Interlocked.Increment(ref builds), (_, _) => { });
        await cache.GetAsync(1, CancellationToken.None);

        await cache.RefreshAsync([1, 2], new SynchronousProgress(reports), CancellationToken.None).WaitAsync(_timeout, TestContext.Current.CancellationToken);

        // Key 1 is rebuilt although it was fresh, key 2 is built for the first time.
        Assert.Equal(3, builds);
        Assert.StartsWith("1:", await cache.GetAsync(1, CancellationToken.None), StringComparison.Ordinal);
        Assert.NotEqual("1:1", await cache.GetAsync(1, CancellationToken.None));
        Assert.Equal(new[] { 50.0, 100.0 }, reports);
        Assert.Equal(3, builds);
    }

    [Fact]
    public async Task RefreshAsync_CompletesWhenABuildFails()
    {
        var cache = new StaleWhileRevalidateCache<int, string>(_ => null, (_, _) => { });

        await cache.RefreshAsync([1], null, CancellationToken.None).WaitAsync(_timeout, TestContext.Current.CancellationToken);
    }

    private static async Task Eventually(Func<Task<bool>> condition)
    {
        var deadline = DateTime.UtcNow + _timeout;
        while (!await condition())
        {
            Assert.True(DateTime.UtcNow < deadline, "condition not met in time");
            await Task.Delay(10);
        }
    }

    // Progress<T> posts to the thread pool; the assertion needs the reports now.
    private sealed class SynchronousProgress(List<double> reports) : IProgress<double>
    {
        public void Report(double value) => reports.Add(value);
    }
}

public class SpotlightEndpointContractTests
{
    [Fact]
    public void TheScript_RequestsTheRouteTheControllerServes()
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(Api.GlacierController.SpotlightResourceName);
        Assert.NotNull(stream);
        using var reader = new StreamReader(stream!);

        Assert.Contains($"\"Glacier/{Api.GlacierController.SpotlightRoute}\"", reader.ReadToEnd(), StringComparison.Ordinal);
    }
}
