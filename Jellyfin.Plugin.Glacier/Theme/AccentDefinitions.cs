using System.Text.Json;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.Glacier.Theme;

/// <summary>
/// An accent as the web client needs it to apply one by itself: its two colour
/// channels and its display names.
/// </summary>
/// <param name="Id">The catalog identifier.</param>
/// <param name="Channel">The <c>--glacier-accent-channel</c> value, three space-separated components.</param>
/// <param name="DeepChannel">The <c>--glacier-accent-deep-channel</c> value, likewise.</param>
/// <param name="NameEnglish">The English display name.</param>
/// <param name="NameGerman">The German display name.</param>
internal sealed record AccentDefinition(string Id, string Channel, string DeepChannel, string NameEnglish, string NameGerman);

/// <summary>
/// Reads every accent of <see cref="AccentCatalog"/> out of the files that
/// already define it - the channels from <c>Theme/accents/&lt;id&gt;.css</c>,
/// the names from the configuration page's string table - so that a user's
/// own accent (<c>Web/glacier-preferences.js</c>) cannot drift from the
/// server's.
/// </summary>
internal static partial class AccentDefinitions
{
    private const string StringsResourceName = "Jellyfin.Plugin.Glacier.Web.glacierConfig.strings.json";

    private static readonly Lazy<IReadOnlyList<AccentDefinition>> _all = new(Load);

    /// <summary>
    /// Gets every accent, in catalog order. Embedded resources cannot change
    /// at run time, so they are read once.
    /// </summary>
    public static IReadOnlyList<AccentDefinition> All => _all.Value;

    /// <summary>
    /// Extracts both channels from an accent file.
    /// </summary>
    /// <remarks>
    /// Strict on purpose: the values end up inside a stylesheet the client
    /// builds, so only three 1-3 digit numbers are accepted.
    /// </remarks>
    /// <param name="css">The accent file's content.</param>
    /// <returns>The accent channel and the deep channel.</returns>
    /// <exception cref="FormatException">A channel is missing or malformed.</exception>
    public static (string Channel, string DeepChannel) ParseChannels(string css)
    {
        ArgumentNullException.ThrowIfNull(css);

        return (Channel(css, "--glacier-accent-channel"), Channel(css, "--glacier-accent-deep-channel"));
    }

    private static string Channel(string css, string property)
    {
        foreach (Match match in ChannelDeclaration().Matches(css))
        {
            if (match.Groups["name"].Value == property)
            {
                return match.Groups["value"].Value;
            }
        }

        throw new FormatException($"The accent file declares no valid {property}.");
    }

    private static IReadOnlyList<AccentDefinition> Load()
    {
        using var strings = JsonDocument.Parse(ReadResource(StringsResourceName));
        var english = strings.RootElement.GetProperty("en");
        var german = strings.RootElement.GetProperty("de");

        return AccentCatalog.Ids
            .Select(id =>
            {
                var (channel, deep) = ParseChannels(ReadResource(AccentCatalog.ResourceName(id)));
                return new AccentDefinition(
                    id,
                    channel,
                    deep,
                    english.GetProperty("accent." + id).GetString() ?? id,
                    german.GetProperty("accent." + id).GetString() ?? id);
            })
            .ToList();
    }

    private static string ReadResource(string name)
    {
        using var stream = typeof(AccentDefinitions).Assembly.GetManifestResourceStream(name)
            ?? throw new InvalidOperationException($"Embedded resource {name} is missing.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    [GeneratedRegex(@"(?<name>--glacier-accent(?:-deep)?-channel)\s*:\s*(?<value>[0-9]{1,3} [0-9]{1,3} [0-9]{1,3})\s*;")]
    private static partial Regex ChannelDeclaration();
}
