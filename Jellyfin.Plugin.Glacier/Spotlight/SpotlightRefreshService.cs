using MediaBrowser.Controller.Library;
using MediaBrowser.Model.Plugins;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Glacier.Spotlight;

/// <summary>
/// Tells <see cref="SpotlightCache"/> when titles have gone stale (ADR-0004):
/// a user's own watched state or favourites change that user's titles at
/// once; added, updated or removed movies, series and episodes change
/// everyone's, after the library has been quiet for a while; saving the
/// plugin configuration changes everyone's at once.
/// </summary>
/// <remarks>
/// Event handlers run on the thread that raised the event - a scan, a
/// playback report - so they only mark and schedule; building happens on the
/// cache's own threads. They also never throw into that caller.
/// </remarks>
internal sealed class SpotlightRefreshService : IHostedService, IDisposable
{
    private readonly SpotlightCache _cache;
    private readonly ILibraryManager _libraryManager;
    private readonly IUserDataManager _userDataManager;
    private readonly ILogger<SpotlightRefreshService> _logger;
    private readonly Timer _libraryTimer;
    private readonly object _libraryGate = new();
    private DateTime? _firstLibraryEvent;

    /// <summary>
    /// Initializes a new instance of the <see cref="SpotlightRefreshService"/> class.
    /// </summary>
    /// <param name="cache">The cache to invalidate.</param>
    /// <param name="libraryManager">The library manager, whose item events are watched.</param>
    /// <param name="userDataManager">The user data manager, whose save events are watched.</param>
    /// <param name="logger">The logger.</param>
    public SpotlightRefreshService(
        SpotlightCache cache,
        ILibraryManager libraryManager,
        IUserDataManager userDataManager,
        ILogger<SpotlightRefreshService> logger)
    {
        _cache = cache;
        _libraryManager = libraryManager;
        _userDataManager = userDataManager;
        _logger = logger;
        _libraryTimer = new Timer(_ => OnLibraryQuiet(), null, Timeout.Infinite, Timeout.Infinite);
    }

    private static bool Enabled => Plugin.Instance?.Configuration.SpotlightEnabled == true;

    /// <inheritdoc />
    public Task StartAsync(CancellationToken cancellationToken)
    {
        _libraryManager.ItemAdded += OnItemChanged;
        _libraryManager.ItemUpdated += OnItemChanged;
        _libraryManager.ItemRemoved += OnItemChanged;
        _userDataManager.UserDataSaved += OnUserDataSaved;
        if (Plugin.Instance is not null)
        {
            Plugin.Instance.ConfigurationChanged += OnConfigurationChanged;
        }

        return Task.CompletedTask;
    }

    /// <inheritdoc />
    public Task StopAsync(CancellationToken cancellationToken)
    {
        _libraryManager.ItemAdded -= OnItemChanged;
        _libraryManager.ItemUpdated -= OnItemChanged;
        _libraryManager.ItemRemoved -= OnItemChanged;
        _userDataManager.UserDataSaved -= OnUserDataSaved;
        if (Plugin.Instance is not null)
        {
            Plugin.Instance.ConfigurationChanged -= OnConfigurationChanged;
        }

        _libraryTimer.Change(Timeout.Infinite, Timeout.Infinite);
        return Task.CompletedTask;
    }

    /// <inheritdoc />
    public void Dispose() => _libraryTimer.Dispose();

    private void OnItemChanged(object? sender, ItemChangeEventArgs e)
    {
        try
        {
            if (!Enabled || e.Item is null || !SpotlightInvalidation.AffectsLibrary(e.Item.GetBaseItemKind()))
            {
                return;
            }

            lock (_libraryGate)
            {
                var now = DateTime.UtcNow;
                _firstLibraryEvent ??= now;
                _libraryTimer.Change(SpotlightInvalidation.DelayAfterLibraryEvent(_firstLibraryEvent.Value, now), Timeout.InfiniteTimeSpan);
            }
        }
#pragma warning disable CA1031 // Never fail the scan that raised the event.
        catch (Exception ex)
#pragma warning restore CA1031
        {
            _logger.LogWarning(ex, "Glacier Spotlight: could not schedule a refresh after a library change.");
        }
    }

    private void OnLibraryQuiet()
    {
        try
        {
            lock (_libraryGate)
            {
                _firstLibraryEvent = null;
            }

            _cache.InvalidateAll();
        }
#pragma warning disable CA1031 // An exception on a timer thread ends the process.
        catch (Exception ex)
#pragma warning restore CA1031
        {
            _logger.LogWarning(ex, "Glacier Spotlight: could not refresh after a library change.");
        }
    }

    private void OnUserDataSaved(object? sender, UserDataSaveEventArgs e)
    {
        try
        {
            if (Enabled && SpotlightInvalidation.AffectsUser(e.SaveReason))
            {
                _cache.Invalidate(e.UserId);
            }
        }
#pragma warning disable CA1031 // Never fail the playback report or API call that raised the event.
        catch (Exception ex)
#pragma warning restore CA1031
        {
            _logger.LogWarning(ex, "Glacier Spotlight: could not refresh after a user data change.");
        }
    }

    private void OnConfigurationChanged(object? sender, BasePluginConfiguration e)
    {
        try
        {
            if (Enabled)
            {
                _cache.InvalidateAll();
            }
            else
            {
                _cache.Clear();
            }
        }
#pragma warning disable CA1031 // Never fail saving the configuration.
        catch (Exception ex)
#pragma warning restore CA1031
        {
            _logger.LogWarning(ex, "Glacier Spotlight: could not refresh after a configuration change.");
        }
    }
}
