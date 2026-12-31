using System.Net;
using System.Text.Json;
using Jellyfin.Plugin.Glacier.Theme;

namespace Jellyfin.Plugin.Glacier.Injection;

/// <summary>
/// Renders the <c>&lt;script&gt;</c> tag that loads the per-user preferences
/// script: Glacier as a theme in the display settings, a user's own accent,
/// and hiding the Favourites pill.
/// </summary>
/// <remarks>
/// Pure, like <see cref="SpotlightScriptTag"/>. The accents travel in the tag
/// rather than through an endpoint so the script can repaint a user's accent
/// before anything else loads, without a request of its own.
/// </remarks>
internal static class PreferencesScriptTag
{
    /// <summary>
    /// The attribute that marks the tag.
    /// </summary>
    public const string Marker = "data-glacier-preferences";

    /// <summary>
    /// The script's URL relative to jellyfin-web's <c>index.html</c> - relative
    /// for the same reason as <see cref="SpotlightScriptTag.ScriptPath"/>.
    /// </summary>
    public const string ScriptPath = "../Glacier/preferences.js";

    /// <summary>
    /// Builds the tag.
    /// </summary>
    /// <param name="version">The plugin version; appended to the URL so an update is never served from a stale cache.</param>
    /// <param name="serverAccent">The server's accent id; a user who chose none keeps it.</param>
    /// <param name="accents">Every accent a user may choose.</param>
    /// <returns>A complete script tag carrying <see cref="Marker"/>.</returns>
    public static string Build(string version, string serverAccent, IReadOnlyList<AccentDefinition> accents)
    {
        ArgumentNullException.ThrowIfNull(version);
        ArgumentNullException.ThrowIfNull(serverAccent);
        ArgumentNullException.ThrowIfNull(accents);

        var table = JsonSerializer.Serialize(accents.Select(a => new
        {
            id = a.Id,
            channel = a.Channel,
            deep = a.DeepChannel,
            name = new { en = a.NameEnglish, de = a.NameGerman },
        }));

        return string.Concat(
            "<script ",
            Marker,
            " defer src=\"",
            Encode(ScriptPath + "?v=" + Uri.EscapeDataString(version)),
            "\" data-server-accent=\"",
            Encode(serverAccent),
            "\" data-accents=\"",
            Encode(table),
            "\"></script>");
    }

    private static string Encode(string value) => WebUtility.HtmlEncode(value);
}
