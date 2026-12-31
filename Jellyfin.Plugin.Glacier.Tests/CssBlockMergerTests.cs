using Jellyfin.Plugin.Glacier.Theme;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class CssBlockMergerTests
{
    [Fact]
    public void Apply_OnNullExistingCss_ProducesOnlyTheGlacierBlock()
    {
        var result = CssBlockMerger.Apply(null, ".foo { color: red; }");

        Assert.Contains(">>> Glacier Theme", result, StringComparison.Ordinal);
        Assert.Contains(".foo { color: red; }", result, StringComparison.Ordinal);
    }

    [Fact]
    public void Apply_PreservesUnrelatedCssBeforeAndAfter()
    {
        const string existing = ".mine-before { color: blue; }";

        var result = CssBlockMerger.Apply(existing, ".foo { color: red; }");

        Assert.Contains(".mine-before { color: blue; }", result, StringComparison.Ordinal);
        Assert.Contains(".foo { color: red; }", result, StringComparison.Ordinal);
    }

    [Fact]
    public void Apply_TwiceInARow_ReplacesThePreviousBlockInsteadOfDuplicatingIt()
    {
        var once = CssBlockMerger.Apply(".mine { color: blue; }", ".foo { color: red; }");
        var twice = CssBlockMerger.Apply(once, ".bar { color: green; }");

        Assert.Contains(".mine { color: blue; }", twice, StringComparison.Ordinal);
        Assert.Contains(".bar { color: green; }", twice, StringComparison.Ordinal);
        Assert.DoesNotContain(".foo { color: red; }", twice, StringComparison.Ordinal);

        var blockCount = twice.Split(">>> Glacier Theme").Length - 1;
        Assert.Equal(1, blockCount);
    }

    [Fact]
    public void Remove_StripsTheBlockAndRestoresSurroundingCss()
    {
        const string surrounding = ".mine-before { color: blue; }";
        var withBlock = CssBlockMerger.Apply(surrounding, ".foo { color: red; }");

        var removed = CssBlockMerger.Remove(withBlock);

        Assert.Equal(surrounding, removed);
        Assert.DoesNotContain("Glacier Theme", removed, StringComparison.Ordinal);
    }

    [Fact]
    public void Remove_OnCssWithoutAnyGlacierBlock_LeavesItUnchanged()
    {
        const string existing = ".untouched { color: pink; }";

        var result = CssBlockMerger.Remove(existing);

        Assert.Equal(existing, result);
    }

    [Fact]
    public void Apply_IsIdempotent_WhenCalledTwiceWithTheSameCss()
    {
        var once = CssBlockMerger.Apply(".mine { color: blue; }", ".foo { color: red; }");
        var twice = CssBlockMerger.Apply(once, ".foo { color: red; }");

        Assert.Equal(once, twice);
    }
}
