using System.Net;

namespace Jellyfin.Plugin.Glacier.Injection;

/// <summary>
/// Renders the <c>&lt;link&gt;</c> tag that loads Glacier's Lucide icon
/// stylesheet (ADR-0003).
/// </summary>
/// <remarks>
/// Pure. A tag of its own with its own marker, so it is injected and switched
/// independently of the Spotlight's script.
/// </remarks>
internal static class IconStylesheetTag
{
    /// <summary>
    /// The attribute that marks the tag. Deliberately not a bare
    /// <see cref="ScriptTagInjector.Marker"/>, which the Spotlight owns.
    /// </summary>
    public const string Marker = "data-glacier-icons";

    /// <summary>
    /// The stylesheet's URL relative to jellyfin-web's <c>index.html</c> -
    /// relative for the same reason as <see cref="SpotlightScriptTag.ScriptPath"/>.
    /// </summary>
    public const string StylesheetPath = "../Glacier/icons.css";

    /// <summary>
    /// Builds the tag.
    /// </summary>
    /// <param name="version">The plugin version; appended to the URL so an update is never served from a stale cache.</param>
    /// <returns>A complete <c>&lt;link rel="stylesheet"&gt;</c> tag carrying <see cref="Marker"/>.</returns>
    public static string Build(string version)
    {
        ArgumentNullException.ThrowIfNull(version);

        return string.Concat(
            "<link ",
            Marker,
            " rel=\"stylesheet\" href=\"",
            WebUtility.HtmlEncode(StylesheetPath + "?v=" + Uri.EscapeDataString(version)),
            "\">");
    }
}
