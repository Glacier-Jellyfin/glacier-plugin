namespace Jellyfin.Plugin.Glacier.Api;

/// <summary>
/// Decides where the login screen's backdrop comes from: the image the
/// reference design shows, embedded in the plugin, or a replacement the
/// administrator configured.
/// </summary>
/// <remarks>
/// Pure on purpose - no Jellyfin types, no I/O - so the rules for what counts
/// as a usable replacement are testable on their own.
/// </remarks>
internal static class LoginBackdropSource
{
    /// <summary>
    /// Resolves the configured replacement to a URL the client may be
    /// redirected to.
    /// </summary>
    /// <param name="configured">The stored <c>LoginBackdropUrl</c>.</param>
    /// <param name="url">The trimmed replacement, when there is a usable one.</param>
    /// <returns>
    /// <c>true</c> for an absolute <c>http</c>/<c>https</c> URL or a path on
    /// the same server (starting with a single <c>/</c>); <c>false</c> for an
    /// empty value and anything else, which means the embedded image.
    /// </returns>
    /// <remarks>
    /// Other schemes (<c>javascript:</c>, <c>data:</c>, <c>file:</c>) and
    /// protocol-relative <c>//host</c> values are refused rather than passed
    /// on: the value ends up in a <c>Location</c> header, and a malformed
    /// setting should cost the picture, not the login screen.
    /// </remarks>
    public static bool TryGetReplacement(string? configured, out string url)
    {
        url = string.Empty;
        var value = configured?.Trim();
        if (string.IsNullOrEmpty(value) || value.Any(char.IsControl))
        {
            return false;
        }

        if (value.StartsWith('/'))
        {
            if (value.StartsWith("//", StringComparison.Ordinal) || value.StartsWith("/\\", StringComparison.Ordinal))
            {
                return false;
            }

            url = value;
            return true;
        }

        if (Uri.TryCreate(value, UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttps || uri.Scheme == Uri.UriSchemeHttp))
        {
            url = uri.AbsoluteUri;
            return true;
        }

        return false;
    }
}
