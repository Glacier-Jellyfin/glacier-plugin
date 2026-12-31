namespace Jellyfin.Plugin.Glacier.Spotlight;

/// <summary>
/// The places the Spotlight can take its titles from. Each identifier stands
/// for one query shape in the client script; any combination may be selected,
/// and the script mixes the selected ones in turn. What a source is called
/// lives in the string tables, not here, because that differs per language.
/// </summary>
/// <remarks>
/// Stored in configuration as a comma-separated string, not a list of enums,
/// on purpose: <c>XmlSerializer</c> throws on an enum value it does not know,
/// which would take the whole plugin configuration down after a downgrade or
/// a hand edit. Unknown identifiers are dropped instead (ADR-0002). Pure, like
/// <see cref="Theme.AccentCatalog"/>.
/// </remarks>
internal static class SpotlightSourceCatalog
{
    /// <summary>
    /// The selection used when configuration names no known source: what
    /// the Spotlight showed before sources became selectable - continue
    /// watching, filled up with recently added titles.
    /// </summary>
    public const string DefaultSelection = "continue,recent";

    /// <remarks>
    /// The order the sources are offered and mixed in: from the most personal
    /// to the least, so continue watching always takes the first slide.
    /// </remarks>
    private static readonly string[] _order =
        ["continue", "recent", "releases", "favorites", "random"];

    /// <summary>
    /// Gets the source identifiers, in the order they are offered and mixed.
    /// </summary>
    public static IReadOnlyList<string> Ids => _order;

    /// <summary>
    /// Determines whether an identifier names a source this build knows.
    /// </summary>
    /// <param name="id">The identifier to test; may be <c>null</c>.</param>
    /// <returns><c>true</c> if the source exists.</returns>
    public static bool Exists(string? id) => Find(id) is not null;

    /// <summary>
    /// Resolves a configured selection to one the client script can use as it
    /// is: known identifiers only, each once, in catalog order, in the
    /// catalog's own spelling.
    /// </summary>
    /// <remarks>
    /// The client script compares identifiers exactly, so casing, whitespace,
    /// duplicates and order are normalised here rather than there. A selection
    /// with no known source falls back to <see cref="DefaultSelection"/>: an
    /// empty banner is a worse reading of it than the default, and the
    /// Spotlight has its own switch for "off".
    /// </remarks>
    /// <param name="selection">The configured, comma-separated identifiers; may be <c>null</c>.</param>
    /// <returns>A non-empty, comma-separated selection of catalog identifiers.</returns>
    public static string Resolve(string? selection)
    {
        var chosen = (selection ?? string.Empty)
            .Split(',')
            .Select(Find)
            .Where(id => id is not null)
            .ToHashSet(StringComparer.Ordinal);

        var ordered = _order.Where(chosen.Contains).ToArray();
        return ordered.Length == 0 ? DefaultSelection : string.Join(',', ordered);
    }

    private static string? Find(string? id)
    {
        if (string.IsNullOrWhiteSpace(id))
        {
            return null;
        }

        var trimmed = id.Trim();
        foreach (var known in _order)
        {
            if (string.Equals(known, trimmed, StringComparison.OrdinalIgnoreCase))
            {
                return known;
            }
        }

        return null;
    }
}
