using MediaBrowser.Model.Tasks;

namespace Jellyfin.Plugin.Glacier.Spotlight;

/// <summary>
/// The scheduled task that rebuilds every user's Spotlight titles: on server
/// start, so the first visit after a restart does not wait, and daily, so
/// random titles and new releases move on without any library change
/// (ADR-0004). Listed in the dashboard, where it can be run by hand and its
/// triggers changed.
/// </summary>
/// <remarks>
/// Public because Jellyfin finds scheduled tasks among a plugin's exported types.
/// </remarks>
public sealed class RefreshSpotlightTask : IScheduledTask
{
    private readonly SpotlightCache _cache;

    /// <summary>
    /// Initializes a new instance of the <see cref="RefreshSpotlightTask"/> class.
    /// </summary>
    /// <param name="cache">The cache to fill.</param>
    public RefreshSpotlightTask(SpotlightCache cache)
    {
        _cache = cache;
    }

    /// <inheritdoc />
    public string Name => "Refresh Spotlight";

    /// <inheritdoc />
    public string Key => "GlacierRefreshSpotlight";

    /// <inheritdoc />
    public string Description => "Rebuilds the Glacier Spotlight titles of every user. Library changes, watched state and favourites also rebuild them on their own.";

    /// <inheritdoc />
    public string Category => "Glacier";

    /// <inheritdoc />
    public Task ExecuteAsync(IProgress<double> progress, CancellationToken cancellationToken)
    {
        if (Plugin.Instance?.Configuration.SpotlightEnabled != true)
        {
            _cache.Clear();
            return Task.CompletedTask;
        }

        return _cache.RefreshAllAsync(progress, cancellationToken);
    }

    /// <inheritdoc />
    public IEnumerable<TaskTriggerInfo> GetDefaultTriggers() =>
    [
        new TaskTriggerInfo { Type = TaskTriggerInfoType.StartupTrigger },
        new TaskTriggerInfo { Type = TaskTriggerInfoType.DailyTrigger, TimeOfDayTicks = TimeSpan.FromHours(4).Ticks }
    ];
}
