using System.Text.RegularExpressions;
using Jellyfin.Plugin.Glacier.Api;
using Jellyfin.Plugin.Glacier.Injection;
using Jellyfin.Plugin.Glacier.Spotlight;
using Jellyfin.Plugin.Glacier.Theme;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class ScriptTagInjectorTests
{
    private const string Tag = "<script data-glacier src=\"x.js\"></script>";

    // Shaped like the live 12.0.0 response: Jellyfin Enhanced's tag is already there.
    private const string Shell =
        "<html><head></head><body dir=\"ltr\"><div id=\"reactRoot\"></div>" +
        "<script plugin=\"Jellyfin Enhanced\" src=\"../JellyfinEnhanced/script\" defer></script>\n</body></html>";

    [Fact]
    public void Inject_PutsTheTagBeforeTheClosingBody_AndLeavesOtherTagsAlone()
    {
        var result = ScriptTagInjector.Inject(Shell, Tag);

        Assert.Equal(
            Shell.Replace("</body>", Tag + "\n</body>", StringComparison.Ordinal),
            result);
    }

    [Fact]
    public void Inject_IsIdempotent()
    {
        // Three middlewares may rewrite the same document; a repeated pass must
        // not stack tags.
        var once = ScriptTagInjector.Inject(Shell, Tag);

        Assert.Same(once, ScriptTagInjector.Inject(once, Tag));
    }

    [Fact]
    public void Inject_AnchorsOnTheLastClosingBody()
    {
        // An inline script can contain the literal text; the real closing tag
        // is always the last one.
        const string html = "<body><script>var s = '</body>';</script></BODY>";

        var result = ScriptTagInjector.Inject(html, Tag);

        Assert.EndsWith(Tag + "\n</BODY>", result, StringComparison.Ordinal);
        Assert.StartsWith("<body><script>var s = '</body>';", result, StringComparison.Ordinal);
    }

    [Fact]
    public void Inject_WithoutClosingBody_ReturnsTheDocumentUnchanged()
    {
        const string html = "<html><body>truncated";

        Assert.Same(html, ScriptTagInjector.Inject(html, Tag));
    }

    [Fact]
    public void Inject_RefusesATagWithoutTheMarker()
    {
        // Without the marker the idempotency check can never fire.
        Assert.Throws<ArgumentException>(() => ScriptTagInjector.Inject(Shell, "<script src=\"x.js\"></script>"));
    }
}

public class SpotlightScriptTagTests
{
    [Fact]
    public void Build_CarriesTheMarkerAndEverySetting()
    {
        var tag = SpotlightScriptTag.Build(new SpotlightSettings("recent,random", 7, 0, true, false, true, 14), "1.2.0.0");

        Assert.StartsWith("<script data-glacier defer src=\"../Glacier/spotlight.js?v=1.2.0.0\"", tag, StringComparison.Ordinal);
        Assert.Contains(" data-sources=\"recent,random\"", tag, StringComparison.Ordinal);
        Assert.Contains(" data-max-items=\"7\"", tag, StringComparison.Ordinal);
        Assert.Contains(" data-interval=\"0\"", tag, StringComparison.Ordinal);
        Assert.Contains(" data-movies=\"true\"", tag, StringComparison.Ordinal);
        Assert.Contains(" data-series=\"false\"", tag, StringComparison.Ordinal);
        Assert.Contains(" data-hide-watched=\"true\"", tag, StringComparison.Ordinal);
        Assert.Contains(" data-release-days=\"14\"", tag, StringComparison.Ordinal);
        Assert.EndsWith("></script>", tag, StringComparison.Ordinal);
    }

    [Fact]
    public void Build_EncodesValues()
    {
        // index.html is public; nothing may break out of an attribute.
        var tag = SpotlightScriptTag.Build(new SpotlightSettings("\"><img>", 1, 0, true, true, true, 0), "1");

        Assert.DoesNotContain("\"><img>", tag, StringComparison.Ordinal);
    }

    [Fact]
    public void TheScript_ReadsExactlyTheAttributesTheTagWrites()
    {
        // The data-* names are the only contract between server and client.
        var script = ReadResource(Api.GlacierController.SpotlightResourceName);

        foreach (var name in new[] { "sources", "max-items", "interval", "movies", "series", "hide-watched", "release-days" })
        {
            Assert.Contains($"\"data-{name}\"", script, StringComparison.Ordinal);
        }

        Assert.Contains($"[{ScriptTagInjector.Marker}]", script, StringComparison.Ordinal);
    }

    [Fact]
    public void TheScript_KnowsEverySourceTheCatalogOffers()
    {
        var script = ReadResource(Api.GlacierController.SpotlightResourceName);

        Assert.All(SpotlightSourceCatalog.Ids, id => Assert.Contains($"\"{id}\"", script, StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("/web", true)]
    [InlineData("/web/", true)]
    [InlineData("/web/index.html", true)]
    [InlineData("/jellyfin/web/", true)]
    [InlineData("/WEB/INDEX.HTML", true)]
    [InlineData("/web/main.jellyfin.bundle.js", false)]
    [InlineData("/Glacier/spotlight.js", false)]
    [InlineData("/webhooks", false)]
    [InlineData("", false)]
    [InlineData(null, false)]
    public void IsWebShellPath_MatchesOnlyTheShell(string? path, bool expected)
    {
        Assert.Equal(expected, ScriptInjectionStartupFilter.IsWebShellPath(path));
    }

    private static string ReadResource(string name)
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(name);
        Assert.NotNull(stream);
        using var reader = new StreamReader(stream!);
        return reader.ReadToEnd();
    }
}

public class IconStylesheetTagTests
{
    private const string Shell = "<html><head></head><body><div id=\"reactRoot\"></div>\n</body></html>";
    private const string SpotlightTag = "<script data-glacier defer src=\"x.js\"></script>";

    [Fact]
    public void Build_IsAStylesheetLinkCarryingItsOwnMarker()
    {
        Assert.Equal(
            "<link data-glacier-icons rel=\"stylesheet\" href=\"../Glacier/icons.css?v=1.3.0.0\">",
            IconStylesheetTag.Build("1.3.0.0"));
    }

    [Fact]
    public void BothTags_AreInjected_InEitherOrder_EachExactlyOnce()
    {
        // data-glacier is a prefix of data-glacier-icons. A substring check let
        // whichever tag came first suppress the other.
        var icons = IconStylesheetTag.Build("1");
        var iconsFirst = ScriptTagInjector.Inject(ScriptTagInjector.Inject(Shell, icons, IconStylesheetTag.Marker), SpotlightTag);
        var spotlightFirst = ScriptTagInjector.Inject(ScriptTagInjector.Inject(Shell, SpotlightTag), icons, IconStylesheetTag.Marker);

        foreach (var html in new[] { iconsFirst, spotlightFirst })
        {
            Assert.Single(Regex.Matches(html, "data-glacier-icons"));
            Assert.Single(Regex.Matches(html, "data-glacier "));
            Assert.Same(html, ScriptTagInjector.Inject(html, icons, IconStylesheetTag.Marker));
            Assert.Same(html, ScriptTagInjector.Inject(html, SpotlightTag));
        }
    }

    [Theory]
    [InlineData("<script data-glacier src=\"x\">", "data-glacier", true)]
    [InlineData("<script data-glacier>", "data-glacier", true)]
    [InlineData("<link data-glacier-icons rel=\"x\">", "data-glacier", false)]
    [InlineData("<link data-glacier-icons rel=\"x\">", "data-glacier-icons", true)]
    [InlineData("<div x-data-glacier >", "data-glacier", false)]
    public void HasMarker_MatchesWholeAttributeNamesOnly(string text, string marker, bool expected)
    {
        Assert.Equal(expected, ScriptTagInjector.HasMarker(text, marker));
    }
}

public class SelectReplacementScriptTagTests
{
    private const string Shell = "<html><head></head><body><div id=\"reactRoot\"></div>\n</body></html>";
    private const string SpotlightTag = "<script data-glacier defer src=\"x.js\"></script>";
    private const string IconsTag = "<link data-glacier-icons rel=\"stylesheet\" href=\"x.css\">";

    [Fact]
    public void Build_IsAScriptTagCarryingItsOwnMarker()
    {
        Assert.Equal(
            "<script data-glacier-selects defer src=\"../Glacier/selects.js?v=1.3.0.0\"></script>",
            SelectReplacementScriptTag.Build("1.3.0.0"));
    }

    [Fact]
    public void AllThreeTags_AreInjected_EachExactlyOnce()
    {
        // data-glacier is a prefix of both data-glacier-icons and
        // data-glacier-selects; a substring check would let any one of the
        // three suppress another.
        var selects = SelectReplacementScriptTag.Build("1");
        var html = Shell;
        html = ScriptTagInjector.Inject(html, IconsTag, "data-glacier-icons");
        html = ScriptTagInjector.Inject(html, selects, SelectReplacementScriptTag.Marker);
        html = ScriptTagInjector.Inject(html, SpotlightTag);

        Assert.Single(Regex.Matches(html, "data-glacier-icons"));
        Assert.Single(Regex.Matches(html, "data-glacier-selects"));
        Assert.Single(Regex.Matches(html, "data-glacier "));
        Assert.Same(html, ScriptTagInjector.Inject(html, selects, SelectReplacementScriptTag.Marker));
    }
}

public class IconStylesheetTests
{
    [Fact]
    public void TheStylesheet_IsEmbedded_CarriesLucidesLicence_AndNoImport()
    {
        // Lucide's ISC licence requires the notice in every copy. An @import
        // would be pointless here and is dropped wherever it is not first.
        var css = ReadResource(GlacierController.IconsResourceName);

        Assert.Contains("ISC License", css, StringComparison.Ordinal);
        Assert.Contains("GENERATED by scripts/build_lucide_icons.py", css, StringComparison.Ordinal);
        Assert.DoesNotContain("@import", css, StringComparison.Ordinal);
    }

    [Theory]
    // Classic views paint codepoints on ::before; the modern chrome renders
    // MUI SVGs stamped with data-testid. Both must be replaced.
    [InlineData(".material-icons.play_arrow::before")]
    [InlineData(".material-icons.favorite::before")]
    [InlineData(".material-icons.exit_to_app::before")]
    [InlineData(".MuiSvgIcon-root[data-testid=\"PlayArrowIcon\"]")]
    [InlineData(".MuiSvgIcon-root[data-testid=\"SearchIcon\"]")]
    [InlineData(".MuiSvgIcon-root[data-testid=\"ArrowForwardIosSharpIcon\"]")]
    // A ligature icon, reachable only through its container.
    [InlineData("#randomItemButton > .material-icons::before")]
    public void TheStylesheet_CoversBothIconSystems(string selector)
    {
        Assert.Contains(selector, ReadResource(GlacierController.IconsResourceName), StringComparison.Ordinal);
    }

    private static string ReadResource(string name)
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(name);
        Assert.NotNull(stream);
        using var reader = new StreamReader(stream!);
        return reader.ReadToEnd();
    }
}

public class DetailsScriptTagTests
{
    private const string Shell = "<html><head></head><body><div id=\"reactRoot\"></div>\n</body></html>";

    [Fact]
    public void Build_IsAScriptTagCarryingItsOwnMarker()
    {
        Assert.Equal(
            "<script data-glacier-details defer src=\"../Glacier/details.js?v=1.13.0.0\"></script>",
            DetailsScriptTag.Build("1.13.0.0"));
    }

    [Fact]
    public void AllFourTags_AreInjected_EachExactlyOnce()
    {
        // data-glacier is a prefix of every other marker; each tag must be
        // recognised by its whole attribute name only.
        var details = DetailsScriptTag.Build("1");
        var html = Shell;
        html = ScriptTagInjector.Inject(html, "<link data-glacier-icons rel=\"stylesheet\" href=\"x.css\">", "data-glacier-icons");
        html = ScriptTagInjector.Inject(html, SelectReplacementScriptTag.Build("1"), SelectReplacementScriptTag.Marker);
        html = ScriptTagInjector.Inject(html, details, DetailsScriptTag.Marker);
        html = ScriptTagInjector.Inject(html, "<script data-glacier defer src=\"x.js\"></script>");

        Assert.Single(Regex.Matches(html, "data-glacier-details"));
        Assert.Single(Regex.Matches(html, "data-glacier-selects"));
        Assert.Single(Regex.Matches(html, "data-glacier-icons"));
        Assert.Single(Regex.Matches(html, "data-glacier "));
        Assert.Same(html, ScriptTagInjector.Inject(html, details, DetailsScriptTag.Marker));
    }
}

public class PreferencesScriptTagTests
{
    private const string Shell = "<html><head></head><body><div id=\"reactRoot\"></div>\n</body></html>";

    [Fact]
    public void Build_CarriesTheMarker_TheServerAccent_AndEveryAccentsChannels()
    {
        var tag = PreferencesScriptTag.Build("1.19.0.0", "aurora", AccentDefinitions.All);

        Assert.StartsWith("<script data-glacier-preferences defer src=\"../Glacier/preferences.js?v=1.19.0.0\"", tag, StringComparison.Ordinal);
        Assert.Contains(" data-server-accent=\"aurora\"", tag, StringComparison.Ordinal);

        var json = System.Net.WebUtility.HtmlDecode(Regex.Match(tag, "data-accents=\"([^\"]*)\"").Groups[1].Value);
        using var accents = System.Text.Json.JsonDocument.Parse(json);
        var first = accents.RootElement[0];
        Assert.Equal(AccentCatalog.Ids.Count, accents.RootElement.GetArrayLength());
        Assert.Equal("crevasse", first.GetProperty("id").GetString());
        Assert.Equal("125 199 217", first.GetProperty("channel").GetString());
        Assert.Equal("78 147 168", first.GetProperty("deep").GetString());
        Assert.Equal("Gletscherspalte", first.GetProperty("name").GetProperty("de").GetString());
    }

    [Fact]
    public void Build_EncodesTheAttributes()
    {
        var tag = PreferencesScriptTag.Build("1", "\"><script>", [new AccentDefinition("a", "1 2 3", "4 5 6", "<b>", "\"")]);

        Assert.DoesNotContain("\"><script>", tag, StringComparison.Ordinal);
        Assert.DoesNotContain("<b>", tag, StringComparison.Ordinal);
        Assert.Single(Regex.Matches(tag, "<script"));
    }

    [Fact]
    public void TheScript_ReadsExactlyTheAttributesTheTagWrites()
    {
        var script = ReadResource(GlacierController.PreferencesResourceName);

        Assert.Contains("\"script[data-glacier-preferences]\"", script, StringComparison.Ordinal);
        Assert.Contains("\"data-server-accent\"", script, StringComparison.Ordinal);
        Assert.Contains("\"data-accents\"", script, StringComparison.Ordinal);
    }

    [Fact]
    public void AllFiveTags_AreInjected_EachExactlyOnce()
    {
        var preferences = PreferencesScriptTag.Build("1", "crevasse", AccentDefinitions.All);
        var html = Shell;
        html = ScriptTagInjector.Inject(html, "<link data-glacier-icons rel=\"stylesheet\" href=\"x.css\">", "data-glacier-icons");
        html = ScriptTagInjector.Inject(html, SelectReplacementScriptTag.Build("1"), SelectReplacementScriptTag.Marker);
        html = ScriptTagInjector.Inject(html, DetailsScriptTag.Build("1"), DetailsScriptTag.Marker);
        html = ScriptTagInjector.Inject(html, preferences, PreferencesScriptTag.Marker);
        html = ScriptTagInjector.Inject(html, "<script data-glacier defer src=\"x.js\"></script>");

        Assert.Single(Regex.Matches(html, "data-glacier-preferences"));
        Assert.Single(Regex.Matches(html, "data-glacier-details"));
        Assert.Single(Regex.Matches(html, "data-glacier "));
        Assert.Same(html, ScriptTagInjector.Inject(html, preferences, PreferencesScriptTag.Marker));
    }

    private static string ReadResource(string name)
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(name);
        Assert.NotNull(stream);
        using var reader = new StreamReader(stream!);
        return reader.ReadToEnd();
    }
}

public class DashboardScriptTagTests
{
    private const string Shell = "<html><head></head><body><div id=\"reactRoot\"></div>\n</body></html>";

    [Fact]
    public void Build_IsAScriptTagCarryingItsOwnMarker()
    {
        Assert.Equal(
            "<script data-glacier-dashboard defer src=\"../Glacier/dashboard.js?v=1.21.0.0\"></script>",
            DashboardScriptTag.Build("1.21.0.0"));
    }

    [Fact]
    public void TheScript_IsEmbedded_AndCutsExactlyTheMergersBlock()
    {
        // The script finds the block by CssBlockMerger's own markers; a
        // changed marker would silently leave the dashboard unstyled.
        var script = ReadResource(GlacierController.DashboardResourceName);

        Assert.Contains("\"" + CssBlockMerger.BeginMarker + "\"", script, StringComparison.Ordinal);
        Assert.Contains("\"" + CssBlockMerger.EndMarker + "\"", script, StringComparison.Ordinal);
    }

    [Fact]
    public void TheScript_AndTheConfigPage_ShareTheirContract()
    {
        var script = ReadResource(GlacierController.DashboardResourceName);
        var configScript = ReadResource("Jellyfin.Plugin.Glacier.Web.glacierConfig.js");

        foreach (var name in new[] { "\"glacier-dashboard-css\"", "\"glacier-branding-changed\"" })
        {
            Assert.Contains(name, script, StringComparison.Ordinal);
            Assert.Contains(name, configScript, StringComparison.Ordinal);
        }

        // The route list is jellyfin-web's DASHBOARD_APP_PATHS.
        Assert.Contains("(dashboard|metadata|configurationpage)", script, StringComparison.Ordinal);
    }

    [Fact]
    public void AllSixTags_AreInjected_EachExactlyOnce()
    {
        var dashboard = DashboardScriptTag.Build("1");
        var html = Shell;
        html = ScriptTagInjector.Inject(html, "<link data-glacier-icons rel=\"stylesheet\" href=\"x.css\">", "data-glacier-icons");
        html = ScriptTagInjector.Inject(html, SelectReplacementScriptTag.Build("1"), SelectReplacementScriptTag.Marker);
        html = ScriptTagInjector.Inject(html, DetailsScriptTag.Build("1"), DetailsScriptTag.Marker);
        html = ScriptTagInjector.Inject(html, PreferencesScriptTag.Build("1", "crevasse", AccentDefinitions.All), PreferencesScriptTag.Marker);
        html = ScriptTagInjector.Inject(html, dashboard, DashboardScriptTag.Marker);
        html = ScriptTagInjector.Inject(html, "<script data-glacier defer src=\"x.js\"></script>");

        Assert.Single(Regex.Matches(html, "data-glacier-dashboard"));
        Assert.Single(Regex.Matches(html, "data-glacier-preferences"));
        Assert.Single(Regex.Matches(html, "data-glacier "));
        Assert.Same(html, ScriptTagInjector.Inject(html, dashboard, DashboardScriptTag.Marker));
    }

    private static string ReadResource(string name)
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(name);
        Assert.NotNull(stream);
        using var reader = new StreamReader(stream!);
        return reader.ReadToEnd();
    }
}
