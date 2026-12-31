using System.Net;

namespace Jellyfin.Plugin.Glacier.Injection;

/// <summary>
/// Renders the <c>&lt;script&gt;</c> tag that loads the item details script
/// (the backdrop jellyfin-web leaves out below 1000px).
/// </summary>
/// <remarks>
/// Pure, like <see cref="SelectReplacementScriptTag"/>, and like it without
/// settings: the script only acts on a detail page.
/// </remarks>
internal static class DetailsScriptTag
{
    /// <summary>
    /// The attribute that marks the tag - its own, so it is switched
    /// independently of the other three.
    /// </summary>
    public const string Marker = "data-glacier-details";

    /// <summary>
    /// The script's URL relative to jellyfin-web's <c>index.html</c> - relative
    /// for the same reason as <see cref="SpotlightScriptTag.ScriptPath"/>.
    /// </summary>
    public const string ScriptPath = "../Glacier/details.js";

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
