namespace Jellyfin.Plugin.Glacier.Spotlight;

/// <summary>
/// How the Spotlight combines lists of titles: the selected sources with each
/// other, and one source's per-type lists with each other. Pure - no Jellyfin
/// types, no I/O - so the order a user sees is pinned by tests.
/// </summary>
/// <remarks>
/// Jellyfin 12 answers an item query that names several item types
/// (<c>Movie,Series</c>) an order of magnitude slower than one query per type
/// - measured on the test server at 40-180 s against 3-6 s. Every library
/// query is therefore made once per type, and the lists are joined here.
/// </remarks>
internal static class SpotlightMixer
{
    /// <summary>
    /// Mixes the sources in turn - first of each, then second of each - so
    /// every source gets a slide, keeping only eligible entries, each key once.
    /// </summary>
    /// <typeparam name="T">The entry type.</typeparam>
    /// <typeparam name="TKey">The type of an entry's identity.</typeparam>
    /// <param name="lists">One list per source, in source order.</param>
    /// <param name="max">The most entries to return.</param>
    /// <param name="key">An entry's identity; a later entry with a key already taken is skipped.</param>
    /// <param name="eligible">Whether an entry can be shown at all.</param>
    /// <returns>At most <paramref name="max"/> entries.</returns>
    public static IReadOnlyList<T> Mix<T, TKey>(
        IReadOnlyList<IReadOnlyList<T>> lists,
        int max,
        Func<T, TKey> key,
        Func<T, bool> eligible)
        where TKey : notnull
    {
        ArgumentNullException.ThrowIfNull(lists);
        ArgumentNullException.ThrowIfNull(key);
        ArgumentNullException.ThrowIfNull(eligible);

        var seen = new HashSet<TKey>();
        var result = new List<T>();
        for (var round = 0; result.Count < max; round++)
        {
            var any = false;
            for (var i = 0; i < lists.Count && result.Count < max; i++)
            {
                if (round >= lists[i].Count)
                {
                    continue;
                }

                any = true;
                var item = lists[i][round];
                if (eligible(item) && seen.Add(key(item)))
                {
                    result.Add(item);
                }
            }

            if (!any)
            {
                break;
            }
        }

        return result;
    }

    /// <summary>
    /// Joins per-type lists whose order carries no date - random, favourites -
    /// by taking one of each type in turn, so neither type crowds out the other.
    /// </summary>
    /// <typeparam name="T">The item type.</typeparam>
    /// <param name="lists">One list per item type.</param>
    /// <param name="limit">The most items to return.</param>
    /// <returns>The interleaved items.</returns>
    public static IReadOnlyList<T> Interleave<T>(IReadOnlyList<IReadOnlyList<T>> lists, int limit)
    {
        ArgumentNullException.ThrowIfNull(lists);

        var result = new List<T>();
        for (var round = 0; result.Count < limit; round++)
        {
            var any = false;
            foreach (var list in lists)
            {
                if (round < list.Count && result.Count < limit)
                {
                    any = true;
                    result.Add(list[round]);
                }
            }

            if (!any)
            {
                break;
            }
        }

        return result;
    }

    /// <summary>
    /// Joins lists into one, newest first, as the single query across all
    /// types would have returned them. Undated items go last; items with equal
    /// dates keep their list order.
    /// </summary>
    /// <typeparam name="T">The item type.</typeparam>
    /// <param name="lists">The lists to join.</param>
    /// <param name="date">An item's date, if it has one.</param>
    /// <param name="limit">The most items to return.</param>
    /// <returns>The joined items.</returns>
    public static IReadOnlyList<T> NewestFirst<T>(IReadOnlyList<IReadOnlyList<T>> lists, Func<T, DateTime?> date, int limit)
    {
        ArgumentNullException.ThrowIfNull(lists);
        ArgumentNullException.ThrowIfNull(date);

        // OrderByDescending is stable; the undated key sorts below every date.
        return lists
            .SelectMany(list => list)
            .OrderByDescending(item => date(item) ?? DateTime.MinValue)
            .Take(limit)
            .ToList();
    }
}
