using Jellyfin.Plugin.Glacier;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class QuickConnectTests
{
    [Fact]
    public void TheQuickConnectDialog_SplitsTheCodeAndExplainsWhereToUseIt()
    {
        var script = ReadResource("Jellyfin.Plugin.Glacier.Web.glacier-details.js");
        var css = ReadResource("Jellyfin.Plugin.Glacier.Theme.glacier.css");

        Assert.Contains(@"\b(\d{6})\b", script, StringComparison.Ordinal);
        Assert.Contains("glacier-quick-connect-digit", script, StringComparison.Ordinal);
        Assert.Contains("Gib den Code auf einem anderen Ger\\u00e4t ein", script, StringComparison.Ordinal);
        Assert.Contains("Enter this code on another device", script, StringComparison.Ordinal);
        Assert.Contains("#quickConnectAlert .glacier-quick-connect-digit", css, StringComparison.Ordinal);
    }

    private static string ReadResource(string name)
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(name)!;
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}
