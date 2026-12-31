using System.Net;

namespace Jellyfin.Plugin.Glacier.Injection;

/// <summary>
/// Renders the <c>&lt;script&gt;</c> tag that loads the dashboard script
/// (ADR-0006): Glacier's block of <c>CustomCss</c> on the admin dashboard and
/// the metadata manager, where jellyfin-web renders no custom CSS.
/// </summary>
/// <remarks>
/// Pure, like <see cref="DetailsScriptTag"/>. It carries no data: the script
/// reads the block from Jellyfin's own <c>/Branding/Css</c>, so what the
/// dashboard shows is always what the rest of the client shows.
/// </remarks>
internal static class DashboardScriptTag
{
    /// <summary>
    /// The attribute that marks the tag - its own, so it is switched
    /// independently of the others.
    /// </summary>
    public const string Marker = "data-glacier-dashboard";

    /// <summary>
    /// The script's URL relative to jellyfin-web's <c>index.html</c> - relative
    /// for the same reason as <see cref="SpotlightScriptTag.ScriptPath"/>.
    /// </summary>
    public const string ScriptPath = "../Glacier/dashboard.js";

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
