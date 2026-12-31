using System.Globalization;
using System.Net;
using Jellyfin.Plugin.Glacier.Spotlight;

namespace Jellyfin.Plugin.Glacier.Injection;

/// <summary>
/// Renders the <c>&lt;script&gt;</c> tag that loads the Spotlight, carrying its
/// settings as <c>data-*</c> attributes (ADR-0002: no settings endpoint).
/// </summary>
/// <remarks>
/// Pure. The attribute names are the contract with <c>Web/spotlight.js</c>,
/// which reads them from <c>document.currentScript</c>; a test pins both sides.
/// </remarks>
internal static class SpotlightScriptTag
{
    /// <summary>
    /// The script's URL relative to jellyfin-web's <c>index.html</c>. Relative
    /// on purpose: the document lives under <c>{baseUrl}/web/</c>, so
    /// <c>../Glacier/…</c> reaches the plugin's controller under any base URL
    /// without the server having to know it.
    /// </summary>
    public const string ScriptPath = "../Glacier/spotlight.js";

    /// <summary>
    /// Builds the tag.
    /// </summary>
    /// <param name="settings">Normalised Spotlight settings.</param>
    /// <param name="version">The plugin version; appended to the URL so an update is never served from a stale cache.</param>
    /// <returns>A complete, attribute-encoded script tag carrying <see cref="ScriptTagInjector.Marker"/>.</returns>
    public static string Build(SpotlightSettings settings, string version)
    {
        ArgumentNullException.ThrowIfNull(settings);
        ArgumentNullException.ThrowIfNull(version);

        return string.Concat(
            "<script ",
            ScriptTagInjector.Marker,
            " defer src=\"",
            Encode(ScriptPath + "?v=" + Uri.EscapeDataString(version)),
            "\"",
            Attribute("sources", settings.Sources),
            Attribute("max-items", settings.MaxItems.ToString(CultureInfo.InvariantCulture)),
            Attribute("interval", settings.IntervalSeconds.ToString(CultureInfo.InvariantCulture)),
            Attribute("movies", Bool(settings.IncludeMovies)),
            Attribute("series", Bool(settings.IncludeSeries)),
            Attribute("hide-watched", Bool(settings.HideWatched)),
            Attribute("release-days", settings.ReleaseDays.ToString(CultureInfo.InvariantCulture)),
            "></script>");
    }

    private static string Attribute(string name, string value) =>
        " data-" + name + "=\"" + Encode(value) + "\"";

    private static string Bool(bool value) => value ? "true" : "false";

    // Every value is normalised already, so today this never changes anything.
    // It is here so that a future free-text setting cannot break out of the
    // attribute - index.html is served to every visitor, signed in or not.
    private static string Encode(string value) => WebUtility.HtmlEncode(value);
}
