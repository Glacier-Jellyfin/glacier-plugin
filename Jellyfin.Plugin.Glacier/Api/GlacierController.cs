using Jellyfin.Plugin.Glacier.Spotlight;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Jellyfin.Plugin.Glacier.Api;

/// <summary>
/// Serves Glacier's client assets - the Spotlight script and the icon
/// stylesheet - and the signed-in user's Spotlight titles.
/// </summary>
[ApiController]
[Route("Glacier")]
public class GlacierController : ControllerBase
{
    /// <summary>
    /// The route of the Spotlight titles below <c>/Glacier</c>; the client
    /// script requests exactly this.
    /// </summary>
    internal const string SpotlightRoute = "Spotlight";

    /// <summary>
    /// The claim Jellyfin's authentication handler puts the signed-in user's
    /// id in (<c>InternalClaimTypes.UserId</c>, which lives in Jellyfin.Api
    /// and is not available to a plugin).
    /// </summary>
    private const string UserIdClaim = "Jellyfin-UserId";

    private readonly SpotlightCache _spotlightCache;

    /// <summary>
    /// Initializes a new instance of the <see cref="GlacierController"/> class.
    /// </summary>
    /// <param name="spotlightCache">The server-side Spotlight titles.</param>
    public GlacierController(SpotlightCache spotlightCache)
    {
        _spotlightCache = spotlightCache;
    }

    /// <summary>
    /// Gets the signed-in user's Spotlight titles (ADR-0004).
    /// </summary>
    /// <remarks>
    /// The user comes from the authenticated session only, never from the
    /// request, so nobody can read another user's titles. An API key carries
    /// no user and is refused.
    /// </remarks>
    /// <param name="cancellationToken">The request's cancellation token.</param>
    /// <response code="200">The titles, possibly none.</response>
    /// <response code="403">The request is not made by a user.</response>
    /// <response code="404">The Spotlight is switched off.</response>
    /// <response code="503">No titles could be built; the client queries on its own.</response>
    /// <returns>The slides, in the order they are shown.</returns>
    [HttpGet(SpotlightRoute)]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<IReadOnlyList<SpotlightEntryDto>>> GetSpotlight(CancellationToken cancellationToken)
    {
        if (Plugin.Instance?.Configuration.SpotlightEnabled != true)
        {
            return NotFound();
        }

        if (!Guid.TryParse(User.FindFirst(UserIdClaim)?.Value, out var userId) || userId.Equals(Guid.Empty))
        {
            return StatusCode(StatusCodes.Status403Forbidden);
        }

        var entries = await _spotlightCache.GetAsync(userId, cancellationToken).ConfigureAwait(false);

        // Per user and changing; freshness is the server cache's job.
        Response.Headers.CacheControl = "no-store";
        if (entries is null)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable);
        }

        return Ok(entries);
    }

    /// <summary>
    /// The embedded resource the Spotlight script is compiled into.
    /// </summary>
    internal const string SpotlightResourceName = "Jellyfin.Plugin.Glacier.Web.spotlight.js";

    /// <summary>
    /// The embedded resource the Lucide icon stylesheet is compiled into.
    /// </summary>
    internal const string IconsResourceName = "Jellyfin.Plugin.Glacier.Web.glacier-icons.css";

    /// <summary>
    /// The embedded resource the native-select replacement script is compiled into.
    /// </summary>
    internal const string SelectsResourceName = "Jellyfin.Plugin.Glacier.Web.glacier-selects.js";

    /// <summary>
    /// Gets the Spotlight script.
    /// </summary>
    /// <remarks>
    /// Anonymous because <c>index.html</c> loads it before anyone has signed
    /// in; the script is static, carries no data, and waits for a session
    /// before it requests anything.
    /// </remarks>
    /// <response code="200">The script.</response>
    /// <returns>The embedded script as <c>text/javascript</c>.</returns>
    [HttpGet("spotlight.js")]
    [AllowAnonymous]
    [Produces("text/javascript")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetSpotlightScript() => Embedded(SpotlightResourceName, "text/javascript; charset=utf-8");

    /// <summary>
    /// Gets the icon stylesheet.
    /// </summary>
    /// <remarks>
    /// Anonymous for the same reason as the script: the login screen shows
    /// icons too. Static CSS, no data.
    /// </remarks>
    /// <response code="200">The stylesheet.</response>
    /// <returns>The embedded stylesheet as <c>text/css</c>.</returns>
    [HttpGet("icons.css")]
    [AllowAnonymous]
    [Produces("text/css")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetIconStylesheet() => Embedded(IconsResourceName, "text/css; charset=utf-8");

    /// <summary>
    /// Gets the native-select replacement script.
    /// </summary>
    /// <remarks>
    /// Anonymous for the same reason as the Spotlight's script: the login
    /// screen has selects (language) too. Static script, no data.
    /// </remarks>
    /// <response code="200">The script.</response>
    /// <returns>The embedded script as <c>text/javascript</c>.</returns>
    [HttpGet("selects.js")]
    [AllowAnonymous]
    [Produces("text/javascript")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetSelectReplacementScript() => Embedded(SelectsResourceName, "text/javascript; charset=utf-8");

    /// <summary>
    /// The embedded resource the item details script is compiled into.
    /// </summary>
    internal const string DetailsResourceName = "Jellyfin.Plugin.Glacier.Web.glacier-details.js";

    /// <summary>
    /// Gets the item details script.
    /// </summary>
    /// <remarks>
    /// Anonymous like the other scripts: it is loaded by the web shell before
    /// anyone signs in. Static script, no data - it asks Jellyfin's own API,
    /// as the signed-in user, for the item.
    /// </remarks>
    /// <response code="200">The script.</response>
    /// <returns>The embedded script as <c>text/javascript</c>.</returns>
    [HttpGet("details.js")]
    [AllowAnonymous]
    [Produces("text/javascript")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetDetailsScript() => Embedded(DetailsResourceName, "text/javascript; charset=utf-8");

    /// <summary>
    /// The embedded resource the per-user preferences script is compiled into.
    /// </summary>
    internal const string PreferencesResourceName = "Jellyfin.Plugin.Glacier.Web.glacier-preferences.js";

    /// <summary>
    /// Gets the per-user preferences script.
    /// </summary>
    /// <remarks>
    /// Anonymous like the other scripts. Static script, no data - a user's
    /// choices live in Jellyfin's own display preferences, read and written
    /// as that user.
    /// </remarks>
    /// <response code="200">The script.</response>
    /// <returns>The embedded script as <c>text/javascript</c>.</returns>
    [HttpGet("preferences.js")]
    [AllowAnonymous]
    [Produces("text/javascript")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetPreferencesScript() => Embedded(PreferencesResourceName, "text/javascript; charset=utf-8");

    /// <summary>
    /// The embedded resource the dashboard script is compiled into.
    /// </summary>
    internal const string DashboardResourceName = "Jellyfin.Plugin.Glacier.Web.glacier-dashboard.js";

    /// <summary>
    /// Gets the dashboard script (ADR-0006).
    /// </summary>
    /// <remarks>
    /// Anonymous like the other scripts: the web shell loads it before anyone
    /// signs in. Static script, no data - the block it mounts comes from
    /// Jellyfin's own anonymous <c>/Branding/Css</c>.
    /// </remarks>
    /// <response code="200">The script.</response>
    /// <returns>The embedded script as <c>text/javascript</c>.</returns>
    [HttpGet("dashboard.js")]
    [AllowAnonymous]
    [Produces("text/javascript")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public ActionResult GetDashboardScript() => Embedded(DashboardResourceName, "text/javascript; charset=utf-8");

    /// <summary>
    /// The prefix of the embedded language flags (<c>Web/flags/*.svg</c>).
    /// </summary>
    internal const string FlagResourcePrefix = "Jellyfin.Plugin.Glacier.Web.flags.";

    /// <summary>
    /// Gets the embedded resource of a flag, or <c>null</c> for anything that
    /// is not a lower-case region code ("de", "es-ct", "gb-wls") - the code
    /// comes from the request, so it never reaches a resource name unchecked.
    /// </summary>
    /// <param name="code">The flag's region code as requested.</param>
    /// <returns>The resource name, or <c>null</c>.</returns>
    internal static string? FlagResourceName(string? code)
    {
        if (code is null || code.Length is < 2 or > 6)
        {
            return null;
        }

        for (var i = 0; i < code.Length; i++)
        {
            var c = code[i];
            var valid = c is >= 'a' and <= 'z' || (c == '-' && i == 2 && code.Length > 3);
            if (!valid)
            {
                return null;
            }
        }

        return FlagResourcePrefix + code + ".svg";
    }

    /// <summary>
    /// Gets a language flag for the player's track sheets.
    /// </summary>
    /// <remarks>
    /// Anonymous like the other assets: an <c>img</c> sends no Jellyfin
    /// token. Static pictures, no data. The SVG is sent with a policy that
    /// forbids scripts, should one ever be opened on its own.
    /// </remarks>
    /// <param name="code">The region code, e.g. <c>de</c>.</param>
    /// <response code="200">The flag.</response>
    /// <response code="404">No flag for that code.</response>
    /// <returns>The flag as <c>image/svg+xml</c>.</returns>
    [HttpGet("Flags/{code}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public ActionResult GetFlag([FromRoute] string code)
    {
        var resourceName = FlagResourceName(code);
        if (resourceName is null)
        {
            return NotFound();
        }

        Response.Headers.ContentSecurityPolicy = "default-src 'none'; style-src 'unsafe-inline'";
        return Embedded(resourceName, "image/svg+xml");
    }

    /// <summary>
    /// The embedded resource the login screen's default backdrop is compiled into.
    /// </summary>
    internal const string LoginBackdropResourceName = "Jellyfin.Plugin.Glacier.Web.login-backdrop.jpg";

    /// <summary>
    /// Gets the picture beside the login form.
    /// </summary>
    /// <remarks>
    /// Anonymous because nobody is signed in on the login screen. <c>glacier.css</c>
    /// references this route, so the stylesheet stays static whichever picture
    /// is configured: a replacement is a redirect, the default the embedded
    /// image. Neither may be cached for long, or changing the setting would
    /// not show until the cache expired.
    /// </remarks>
    /// <response code="200">The default picture.</response>
    /// <response code="302">The configured replacement.</response>
    /// <returns>The picture, or a redirect to it.</returns>
    [HttpGet("LoginBackdrop")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status302Found)]
    public ActionResult GetLoginBackdrop()
    {
        Response.Headers.CacheControl = "no-cache";
        if (LoginBackdropSource.TryGetReplacement(Plugin.Instance?.Configuration.LoginBackdropUrl, out var url))
        {
            return Redirect(url);
        }

        var stream = typeof(GlacierController).Assembly.GetManifestResourceStream(LoginBackdropResourceName);
        if (stream is null)
        {
            return NotFound();
        }

        // no-cache still revalidates cheaply: the image only changes with the
        // assembly, so its version is a sufficient validator.
        var version = typeof(GlacierController).Assembly.GetName().Version?.ToString() ?? "0";
        return File(stream, "image/jpeg", lastModified: null, entityTag: new Microsoft.Net.Http.Headers.EntityTagHeaderValue($"\"{version}\""));
    }

    private ActionResult Embedded(string resourceName, string contentType)
    {
        var stream = typeof(GlacierController).Assembly.GetManifestResourceStream(resourceName);
        if (stream is null)
        {
            return NotFound();
        }

        // The tag's ?v= changes with every release; within one version the
        // file cannot change, so a day of caching costs nothing.
        Response.Headers.CacheControl = "public, max-age=86400";
        return File(stream, contentType);
    }
}
