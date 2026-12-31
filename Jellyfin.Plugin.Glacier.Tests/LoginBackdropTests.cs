using Jellyfin.Plugin.Glacier.Api;
using Xunit;

namespace Jellyfin.Plugin.Glacier.Tests;

public class LoginBackdropTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("javascript:alert(1)")]
    [InlineData("data:image/png;base64,AAAA")]
    [InlineData("file:///etc/passwd")]
    [InlineData("//evil.example/picture.jpg")]
    [InlineData("/\evil.example/picture.jpg")]
    [InlineData("picture.jpg")]
    [InlineData("https://example.com/a\r\nSet-Cookie: x=y")]
    public void AnythingButAWebAddressOrServerPath_KeepsTheDefaultPicture(string? configured)
    {
        Assert.False(LoginBackdropSource.TryGetReplacement(configured, out var url));
        Assert.Equal(string.Empty, url);
    }

    [Theory]
    [InlineData("https://example.com/backdrop.jpg", "https://example.com/backdrop.jpg")]
    [InlineData("  http://nas.local/pictures/login.png ", "http://nas.local/pictures/login.png")]
    [InlineData("/Items/abc/Images/Backdrop", "/Items/abc/Images/Backdrop")]
    public void AWebAddressOrServerPath_ReplacesThePicture(string configured, string expected)
    {
        Assert.True(LoginBackdropSource.TryGetReplacement(configured, out var url));
        Assert.Equal(expected, url);
    }

    [Fact]
    public void TheDefaultPicture_IsEmbedded()
    {
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream(GlacierController.LoginBackdropResourceName);

        Assert.NotNull(stream);
        Assert.True(stream!.Length > 0);
    }

    [Fact]
    public void TheStylesheet_LoadsThePictureThroughTheEndpoint()
    {
        // Relative, so a server behind a base URL resolves it next to /web.
        using var stream = typeof(Plugin).Assembly.GetManifestResourceStream("Jellyfin.Plugin.Glacier.Theme.glacier.css")!;
        using var reader = new StreamReader(stream);

        Assert.Contains("url(\"../Glacier/LoginBackdrop\")", reader.ReadToEnd(), StringComparison.Ordinal);
    }
}
