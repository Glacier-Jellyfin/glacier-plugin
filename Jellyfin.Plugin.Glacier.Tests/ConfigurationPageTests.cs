using System.Text.Json;
using System.Text.RegularExpressions;
using Jellyfin.Plugin.Glacier.Configuration;
using Jellyfin.Plugin.Glacier.Spotlight;
using Jellyfin.Plugin.Glacier.Theme;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class ConfigurationPageTests
{
    private const string PageResource = "Jellyfin.Plugin.Glacier.Web.glacierConfig.html";
    private const string ScriptResource = "Jellyfin.Plugin.Glacier.Web.glacierConfig.js";
    private const string StringsResource = "Jellyfin.Plugin.Glacier.Web.glacierConfig.strings.json";

    [Fact]
    public void ThePage_LoadsItsScriptInline_NotThroughDataController()
    {
        // jellyfin-web 12 imports a data-controller script via a blob: module
        // URL. On a server whose Content-Security-Policy leaves blob: out of
        // script-src-elem (the test server), that import fails: the page
        // renders, no field is filled, and Save submits natively and reloads.
        // 1.1.0.0 and 1.1.1.0 both shipped that way. An inline script, which
        // viewContainer executes on insert, imports the module by plain URL.
        var html = ReadResource(PageResource).TrimStart();

        Assert.StartsWith("<div ", html, StringComparison.Ordinal);
        var rootTag = html[..html.IndexOf('>', StringComparison.Ordinal)];
        Assert.Contains("id=\"GlacierConfigPage\"", rootTag, StringComparison.Ordinal);
        Assert.Contains("data-role=\"page\"", rootTag, StringComparison.Ordinal);
        Assert.DoesNotContain("data-controller=", html, StringComparison.Ordinal);
        Assert.Contains($"import(\"./configurationpage?name={Plugin.ConfigPageScriptName}\")", html, StringComparison.Ordinal);
        Assert.Contains("#GlacierConfigPage:not([data-glacier-init])", html, StringComparison.Ordinal);
        Assert.DoesNotContain("<html", html, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("<body", html, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void TheScript_FillsTheFieldsWithoutWaitingForViewshow()
    {
        // The module arrives after the first viewshow; listening alone would
        // leave the page empty on first open.
        var script = ReadResource(ScriptResource);

        Assert.Contains("view.addEventListener(\"viewshow\", loadConfig);", script, StringComparison.Ordinal);
        Assert.Contains("if (!view.classList.contains(\"hide\")) {", script, StringComparison.Ordinal);
    }

    [Fact]
    public void ThePage_HasAFieldForEverySettingTheScriptSaves()
    {
        // The script addresses fields by id; a missing one throws on load and
        // leaves the whole page unfilled. Sources are one checkbox per id.
        var html = ReadResource(PageResource);
        var settings = typeof(PluginConfiguration)
            .GetProperties()
            .Where(p => p.DeclaringType == typeof(PluginConfiguration))
            .Select(p => p.Name)
            .Where(name => name != nameof(PluginConfiguration.SpotlightSources));

        Assert.All(settings, name => Assert.Contains($"id=\"{name}\"", html, StringComparison.Ordinal));
    }

    [Fact]
    public void ThePage_OffersOneCheckboxPerSource_InCatalogOrder()
    {
        var html = ReadResource(PageResource);
        var offered = Regex.Matches(html, "data-source=\"([a-z]+)\"").Select(m => m.Groups[1].Value);

        Assert.Equal(SpotlightSourceCatalog.Ids, offered);
    }

    [Fact]
    public void TheSourceCheckboxes_AreNotShiftedOutsideTheirCard()
    {
        var css = ReadResource("Jellyfin.Plugin.Glacier.Theme.glacier.css");
        var rule = Regex.Match(
            css,
            @"html\.glacier-dashboard main #GlacierConfigForm \.checkboxList-paperList\s*\{(?<declarations>[^}]*)\}");

        Assert.True(rule.Success);
        Assert.Contains("margin: -8px 0 0;", rule.Groups["declarations"].Value, StringComparison.Ordinal);
        Assert.DoesNotContain("-15px", rule.Groups["declarations"].Value, StringComparison.Ordinal);
    }

    [Fact]
    public void TheNumberFields_DeclareTheConfigurationDefaults()
    {
        // The page shows the default and saves it for an empty field; it must
        // be the same default a fresh configuration has.
        var html = ReadResource(PageResource);
        var configuration = new PluginConfiguration();

        Assert.Contains($"id=\"SpotlightMaxItems\" name=\"SpotlightMaxItems\" type=\"number\" is=\"emby-input\" min=\"1\" max=\"10\" step=\"1\" data-default=\"{configuration.SpotlightMaxItems}\"", html, StringComparison.Ordinal);
        Assert.Contains($"id=\"SpotlightIntervalSeconds\" name=\"SpotlightIntervalSeconds\" type=\"number\" is=\"emby-input\" min=\"0\" max=\"30\" step=\"1\" data-default=\"{configuration.SpotlightIntervalSeconds}\"", html, StringComparison.Ordinal);
        Assert.Contains($"id=\"SpotlightReleaseDays\" name=\"SpotlightReleaseDays\" type=\"number\" is=\"emby-input\" min=\"0\" max=\"365\" step=\"1\" data-default=\"{configuration.SpotlightReleaseDays}\"", html, StringComparison.Ordinal);
    }

    [Fact]
    public void TheStringTables_AreEnglishAndGerman_WithTheSameKeys()
    {
        var tables = ReadTables();

        Assert.Equal(new[] { "de", "en" }, tables.Keys.Order());
        Assert.Equal(tables["en"].Keys.Order(), tables["de"].Keys.Order());
        Assert.All(tables.Values.SelectMany(t => t.Values), text => Assert.False(string.IsNullOrWhiteSpace(text)));
    }

    [Fact]
    public void EveryTextOnThePage_AndEveryAccentAndSource_HasALabel()
    {
        var html = ReadResource(PageResource);
        var english = ReadTables()["en"];
        var used = Regex.Matches(html, "data-i18n=\"([^\"]+)\"").Select(m => m.Groups[1].Value).ToList();

        Assert.All(used, key => Assert.True(english.ContainsKey(key), $"missing string '{key}'"));
        Assert.All(AccentCatalog.Ids, id => Assert.Contains($"accent.{id}", english.Keys));
        Assert.All(SpotlightSourceCatalog.Ids, id => Assert.Contains($"source.{id}", english.Keys));
        Assert.Equal(english.Keys.Order(), used.Distinct().Order());
    }

    [Fact]
    public void TheScript_FetchesTheRegisteredStringTables()
    {
        var script = ReadResource(ScriptResource);

        Assert.Contains($"\"configurationpage?name={Plugin.ConfigStringsName}\"", script, StringComparison.Ordinal);
    }

    [Fact]
    public void TheJellyfinLogoOption_IsEmbedded_AndOnlyUndoesTheMark()
    {
        // Appended after glacier.css; it may take the diamond back and nothing
        // else, or it quietly becomes a second theme.
        var css = ReadResource(GlacierCssService.JellyfinLogoResourceName);

        Assert.Contains("mask: none", css, StringComparison.Ordinal);
        Assert.Contains("visibility: visible", css, StringComparison.Ordinal);
        Assert.DoesNotContain("--glacier-", css, StringComparison.Ordinal);
    }

    [Fact]
    public void AnUnknownStoredAccent_ShowsTheCatalogDefault()
    {
        // 1.2.0.0 on the test server: a stored "none" left the accent select
        // empty. The script falls back to the first option, so that option
        // must be the default the server resolves unknown values to.
        var html = ReadResource(PageResource);
        var script = ReadResource(ScriptResource);
        var start = html.IndexOf("id=\"Accent\"", StringComparison.Ordinal);
        var firstOption = Regex.Match(html[start..], "<option value=\"([^\"]+)\"").Groups[1].Value;

        Assert.Equal(AccentCatalog.DefaultId, firstOption);
        Assert.Contains("select.selectedIndex = 0;", script, StringComparison.Ordinal);
    }

    private static Dictionary<string, Dictionary<string, string>> ReadTables() =>
        JsonSerializer.Deserialize<Dictionary<string, Dictionary<string, string>>>(ReadResource(StringsResource))!;

    private static string ReadResource(string name)
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(name);
        Assert.NotNull(stream);
        using var reader = new StreamReader(stream!);
        return reader.ReadToEnd();
    }
}
