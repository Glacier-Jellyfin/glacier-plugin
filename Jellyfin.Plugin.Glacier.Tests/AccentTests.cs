using System.Reflection;
using Jellyfin.Plugin.Glacier.Theme;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class AccentCatalogTests
{
    [Fact]
    public void Resolve_OnUnknownId_FallsBackToTheDefaultInsteadOfThrowing()
    {
        // A configuration value can outlive the accent it names. Applying the
        // default is a better outcome than a theme that fails to apply.
        Assert.Equal(AccentCatalog.DefaultId, AccentCatalog.Resolve("aurora-borealis"));
        Assert.Equal(AccentCatalog.DefaultId, AccentCatalog.Resolve(null));
        Assert.Equal(AccentCatalog.DefaultId, AccentCatalog.Resolve("   "));
    }

    [Theory]
    [InlineData("BlueIce")]
    [InlineData("  blueice  ")]
    public void Resolve_NormalisesCasingAndWhitespaceToTheCatalogSpelling(string configured)
    {
        Assert.Equal("blueice", AccentCatalog.Resolve(configured));
    }

    [Fact]
    public void EveryIdExists_AndTheDefaultIsOneOfThem()
    {
        Assert.All(AccentCatalog.Ids, id => Assert.True(AccentCatalog.Exists(id)));
        Assert.Contains(AccentCatalog.DefaultId, AccentCatalog.Ids);
        Assert.False(AccentCatalog.Exists("aurora-borealis"));
    }

    [Fact]
    public void ResourceName_ForEveryAccent_ResolvesToAnEmbeddedResource()
    {
        // The csproj globs Theme\accents\*.css, so a new file is embedded
        // automatically - but a catalog entry whose file is missing or
        // misnamed would only surface at runtime, on a user's server.
        var assembly = typeof(AccentCatalog).Assembly;

        foreach (var id in AccentCatalog.Ids)
        {
            using var stream = assembly.GetManifestResourceStream(AccentCatalog.ResourceName(id));
            Assert.NotNull(stream);
        }
    }

    [Fact]
    public void Ids_AreOfferedInTheAppsOrder_DefaultFirst()
    {
        Assert.Equal(
            new[] { "crevasse", "alpenglow", "dawn", "midnightsun", "aurora", "blueice", "polarnight", "twilight", "firn" },
            AccentCatalog.Ids);
    }

    [Fact]
    public void TheRetiredNoneAccent_ResolvesToTheDefault()
    {
        // Earlier releases stored "none" for an accent that appended no file.
        // Every accent has a file now; a stored "none" must land on the
        // default, not keep a "standard" look outside the catalog alive.
        Assert.False(AccentCatalog.Exists("none"));
        Assert.Equal(AccentCatalog.DefaultId, AccentCatalog.Resolve("none"));
        Assert.Equal("crevasse", AccentCatalog.DefaultId);
    }

    [Fact]
    public void GlacierCss_DeclaresTheDefaultAccentsChannels()
    {
        // glacier.css must render correctly on its own, so it carries a
        // default accent - and that has to be the catalog's default, or the
        // theme would briefly look different before the accent file lands.
        var theme = ReadResource("Jellyfin.Plugin.Glacier.Theme.glacier.css");
        var accent = ReadAccent(AccentCatalog.DefaultId);

        foreach (var line in accent.Split('\n').Select(l => l.Trim()).Where(l => l.StartsWith("--", StringComparison.Ordinal)))
        {
            var declaration = line[..(line.IndexOf(';', StringComparison.Ordinal) + 1)];
            Assert.Contains(declaration, theme, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void EveryAccentFile_SetsBothChannelsAndNothingElse()
    {
        // An accent is allowed to change the accent and nothing more. If one
        // ever declares a ground or a radius, the promise that accents are
        // cheap to maintain quietly stops being true.
        foreach (var id in AccentCatalog.Ids)
        {
            var css = ReadAccent(id);
            var declarations = css
                .Split('\n')
                .Select(line => line.Trim())
                .Where(line => line.StartsWith("--", StringComparison.Ordinal))
                .Select(line => line.Split(':')[0].Trim())
                .ToList();

            Assert.Equal(
                new[] { "--glacier-accent-channel", "--glacier-accent-deep-channel" },
                declarations);
        }
    }

    [Fact]
    public void ConfigurationPage_OffersExactlyTheAccentsTheCatalogKnows()
    {
        // The page hardcodes its <option> list, because a config page cannot
        // ask the plugin for one without an endpoint of its own. This is what
        // stops the two from drifting.
        var page = ReadResource("Jellyfin.Plugin.Glacier.Web.glacierConfig.html");
        // The page has more than one <select>; only the accent one counts.
        var start = page.IndexOf("id=\"Accent\"", StringComparison.Ordinal);
        var html = page[start..page.IndexOf("</select>", start, StringComparison.Ordinal)];

        // Names are per language; ConfigurationPageTests checks every accent
        // has one in every string table.
        foreach (var id in AccentCatalog.Ids)
        {
            Assert.Contains($"value=\"{id}\" data-i18n=\"accent.{id}\"", html, StringComparison.Ordinal);
        }

        Assert.Equal(
            AccentCatalog.Ids.Count,
            html.Split("<option").Length - 1);
    }

    [Fact]
    public void GlacierCss_CarriesAWorkingDefaultAccentOfItsOwn()
    {
        // Every stage of the assembled stylesheet has to render correctly on
        // its own - that is what lets the service simply concatenate parts
        // instead of substituting values into the theme.
        var css = ReadResource("Jellyfin.Plugin.Glacier.Theme.glacier.css");

        Assert.Contains("--glacier-accent-channel:", css, StringComparison.Ordinal);
        Assert.Contains("--glacier-accent-deep-channel:", css, StringComparison.Ordinal);
        Assert.DoesNotContain("{{", css, StringComparison.Ordinal);
    }

    [Theory]
    // Ground, ink, accent, shape and type, transcribed from the reference
    // design ("Jellyfin Theme Abyss Glacier", a Claude Design project
    // that is now retired) as it renders. Since its Jellyfin
    // 12 revision the prototype reads these through var(--glacier-*), resolved
    // by the project's own token file plus the crevasse accent. A future edit
    // that "restores" an earlier Glacier value (#060a10, #5ecbec, Sora/Manrope,
    // 4/6/8px radii) is a regression against the design, so it is pinned.
    [InlineData("--glacier-void: #0a1420;")]
    [InlineData("--glacier-deep: #12202e;")]
    [InlineData("--glacier-glass-fill: rgba(173, 214, 224, 0.09);")]
    [InlineData("--glacier-ice: #e8f4f7;")]
    [InlineData("--glacier-mist: #8fa6b3;")]
    [InlineData("--glacier-accent-channel: 125 199 217;")]
    [InlineData("--glacier-accent-deep-channel: 78 147 168;")]
    [InlineData("--glacier-radius-sm: 8px;")]
    [InlineData("--glacier-radius-md: 14px;")]
    [InlineData("--glacier-radius-lg: 22px;")]
    [InlineData("--glacier-font-weight-display: 600;")]
    [InlineData("\"Google Sans\"")]
    public void GlacierCss_StillCarriesTheReferenceDesignsValues(string declaration)
    {
        var css = ReadResource("Jellyfin.Plugin.Glacier.Theme.glacier.css");

        Assert.Contains(declaration, css, StringComparison.Ordinal);
    }

    [Fact]
    public void JellyfinLogoOption_UsesExactlyTheSelectorsGlacierCssPaintsTheMarkWith()
    {
        // The option wins only on source order, so a selector that drifts
        // from glacier.css's (e.g. one pseudo-class fewer) silently loses.
        var theme = ReadResource("Jellyfin.Plugin.Glacier.Theme.glacier.css");
        var option = ReadResource("Jellyfin.Plugin.Glacier.Theme.options.jellyfin-logo.css");
        var withoutComments = System.Text.RegularExpressions.Regex.Replace(option, @"/\*.*?\*/", string.Empty, System.Text.RegularExpressions.RegexOptions.Singleline);
        var selectors = System.Text.RegularExpressions.Regex.Matches(withoutComments, @"([^{}]+)\{")
            .Select(m => m.Groups[1].Value.Trim())
            .ToList();

        Assert.NotEmpty(selectors);
        foreach (var selector in selectors)
        {
            Assert.Contains(selector + " {", theme, StringComparison.Ordinal);
        }
    }

    [Fact]
    public void GlacierCss_ReadsOnlyTokensItDefines()
    {
        // A token read but nowhere declared renders as nothing - a renamed
        // token would silently drop a whole rule. The one exception is set at
        // runtime by glacier-dashboard.js (the form column's centre).
        var theme = ReadResource("Jellyfin.Plugin.Glacier.Theme.glacier.css");
        var setByScripts = new[] { "--glacier-form-center" };
        var used = System.Text.RegularExpressions.Regex.Matches(theme, @"var\((--glacier-[a-z0-9-]+)")
            .Select(m => m.Groups[1].Value)
            .Distinct()
            .Except(setByScripts)
            .ToList();

        Assert.NotEmpty(used);
        foreach (var token in used)
        {
            Assert.True(theme.Contains(token + ":", StringComparison.Ordinal), $"{token} is read but not declared in glacier.css.");
        }
    }

    private static string ReadAccent(string id) => ReadResource(AccentCatalog.ResourceName(id));

    private static string ReadResource(string name)
    {
        using var stream = typeof(AccentCatalog).Assembly.GetManifestResourceStream(name);
        Assert.NotNull(stream);
        using var reader = new StreamReader(stream!);
        return reader.ReadToEnd();
    }
}

public class AccentDefinitionsTests
{
    [Fact]
    public void All_CoversTheCatalog_InItsOrder()
    {
        Assert.Equal(AccentCatalog.Ids, AccentDefinitions.All.Select(a => a.Id));
    }

    [Fact]
    public void All_CarriesTheChannelsOfEachAccentFile_AndBothNames()
    {
        var crevasse = AccentDefinitions.All.Single(a => a.Id == AccentCatalog.DefaultId);

        Assert.Equal("125 199 217", crevasse.Channel);
        Assert.Equal("78 147 168", crevasse.DeepChannel);
        Assert.Equal("Crevasse", crevasse.NameEnglish);
        Assert.Equal("Gletscherspalte", crevasse.NameGerman);
        Assert.All(AccentDefinitions.All, a =>
        {
            Assert.False(string.IsNullOrWhiteSpace(a.NameEnglish));
            Assert.False(string.IsNullOrWhiteSpace(a.NameGerman));
        });
    }

    [Fact]
    public void ParseChannels_RejectsAnythingButThreeNumbers()
    {
        // The values end up in a stylesheet the client builds; nothing else
        // may travel through them.
        Assert.Throws<FormatException>(() => AccentDefinitions.ParseChannels(
            "html:root { --glacier-accent-channel: 1 2 3; --glacier-accent-deep-channel: red; }"));
        Assert.Throws<FormatException>(() => AccentDefinitions.ParseChannels("html:root { --glacier-accent-channel: 1 2 3; }"));
        Assert.Equal(("1 2 3", "4 5 6"), AccentDefinitions.ParseChannels(
            "html:root {\n  --glacier-accent-channel: 1 2 3;   /* x */\n  --glacier-accent-deep-channel: 4 5 6;\n}"));
    }
}
