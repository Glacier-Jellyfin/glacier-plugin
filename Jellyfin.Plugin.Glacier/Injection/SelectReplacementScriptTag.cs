using System.Net;

namespace Jellyfin.Plugin.Glacier.Injection;

/// <summary>
/// Renders the <c>&lt;script&gt;</c> tag that loads the native-select
/// replacement (the "Formularelemente" design's glass dropdown).
/// </summary>
/// <remarks>
/// Pure, like <see cref="IconStylesheetTag"/>. Unlike the Spotlight's tag it
/// carries no settings: the script has nothing to configure, it simply finds
/// every <c>select[is="emby-select"]</c> in the document.
/// </remarks>
internal static class SelectReplacementScriptTag
{
    /// <summary>
    /// The attribute that marks the tag. Its own marker, distinct from
    /// <see cref="ScriptTagInjector.Marker"/> (the Spotlight's) and
    /// <see cref="IconStylesheetTag.Marker"/> (the icon stylesheet's), so the
    /// three tags are switched independently.
    /// </summary>
    public const string Marker = "data-glacier-selects";

    /// <summary>
    /// The script's URL relative to jellyfin-web's <c>index.html</c> - relative
    /// for the same reason as <see cref="SpotlightScriptTag.ScriptPath"/>.
    /// </summary>
    public const string ScriptPath = "../Glacier/selects.js";

    /// <summary>
    /// Builds the tag.
    /// </summary>
    /// <param name="version">The plugin version; appended to the URL so an update is never served from a stale cache.</param>
    /// <returns>A complete script tag carrying <see cref="Marker"/>.</returns>
    public static string Build(string version)
    {
        ArgumentNullException.ThrowIfNull(version);

        return string.Concat(
            "<script ",
            Marker,
            " defer src=\"",
            WebUtility.HtmlEncode(ScriptPath + "?v=" + Uri.EscapeDataString(version)),
            "\"></script>");
    }
}
