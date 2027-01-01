using System.Text.RegularExpressions;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class DashboardChipTests
{
    [Fact]
    public void AFocusedFilterChip_FillsLikeAHoveredOne()
    {
        // The dashboard's chip rule outranks the global focus fill; without
        // its own focus selector a keyboard-focused chip kept the dark glass
        // but still got the hover ring (plugin catalogue filters).
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.Glacier.Theme.glacier.css")!;
        using var reader = new StreamReader(stream);
        var css = reader.ReadToEnd();

        var rule = Regex.Match(
            css,
            @"html\.glacier-dashboard \.MuiChip-clickable:is\(:hover, \.Mui-focusVisible\)\s*\{(?<declarations>[^}]*)\}");

        Assert.True(rule.Success);
        Assert.Contains("background: var(--glacier-accent);", rule.Groups["declarations"].Value, StringComparison.Ordinal);
    }

    [Fact]
    public void TheScrollingChipRow_LeavesRoomForTheFocusRingAboveTheChips()
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.Glacier.Theme.glacier.css")!;
        using var reader = new StreamReader(stream);
        var css = reader.ReadToEnd();

        var rule = Regex.Match(
            css,
            @"main \.MuiStack-root:has\(> \.MuiChip-clickable\)\s*\{(?<declarations>[^}]*)\}");

        Assert.True(rule.Success);
        Assert.Contains("padding-top: 4px;", rule.Groups["declarations"].Value, StringComparison.Ordinal);
    }

    [Fact]
    public void TheNarrowHeaderIconButtons_TakeTheSizeOfTheRandomItemButton()
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.Glacier.Theme.glacier.css")!;
        using var reader = new StreamReader(stream);
        var css = reader.ReadToEnd();

        var size = Regex.Match(
            css,
            @":not\(:has\(> \.MuiStack-root\)\) \.MuiIconButton-root:not\(:has\(> \.MuiAvatar-root\)\)\s*\{(?<declarations>[^}]*)\}");
        var glyph = Regex.Match(
            css,
            @":not\(:has\(> \.MuiStack-root\)\) \.MuiIconButton-root:not\(:has\(> \.MuiAvatar-root\)\) \.MuiSvgIcon-root\s*\{(?<declarations>[^}]*)\}");

        Assert.True(size.Success);
        Assert.Contains("padding: 6px;", size.Groups["declarations"].Value, StringComparison.Ordinal);
        Assert.True(glyph.Success);
        Assert.Contains("font-size: 19px;", glyph.Groups["declarations"].Value, StringComparison.Ordinal);

        var gap = Regex.Match(
            css,
            @":not\(:has\(> \.MuiStack-root\)\) > \.MuiBox-root\s*\{(?<declarations>[^}]*)\}");
        Assert.True(gap.Success);
        Assert.Contains("gap: 8px;", gap.Groups["declarations"].Value, StringComparison.Ordinal);
        Assert.Matches(@"> \.MuiBox-root \+ \.MuiBox-root\s*\{\s*margin-inline-start: 8px;", css);
    }

    [Fact]
    public void ThePlainSectionHeadingChevrons_SitLevelWithTheLabel()
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.Glacier.Theme.glacier.css")!;
        using var reader = new StreamReader(stream);
        var css = reader.ReadToEnd();

        Assert.Matches(@"\.sectionTitle \+ \.emby-scrollbuttons\s*\{\s*padding-top: 4\.3px !important;", css);
    }

    [Fact]
    public void TheCatalogueCardImageButton_RoundsOnlyTheTopCorners()
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.Glacier.Theme.glacier.css")!;
        using var reader = new StreamReader(stream);
        var css = reader.ReadToEnd();

        var rule = Regex.Match(
            css,
            @"\.MuiCardActionArea-root:first-child > :is\(\.MuiCardActionArea-focusHighlight, \.MuiTouchRipple-root\)\s*\{(?<declarations>[^}]*)\}");

        Assert.True(rule.Success);
        Assert.Contains("0 0;", rule.Groups["declarations"].Value, StringComparison.Ordinal);
    }

    [Fact]
    public void OnlyAnErrorButtonInATableToolbar_IsRed()
    {
        // The whole toolbar was painted as a mass delete, so "new API key"
        // looked like a danger button.
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.Glacier.Theme.glacier.css")!;
        using var reader = new StreamReader(stream);
        var css = reader.ReadToEnd();

        var shared = Regex.Match(css, @":first-child \.MuiButton-root\s*\{(?<declarations>[^}]*)\}");
        var error = Regex.Match(css, @":first-child \.MuiButton-colorError\s*\{(?<declarations>[^}]*)\}");

        Assert.True(shared.Success);
        Assert.Contains("white-space: nowrap;", shared.Groups["declarations"].Value, StringComparison.Ordinal);
        Assert.DoesNotContain("#e86e6e", shared.Groups["declarations"].Value, StringComparison.Ordinal);
        Assert.True(error.Success);
        Assert.Contains("color: #e86e6e;", error.Groups["declarations"].Value, StringComparison.Ordinal);
    }
}
