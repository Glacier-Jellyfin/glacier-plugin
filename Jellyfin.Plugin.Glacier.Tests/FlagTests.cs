using System.Text.RegularExpressions;
using Jellyfin.Plugin.Glacier.Api;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class FlagTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("d")]
    [InlineData("DE")]
    [InlineData("de.svg")]
    [InlineData("../de")]
    [InlineData("de/..")]
    [InlineData("-de")]
    [InlineData("de-")]
    [InlineData("d-e")]
    [InlineData("gb-wlsxx")]
    [InlineData("glacier-details")]
    public void AnythingButARegionCode_ResolvesToNoResource(string? code)
    {
        Assert.Null(GlacierController.FlagResourceName(code));
    }

    [Theory]
    [InlineData("de")]
    [InlineData("es-ct")]
    [InlineData("gb-wls")]
    public void ARegionCode_ResolvesToAnEmbeddedFlag(string code)
    {
        var name = GlacierController.FlagResourceName(code);

        Assert.NotNull(name);
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(name!);
        Assert.NotNull(stream);
    }

    [Fact]
    public void EveryFlagTheScriptAsksFor_IsEmbedded()
    {
        // The language table in glacier-details.js names flags by region code
        // ("deu: \"de\"", "\"en-us\": \"us\""); each must be served.
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(GlacierController.DetailsResourceName)!;
        using var reader = new StreamReader(stream);
        var script = reader.ReadToEnd();
        var start = script.IndexOf("var FLAGS = {", StringComparison.Ordinal);
        var end = script.IndexOf("function languageFlag", StringComparison.Ordinal);
        Assert.True(start >= 0 && end > start, "language table not found");

        var codes = Regex.Matches(script[start..end], ":\\s*\"([a-z-]+)\"")
            .Select(match => match.Groups[1].Value)
            .Distinct()
            .ToList();

        Assert.NotEmpty(codes);
        var missing = codes.Where(code =>
        {
            var name = GlacierController.FlagResourceName(code);
            return name is null || typeof(Plugin).Assembly.GetManifestResourceInfo(name) is null;
        }).ToList();
        Assert.Empty(missing);
    }
}
