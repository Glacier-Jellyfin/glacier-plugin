using System.Text.RegularExpressions;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class PlayerInfoTests
{
    [Fact]
    public void ThePlayerInfo_KeepsItsNodesOutOfTheListJellyfinRewrites()
    {
        // jellyfin-web replaces .playerStats-stats' inner HTML on every
        // timeupdate; anything of ours inside it would be gone at once.
        var script = ReadResource("Jellyfin.Plugin.Glacier.Web.glacier-details.js");

        Assert.Contains("content.insertBefore(bar, list);", script, StringComparison.Ordinal);
        Assert.Contains("content.insertBefore(node, list);", script, StringComparison.Ordinal);
        Assert.DoesNotMatch(@"\blist\.(appendChild|insertBefore|innerHTML|textContent)", script);
    }

    [Fact]
    public void ThePlayerInfoCard_LeavesTheControlsAroundItUsable()
    {
        var css = ReadResource("Jellyfin.Plugin.Glacier.Theme.glacier.css");

        var host = Regex.Match(css, @"\[dir\] \.playerStats\.glacier-stats-host\s*\{(?<declarations>[^}]*)\}");
        var card = Regex.Match(css, @"\n\.glacier-stats-host \.playerStats-content\s*\{(?<declarations>[^}]*)\}");

        Assert.True(host.Success);
        Assert.True(card.Success);
        Assert.Contains("pointer-events: none;", host.Groups["declarations"].Value, StringComparison.Ordinal);
        Assert.Contains("pointer-events: auto;", card.Groups["declarations"].Value, StringComparison.Ordinal);
    }

    private static string ReadResource(string name)
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(name)!;
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}
