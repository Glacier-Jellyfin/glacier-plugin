using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Glacier.Injection;

/// <summary>
/// Inserts Glacier's tags into jellyfin-web's <c>index.html</c>.
/// </summary>
/// <remarks>
/// Pure - HTML in, HTML out, no Jellyfin or ASP.NET types - so that every rule
/// that keeps the web client alive is covered by a unit test rather than by a
/// live server (ADR-0001). Other plugins rewrite the same document; this only
/// ever adds Glacier's own tags, at most one per marker, and never touches
/// theirs.
/// </remarks>
internal static class ScriptTagInjector
{
    /// <summary>
    /// The attribute that marks the Spotlight's script tag. Its presence is what
    /// makes a second pass a no-op.
    /// </summary>
    public const string Marker = "data-glacier";

    private const string BodyClose = "</body>";

    /// <summary>
    /// Returns <paramref name="html"/> with <paramref name="tag"/> inserted
    /// immediately before the last <c>&lt;/body&gt;</c>, keyed on
    /// <see cref="Marker"/>.
    /// </summary>
    /// <param name="html">The document as served by the static file handler.</param>
    /// <param name="tag">The complete tag to insert; must carry <see cref="Marker"/>.</param>
    /// <returns>The document with exactly one tag carrying <see cref="Marker"/>.</returns>
    /// <exception cref="ArgumentException">The tag does not carry the marker.</exception>
    public static string Inject(string html, string tag) => Inject(html, tag, Marker);

    /// <summary>
    /// Returns <paramref name="html"/> with <paramref name="tag"/> inserted
    /// immediately before the last <c>&lt;/body&gt;</c>.
    /// </summary>
    /// <remarks>
    /// The last, not the first: an inline script or a comment may contain the
    /// literal text, while the document's real closing tag is always the last
    /// one. Returns the input unchanged if <paramref name="marker"/> is already
    /// present or there is no closing tag to anchor on - a document of an
    /// unexpected shape is served as it is, never repaired.
    /// </remarks>
    /// <param name="html">The document as served by the static file handler.</param>
    /// <param name="tag">The complete tag to insert; must carry <paramref name="marker"/>.</param>
    /// <param name="marker">The attribute name identifying this tag.</param>
    /// <returns>The document with exactly one tag carrying <paramref name="marker"/>.</returns>
    /// <exception cref="ArgumentException">The tag does not carry the marker, which would make injection repeat on every pass.</exception>
    public static string Inject(string html, string tag, string marker)
    {
        ArgumentNullException.ThrowIfNull(html);
        ArgumentNullException.ThrowIfNull(tag);
        ArgumentException.ThrowIfNullOrEmpty(marker);

        if (!HasMarker(tag, marker))
        {
            throw new ArgumentException($"The tag must carry the {marker} marker.", nameof(tag));
        }

        if (HasMarker(html, marker))
        {
            return html;
        }

        var bodyClose = html.LastIndexOf(BodyClose, StringComparison.OrdinalIgnoreCase);
        if (bodyClose < 0)
        {
            return html;
        }

        return string.Concat(html.AsSpan(0, bodyClose), tag, "\n", html.AsSpan(bodyClose));
    }

    /// <summary>
    /// Determines whether <paramref name="text"/> contains <paramref name="marker"/>
    /// as a whole attribute name.
    /// </summary>
    /// <remarks>
    /// Whole names only: the Spotlight's <c>data-glacier</c> is a prefix of the
    /// icon stylesheet's <c>data-glacier-icons</c>, and a plain substring test
    /// would let the one tag suppress the other.
    /// </remarks>
    /// <param name="text">The text to search.</param>
    /// <param name="marker">The attribute name.</param>
    /// <returns><c>true</c> if the attribute name occurs on its own.</returns>
    internal static bool HasMarker(string text, string marker) =>
        Regex.IsMatch(
            text,
            "(?<![\\w-])" + Regex.Escape(marker) + "(?=[\\s=/>])",
            RegexOptions.CultureInvariant);
}
