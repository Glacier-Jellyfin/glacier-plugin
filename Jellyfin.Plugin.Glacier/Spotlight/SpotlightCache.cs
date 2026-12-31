using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.TV;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Glacier.Spotlight;

/// <summary>
/// Keeps every user's Spotlight titles ready on the server, so the banner no
/// longer waits for the library queries behind it (ADR-0004).
/// </summary>
/// <remarks>
/// A user's titles are built on first request - or ahead of it by
/// <see cref="RefreshSpotlightTask"/> - and served from memory from then on.
/// When they go stale (<see cref="SpotlightRefreshService"/> decides when),
/// the old titles keep being served while new ones are built. Nothing is
/// written to disk; a restart starts empty.
/// </remarks>
public sealed class SpotlightCache
{
    private readonly StaleWhileRevalidateCache<Guid, IReadOnlyList<SpotlightEntryDto>> _cache;
    private readonly SpotlightBuilder _builder;
    private readonly IUserManager _userManager;

    /// <summary>
    /// Initializes a new instance of the <see cref="SpotlightCache"/> class.
    /// </summary>
    /// <param name="libraryManager">The library manager.</param>
    /// <param name="tvSeriesManager">The TV series manager.</param>
    /// <param name="dtoService">The DTO service.</param>
    /// <param name="userDataManager">The user data manager.</param>
    /// <param name="userManager">The user manager.</param>
    /// <param name="logger">The logger.</param>
    public SpotlightCache(
        ILibraryManager libraryManager,
        ITVSeriesManager tvSeriesManager,
        IDtoService dtoService,
        IUserDataManager userDataManager,
        IUserManager userManager,
        ILogger<SpotlightCache> logger)
    {
        _userManager = userManager;
        _builder = new SpotlightBuilder(libraryManager, tvSeriesManager, dtoService, userDataManager, logger);
        _cache = new StaleWhileRevalidateCache<Guid, IReadOnlyList<SpotlightEntryDto>>(
            Build,
            (userId, ex) => logger.LogWarning(ex, "Glacier Spotlight: could not build the titles for user {UserId}.", userId));
    }

    /// <summary>
    /// Gets a user's titles: at once if they were built before, otherwise
    /// once the first build finishes.
    /// </summary>
    /// <param name="userId">The user, as authenticated - never taken from the request.</param>
    /// <param name="cancellationToken">Stops waiting for a first build.</param>
    /// <returns>The titles, or <c>null</c> if none could be built.</returns>
    public Task<IReadOnlyList<SpotlightEntryDto>?> GetAsync(Guid userId, CancellationToken cancellationToken) =>
        _cache.GetAsync(userId, cancellationToken);

    /// <summary>
    /// Marks one user's titles stale and rebuilds them in the background.
    /// </summary>
    /// <param name="userId">The user.</param>
    public void Invalidate(Guid userId) => _cache.Invalidate(userId);

    /// <summary>
    /// Marks every user's titles stale and rebuilds them in the background.
    /// </summary>
    public void InvalidateAll() => _cache.InvalidateAll();

    /// <summary>
    /// Forgets every user's titles.
    /// </summary>
    public void Clear() => _cache.Clear();

    /// <summary>
    /// Rebuilds the titles of every user on the server, one after another.
    /// </summary>
    /// <param name="progress">Told the completed percentage.</param>
    /// <param name="cancellationToken">Stops waiting.</param>
    /// <returns>A task that completes when every user was handled.</returns>
    public Task RefreshAllAsync(IProgress<double>? progress, CancellationToken cancellationToken) =>
        _cache.RefreshAsync(_userManager.GetUsersIds().ToArray(), progress, cancellationToken);

    private IReadOnlyList<SpotlightEntryDto>? Build(Guid userId)
    {
        var configuration = Plugin.Instance?.Configuration;
        if (configuration is null || !configuration.SpotlightEnabled)
        {
            return null;
        }

        var user = _userManager.GetUserById(userId);
        if (user is null)
        {
            _cache.Remove(userId);
            return null;
        }

        return _builder.Build(user, SpotlightSettings.FromConfiguration(configuration));
    }
}
