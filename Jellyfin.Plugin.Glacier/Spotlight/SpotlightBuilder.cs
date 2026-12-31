using Jellyfin.Data.Enums;
using Jellyfin.Database.Implementations.Entities;
using Jellyfin.Database.Implementations.Enums;
using MediaBrowser.Controller.Dto;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.TV;
using MediaBrowser.Model.Entities;
using MediaBrowser.Model.Querying;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Glacier.Spotlight;

/// <summary>
/// Assembles one user's Spotlight titles on the server - the same selection
/// <c>Web/spotlight.js</c> makes when it has to query on its own, from the same
/// sources in the same order (ADR-0002, ADR-0004).
/// </summary>
/// <remarks>
/// Every query carries the user, so <see cref="ILibraryManager"/> narrows it to
/// that user's libraries and parental limits. The one exception is a lookup by
/// id, which it does not narrow; those results are checked with
/// <c>BaseItem.IsVisible</c>. Synchronous and slow by
/// nature - it is the database work the cache exists to keep off the request.
/// </remarks>
internal sealed class SpotlightBuilder
{
    /// <summary>
    /// How many recent episodes the new-releases source looks at to find the
    /// series they belong to. A banner, not a report.
    /// </summary>
    private const int ReleaseEpisodeLimit = 60;

    private readonly ILibraryManager _libraryManager;
    private readonly ITVSeriesManager _tvSeriesManager;
    private readonly IDtoService _dtoService;
    private readonly IUserDataManager _userDataManager;
    private readonly ILogger _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="SpotlightBuilder"/> class.
    /// </summary>
    /// <param name="libraryManager">The library manager.</param>
    /// <param name="tvSeriesManager">The TV series manager, for next up.</param>
    /// <param name="dtoService">The DTO service.</param>
    /// <param name="userDataManager">The user data manager, for watched state.</param>
    /// <param name="logger">The logger.</param>
    public SpotlightBuilder(
        ILibraryManager libraryManager,
        ITVSeriesManager tvSeriesManager,
        IDtoService dtoService,
        IUserDataManager userDataManager,
        ILogger logger)
    {
        _libraryManager = libraryManager;
        _tvSeriesManager = tvSeriesManager;
        _dtoService = dtoService;
        _userDataManager = userDataManager;
        _logger = logger;
    }

    /// <summary>
    /// Builds the slides for one user.
    /// </summary>
    /// <param name="user">The user.</param>
    /// <param name="settings">The normalised Spotlight settings.</param>
    /// <returns>At most <see cref="SpotlightSettings.MaxItems"/> slides, each with a backdrop.</returns>
    /// <exception cref="InvalidOperationException">Every source failed; an empty banner would be stored in place of a working one.</exception>
    public IReadOnlyList<SpotlightEntryDto> Build(User user, SpotlightSettings settings)
    {
        ArgumentNullException.ThrowIfNull(user);
        ArgumentNullException.ThrowIfNull(settings);

        // The fields the slide reads that are not on every DTO anyway.
        var options = new DtoOptions(false)
        {
            Fields = [ItemFields.Overview, ItemFields.Genres],
            ImageTypes = [ImageType.Backdrop],
            ImageTypeLimit = 1,
            EnableImages = true,
            EnableUserData = true
        };

        var sources = settings.Sources.Split(',');
        var lists = new List<IReadOnlyList<Candidate>>(sources.Length);
        Exception? lastFailure = null;
        foreach (var source in sources)
        {
            try
            {
                lists.Add(Source(source, user, settings, options));
            }
#pragma warning disable CA1031 // As in the client: a failing source costs its slides, not the banner.
            catch (Exception ex)
#pragma warning restore CA1031
            {
                _logger.LogWarning(ex, "Glacier Spotlight: source {Source} failed for user {UserId}.", source, user.Id);
                lastFailure = ex;
                lists.Add(Array.Empty<Candidate>());
            }
        }

        if (lastFailure is not null && lists.All(list => list.Count == 0))
        {
            throw new InvalidOperationException("Every Spotlight source failed.", lastFailure);
        }

        return SpotlightMixer
            .Mix(lists, settings.MaxItems, candidate => candidate.Display.Id, candidate => candidate.Display.HasImage(ImageType.Backdrop, 0))
            .Select(candidate => new SpotlightEntryDto(
                _dtoService.GetBaseItemDto(candidate.Display, options, user),
                candidate.Play is null ? null : _dtoService.GetBaseItemDto(candidate.Play, options, user)))
            .ToList();
    }

    private static IReadOnlyList<Candidate> Own(IEnumerable<BaseItem> items) =>
        items.Select(item => new Candidate(item, null)).ToList();

    private static IReadOnlyList<BaseItemKind> Kinds(SpotlightSettings settings)
    {
        var kinds = new List<BaseItemKind>(2);
        if (settings.IncludeMovies)
        {
            kinds.Add(BaseItemKind.Movie);
        }

        if (settings.IncludeSeries)
        {
            kinds.Add(BaseItemKind.Series);
        }

        return kinds;
    }

    private IReadOnlyList<Candidate> Source(string source, User user, SpotlightSettings settings, DtoOptions options)
    {
        // Each source fetches twice what the banner shows, like the client:
        // some candidates lack a backdrop or repeat another source's title.
        var limit = settings.MaxItems * 2;
        switch (source)
        {
            case "continue":
                return ContinueWatching(user, settings, limit, options);
            case "recent":
                return Own(SpotlightMixer.NewestFirst(
                    PerType(user, settings, Kinds(settings), limit, options, query => query.OrderBy = [(ItemSortBy.DateCreated, SortOrder.Descending)]),
                    item => item.DateCreated,
                    limit));
            case "releases":
                return Releases(user, settings, limit, options);
            case "favorites":
                return Own(SpotlightMixer.Interleave(
                    PerType(user, settings, Kinds(settings), limit, options, query =>
                    {
                        query.IsFavorite = true;
                        query.OrderBy = [(ItemSortBy.Random, SortOrder.Ascending)];
                    }),
                    limit));
            case "random":
                return Own(SpotlightMixer.Interleave(
                    PerType(user, settings, Kinds(settings), limit, options, query => query.OrderBy = [(ItemSortBy.Random, SortOrder.Ascending)]),
                    limit));
            default:
                return Array.Empty<Candidate>();
        }
    }

    // One query per item type - see SpotlightMixer for why.
    private List<IReadOnlyList<BaseItem>> PerType(
        User user,
        SpotlightSettings settings,
        IReadOnlyList<BaseItemKind> kinds,
        int limit,
        DtoOptions options,
        Action<InternalItemsQuery> shape)
    {
        var lists = new List<IReadOnlyList<BaseItem>>(kinds.Count);
        foreach (var kind in kinds)
        {
            var query = new InternalItemsQuery(user)
            {
                Recursive = true,
                IncludeItemTypes = [kind],
                Limit = limit,
                ImageTypes = [ImageType.Backdrop],
                IsPlayed = settings.HideWatched ? false : null,
                EnableTotalRecordCount = false,
                DtoOptions = options
            };
            shape(query);
            lists.Add(_libraryManager.GetItemList(query));
        }

        return lists;
    }

    // Mirrors GET /UserItems/Resume and GET /Shows/NextUp. HideWatched does
    // not apply: a resume point is not watched, and next up is by definition
    // unwatched.
    private List<Candidate> ContinueWatching(User user, SpotlightSettings settings, int limit, DtoOptions options)
    {
        var resumeKinds = new List<BaseItemKind>(2);
        if (settings.IncludeMovies)
        {
            resumeKinds.Add(BaseItemKind.Movie);
        }

        if (settings.IncludeSeries)
        {
            resumeKinds.Add(BaseItemKind.Episode);
        }

        var resume = _libraryManager.GetItemsResult(new InternalItemsQuery(user)
        {
            OrderBy = [(ItemSortBy.DatePlayed, SortOrder.Descending)],
            IsResumable = true,
            Limit = limit,
            Recursive = true,
            MediaTypes = [MediaType.Video],
            IsVirtualItem = false,
            CollapseBoxSetItems = false,
            IncludeOwnedItems = true,
            IncludeItemTypes = resumeKinds.ToArray(),
            EnableTotalRecordCount = false,
            DtoOptions = options
        }).Items;

        var nextUp = settings.IncludeSeries
            ? _tvSeriesManager.GetNextUp(
                new NextUpQuery { User = user, Limit = limit, EnableResumable = false, EnableTotalRecordCount = false },
                options).Items
            : Array.Empty<BaseItem>();

        var items = resume.Concat(nextUp).ToList();
        var series = SeriesById(user, items.OfType<Episode>().Select(episode => episode.SeriesId), options);

        // The slide shows the series, Play starts the episode.
        var result = new List<Candidate>(items.Count);
        foreach (var item in items)
        {
            if (item is not Episode episode)
            {
                result.Add(new Candidate(item, item));
            }
            else if (series.TryGetValue(episode.SeriesId, out var parent))
            {
                result.Add(new Candidate(parent, episode));
            }
        }

        return result;
    }

    // A movie is as new as its premiere, a series as its newest aired episode.
    private List<Candidate> Releases(User user, SpotlightSettings settings, int limit, DtoOptions options)
    {
        var now = DateTime.UtcNow;
        DateTime? since = settings.ReleaseDays > 0 ? now.AddDays(-settings.ReleaseDays) : null;
        var dated = new List<(BaseItem Item, DateTime? Aired)>();

        if (settings.IncludeMovies)
        {
            var movies = PerType(user, settings, [BaseItemKind.Movie], limit, options, query =>
            {
                query.OrderBy = [(ItemSortBy.PremiereDate, SortOrder.Descending)];
                query.MaxPremiereDate = now;
                query.MinPremiereDate = since;
            })[0];
            dated.AddRange(movies.Select(movie => (movie, movie.PremiereDate)));
        }

        if (settings.IncludeSeries)
        {
            var episodes = _libraryManager.GetItemList(new InternalItemsQuery(user)
            {
                Recursive = true,
                IncludeItemTypes = [BaseItemKind.Episode],
                OrderBy = [(ItemSortBy.PremiereDate, SortOrder.Descending)],
                MaxPremiereDate = now,
                MinPremiereDate = since,
                Limit = ReleaseEpisodeLimit,
                EnableTotalRecordCount = false,
                DtoOptions = new DtoOptions(false) { EnableImages = false, EnableUserData = false }
            });

            var aired = new Dictionary<Guid, DateTime?>();
            var order = new List<Guid>();
            foreach (var episode in episodes.OfType<Episode>())
            {
                if (!episode.SeriesId.Equals(Guid.Empty) && aired.TryAdd(episode.SeriesId, episode.PremiereDate))
                {
                    order.Add(episode.SeriesId);
                }
            }

            var series = SeriesById(user, order, options);
            foreach (var id in order)
            {
                if (series.TryGetValue(id, out var show) && !(settings.HideWatched && IsPlayed(user, show)))
                {
                    dated.Add((show, aired[id]));
                }
            }
        }

        return dated
            .OrderByDescending(entry => entry.Aired ?? DateTime.MinValue)
            .Select(entry => new Candidate(entry.Item, null))
            .ToList();
    }

    private Dictionary<Guid, BaseItem> SeriesById(User user, IEnumerable<Guid> ids, DtoOptions options)
    {
        var wanted = ids.Where(id => !id.Equals(Guid.Empty)).Distinct().ToArray();
        if (wanted.Length == 0)
        {
            return new Dictionary<Guid, BaseItem>();
        }

        // LibraryManager does not narrow an id lookup to the user's libraries.
        return _libraryManager
            .GetItemList(new InternalItemsQuery(user) { ItemIds = wanted, EnableTotalRecordCount = false, DtoOptions = options })
            .Where(item => item.IsVisible(user))
            .GroupBy(item => item.Id)
            .ToDictionary(group => group.Key, group => group.First());
    }

    private bool IsPlayed(User user, BaseItem item)
    {
        var data = _userDataManager.GetUserData(user, item);
        return data is not null && item.IsPlayed(user, data);
    }

    // What one slide shows, and what Play starts if that is fixed already.
    private sealed record Candidate(BaseItem Display, BaseItem? Play);
}
