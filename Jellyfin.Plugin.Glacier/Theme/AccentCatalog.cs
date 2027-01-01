namespace Jellyfin.Plugin.Glacier.Theme;

/// <summary>
/// The set of accents Glacier ships. An accent is a named pair of colour
/// channels and nothing else: everything that gives the theme its character -
/// ground, glass, ink, ice light - lives in <c>glacier.css</c> and is the same
/// whichever accent is chosen. Adding one therefore means adding a file under
/// <c>Theme/accents/</c> and one entry here.
/// </summary>
/// <remarks>
/// <para>
/// Every entry has a file, and the chosen one is always appended - there is no
/// "standard" accent that appends nothing. <c>glacier.css</c> still declares
/// the default's channels so it renders correctly on its own, but which accent
/// a user gets is decided here and only here.
/// </para>
/// <para>
/// Pure by design - no Jellyfin types, no I/O, no configuration - so the
/// selection rules can be tested directly, the same way
/// <see cref="CssBlockMerger"/> is.
/// </para>
/// </remarks>
internal static class AccentCatalog
{
    /// <summary>
    /// The accent used when configuration names none, or names one that no
    /// longer exists - including the retired <c>"none"</c> of earlier releases.
    /// </summary>
    public const string DefaultId = "crevasse";

    /// <remarks>
    /// Held separately from the lookup because <see cref="Dictionary{TKey,
    /// TValue}"/> does not guarantee enumeration order, and this is the order
    /// the accents are offered in: the default first, then the order the
    /// Android TV app offers them in.
    /// </remarks>
    private static readonly string[] _order =
        [DefaultId, "alpenglow", "dawn", "midnightsun", "aurora", "blueice", "polarnight", "twilight", "firn"];

    /// <summary>
    /// Gets the accent identifiers, in the order they should be offered.
    /// </summary>
    /// <remarks>
    /// Display names are per language and live in the configuration page's
    /// string tables (<c>accent.&lt;id&gt;</c>), not here (ADR-0002).
    /// </remarks>
    public static IReadOnlyList<string> Ids => _order;

    /// <summary>
    /// Determines whether an identifier names an accent this build ships.
    /// </summary>
    /// <param name="id">The identifier to test; may be <c>null</c>.</param>
    /// <returns><c>true</c> if the accent exists.</returns>
    public static bool Exists(string? id) => Find(id) is not null;

    /// <summary>
    /// Resolves a configured accent identifier to one that certainly exists.
    /// </summary>
    /// <remarks>
    /// An unknown identifier falls back to <see cref="DefaultId"/> rather than
    /// throwing. A configuration value can outlive the accent it names - a
    /// downgrade, or an accent retired between releases - and a theme plugin
    /// failing to apply is a worse outcome than applying the default one.
    /// </remarks>
    /// <param name="id">The configured identifier; may be <c>null</c>.</param>
    /// <returns>An identifier present in the catalog.</returns>
    public static string Resolve(string? id) => Find(id) ?? DefaultId;

    /// <summary>
    /// Gets the name of the embedded resource holding an accent's CSS.
    /// </summary>
    /// <param name="id">The configured identifier; may be <c>null</c>.</param>
    /// <returns>The manifest resource name for the resolved accent.</returns>
    public static string ResourceName(string? id) =>
        $"Jellyfin.Plugin.Glacier.Theme.accents.{Resolve(id)}.css";

    /// <summary>
    /// Returns the catalog's own spelling of an identifier, so that a value
    /// differing only in case round-trips to the right resource name; or
    /// <c>null</c> if the catalog does not know it.
    /// </summary>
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
