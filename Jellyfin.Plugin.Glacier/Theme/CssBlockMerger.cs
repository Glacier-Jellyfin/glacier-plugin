namespace Jellyfin.Plugin.Glacier.Theme;

/// <summary>
/// Merges the Glacier theme's CSS into an existing <c>BrandingOptions.CustomCss</c>
/// string without disturbing anything else already there — the user's own
/// custom CSS, or another plugin's own delimited block. Pure string logic, no
/// Jellyfin types, so it is unit-testable in isolation.
/// </summary>
internal static class CssBlockMerger
{
    internal const string BeginMarker = "/* >>> Glacier Theme (managed by Jellyfin.Plugin.Glacier - do not edit by hand, changes will be overwritten) >>> */";
    internal const string EndMarker = "/* <<< Glacier Theme <<< */";

    /// <summary>
    /// Returns <paramref name="existingCss"/> with the Glacier block replaced
    /// (or appended, if not present) with <paramref name="glacierCss"/>.
    /// </summary>
    /// <param name="existingCss">The current value of <c>BrandingOptions.CustomCss</c>, if any.</param>
    /// <param name="glacierCss">The Glacier theme's own CSS body (without markers).</param>
    /// <returns>The merged CSS string to write back.</returns>
    public static string Apply(string? existingCss, string glacierCss)
    {
        var (before, after) = SplitAroundBlock(existingCss);
        var block = $"{BeginMarker}\n{glacierCss.Trim('\r', '\n')}\n{EndMarker}";
        return Join(before, block, after);
    }

    /// <summary>
    /// Returns <paramref name="existingCss"/> with the Glacier block removed
    /// entirely, restoring whatever surrounded it.
    /// </summary>
    /// <param name="existingCss">The current value of <c>BrandingOptions.CustomCss</c>, if any.</param>
    /// <returns>The CSS string with the Glacier block stripped out.</returns>
    public static string Remove(string? existingCss)
    {
        var (before, after) = SplitAroundBlock(existingCss);
        return Join(before, null, after);
    }

    private static (string Before, string After) SplitAroundBlock(string? css)
    {
        css ??= string.Empty;
        var beginIndex = css.IndexOf(BeginMarker, StringComparison.Ordinal);
        if (beginIndex < 0)
        {
            return (css.TrimEnd('\r', '\n'), string.Empty);
        }

        var endIndex = css.IndexOf(EndMarker, beginIndex, StringComparison.Ordinal);
        if (endIndex < 0)
        {
            // Malformed/partial block (e.g. hand-edited) - treat everything
            // from the begin marker onward as ours to replace.
            return (css[..beginIndex].TrimEnd('\r', '\n'), string.Empty);
        }

        var before = css[..beginIndex].TrimEnd('\r', '\n');
        var after = css[(endIndex + EndMarker.Length)..].TrimStart('\r', '\n');
        return (before, after);
    }

    private static string Join(string before, string? block, string after)
    {
        var parts = new List<string>(3);
        if (before.Length > 0)
        {
            parts.Add(before);
        }

        if (block is not null)
        {
            parts.Add(block);
        }

        if (after.Length > 0)
        {
            parts.Add(after);
        }

        return string.Join("\n\n", parts);
    }
}
