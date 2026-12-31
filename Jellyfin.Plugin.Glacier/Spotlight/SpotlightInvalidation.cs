using Jellyfin.Data.Enums;
using MediaBrowser.Model.Entities;

namespace Jellyfin.Plugin.Glacier.Spotlight;

/// <summary>
/// Which server events make a stored Spotlight list stale, and how long a
/// burst of library events is waited out (ADR-0004). Pure.
/// </summary>
internal static class SpotlightInvalidation
{
    /// <summary>
    /// How long the library has to be quiet before the lists are rebuilt. A
    /// scan reports thousands of items one by one.
    /// </summary>
    public static readonly TimeSpan QuietPeriod = TimeSpan.FromSeconds(60);

    /// <summary>
    /// The longest a library change waits for quiet. Something that keeps
    /// updating items (a long scan, trickplay generation) must not postpone
    /// the rebuild forever.
    /// </summary>
    public static readonly TimeSpan MaxWait = TimeSpan.FromMinutes(10);

    /// <summary>
    /// Determines whether a user-data save changes what one user's Spotlight
    /// shows: watched state (continue watching, hide watched) or favourites.
    /// </summary>
    /// <remarks>
    /// <see cref="UserDataSaveReason.PlaybackProgress"/> is deliberately not
    /// one of them: it arrives every few seconds during playback, and a
    /// position change moves nothing in or out of the banner.
    /// <see cref="UserDataSaveReason.PlaybackFinished"/> is saved on every
    /// stop, finished or not, which is when a resume point appears.
    /// </remarks>
    /// <param name="reason">Why the user data was saved.</param>
    /// <returns><c>true</c> if that user's list must be rebuilt.</returns>
    public static bool AffectsUser(UserDataSaveReason reason) => reason is
        UserDataSaveReason.PlaybackFinished
        or UserDataSaveReason.TogglePlayed
        or UserDataSaveReason.UpdateUserRating
        or UserDataSaveReason.UpdateUserData;

    /// <summary>
    /// Determines whether an added, updated or removed item can be in, or
    /// change, any user's Spotlight. An update counts because a new title
    /// usually gets its backdrop only after it was added, and the banner
    /// shows nothing without one.
    /// </summary>
    /// <param name="kind">The item's kind.</param>
    /// <returns><c>true</c> for movies, series and episodes.</returns>
    public static bool AffectsLibrary(BaseItemKind kind) => kind is
        BaseItemKind.Movie
        or BaseItemKind.Series
        or BaseItemKind.Episode;

    /// <summary>
    /// How long to wait after a library event before rebuilding: the quiet
    /// period, cut short so the rebuild happens at most
    /// <see cref="MaxWait"/> after the first event of the burst.
    /// </summary>
    /// <param name="firstEvent">When the first not yet handled event arrived.</param>
    /// <param name="now">The current time.</param>
    /// <returns>A delay of zero or more.</returns>
    public static TimeSpan DelayAfterLibraryEvent(DateTime firstEvent, DateTime now)
    {
        var left = MaxWait - (now - firstEvent);
        if (left <= TimeSpan.Zero)
        {
            return TimeSpan.Zero;
        }

        return left < QuietPeriod ? left : QuietPeriod;
    }
}
