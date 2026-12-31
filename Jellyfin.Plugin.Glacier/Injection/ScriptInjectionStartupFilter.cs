using System.Text;
using Jellyfin.Plugin.Glacier.Spotlight;
using Jellyfin.Plugin.Glacier.Theme;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.Glacier.Injection;

/// <summary>
/// Adds Glacier's tags to jellyfin-web's <c>index.html</c> at request time
/// (ADR-0001): the Spotlight's script, the Lucide icon stylesheet (ADR-0003),
/// the native-select replacement script, each behind its own setting, and the
/// item details and per-user preferences scripts, which follow the theme
/// itself, and the dashboard script (ADR-0006). A thin adapter: the rewrite
/// itself is <see cref="ScriptTagInjector"/>, the tags
/// <see cref="SpotlightScriptTag"/>, <see cref="IconStylesheetTag"/>,
/// <see cref="SelectReplacementScriptTag"/>, <see cref="DetailsScriptTag"/>,
/// <see cref="PreferencesScriptTag"/> and <see cref="DashboardScriptTag"/>.
/// </summary>
/// <remarks>
/// Additive, idempotent and fail-open. It touches only GET requests for the
/// web shell that come back <c>200 text/html</c>, and serves the original bytes
/// on any error of its own. Nothing is written to disk, so turning a feature
/// off leaves nothing behind.
/// </remarks>
public sealed class ScriptInjectionStartupFilter : IStartupFilter
{
    private readonly ILogger<ScriptInjectionStartupFilter> _logger;
    private int _loggedInjection;

    /// <summary>
    /// Initializes a new instance of the <see cref="ScriptInjectionStartupFilter"/> class.
    /// </summary>
    /// <param name="logger">The logger.</param>
    public ScriptInjectionStartupFilter(ILogger<ScriptInjectionStartupFilter> logger)
    {
        _logger = logger;
    }

    /// <inheritdoc />
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
    {
        return app =>
        {
            // Outermost, i.e. outside Jellyfin's response compression and its
            // base-URL map: the body arrives uncompressed and the path is the
            // full one, base URL included.
            app.Use(InvokeAsync);
            next(app);
        };
    }

    /// <summary>
    /// Determines whether a request path names the web client's shell.
    /// </summary>
    /// <remarks>
    /// Suffix matching keeps this correct under a base URL
    /// (<c>/jellyfin/web/</c>).
    /// </remarks>
    /// <param name="path">The request path.</param>
    /// <returns><c>true</c> for <c>…/web</c>, <c>…/web/</c> and <c>…/web/index.html</c>.</returns>
    internal static bool IsWebShellPath(string? path)
    {
        if (string.IsNullOrEmpty(path))
        {
            return false;
        }

        return path.EndsWith("/web/index.html", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/web/", StringComparison.OrdinalIgnoreCase)
            || path.EndsWith("/web", StringComparison.OrdinalIgnoreCase);
    }

    private async Task InvokeAsync(HttpContext context, Func<Task> next)
    {
        var configuration = Plugin.Instance?.Configuration;
        var spotlight = configuration?.SpotlightEnabled ?? false;

        // The icons and the form elements are part of the theme and have no
        // setting of their own: with the theme switched off they would
        // restyle a client that is otherwise stock.
        var icons = configuration is not null && configuration.Enabled;
        var selects = configuration is not null && configuration.Enabled;

        // The details script completes glacier.css's detail page (its
        // backdrop below 1000px), so it has no setting of its own.
        var details = configuration is not null && configuration.Enabled;

        // Glacier's block on the dashboard, which renders no custom CSS: with
        // the theme off there is no block to mount.
        var dashboard = configuration is not null && configuration.Enabled && configuration.DashboardTheme;

        // HEAD must pass through: buffering it would compute a Content-Length
        // against an empty body.
        if (configuration is null
            || (!spotlight && !icons && !selects && !details && !dashboard)
            || !HttpMethods.IsGet(context.Request.Method)
            || !IsWebShellPath(context.Request.Path.Value))
        {
            await next().ConfigureAwait(false);
            return;
        }

        // A compressed or partial (206) body cannot be rewritten. Other
        // injecting middlewares strip the same headers, which is harmless.
        context.Request.Headers.Remove("Accept-Encoding");
        context.Request.Headers.Remove("Range");
        context.Request.Headers.Remove("If-Range");

        var originalBody = context.Response.Body;
        using var buffer = new MemoryStream();
        context.Response.Body = buffer;
        try
        {
            await next().ConfigureAwait(false);
        }
        catch
        {
            // Not ours to swallow. The real response has not started, so the
            // host can still render a proper error; flushing the partial
            // buffer would commit a truncated 200.
            context.Response.Body = originalBody;
            throw;
        }

        context.Response.Body = originalBody;
        buffer.Position = 0;

        var isHtml = context.Response.StatusCode == StatusCodes.Status200OK
            && (context.Response.ContentType?.Contains("text/html", StringComparison.OrdinalIgnoreCase) ?? false);
        if (!isHtml)
        {
            // 304, redirects, errors: untouched.
            await buffer.CopyToAsync(originalBody, context.RequestAborted).ConfigureAwait(false);
            return;
        }

        var original = buffer.ToArray();
        byte[] rewritten;
        try
        {
            var html = Encoding.UTF8.GetString(original);
            var version = Plugin.Instance!.Version.ToString();
            var injected = html;

            if (icons)
            {
                injected = ScriptTagInjector.Inject(injected, IconStylesheetTag.Build(version), IconStylesheetTag.Marker);
            }

            if (selects)
            {
                injected = ScriptTagInjector.Inject(injected, SelectReplacementScriptTag.Build(version), SelectReplacementScriptTag.Marker);
            }

            if (details)
            {
                injected = ScriptTagInjector.Inject(injected, DetailsScriptTag.Build(version), DetailsScriptTag.Marker);

                // Glacier as a theme choice, a user's own accent and the
                // Favourites pill: all three only mean something while the
                // theme is on, so they follow it like the details script.
                injected = ScriptTagInjector.Inject(
                    injected,
                    PreferencesScriptTag.Build(version, AccentCatalog.Resolve(configuration.Accent), AccentDefinitions.All),
                    PreferencesScriptTag.Marker);
            }

            if (dashboard)
            {
                injected = ScriptTagInjector.Inject(injected, DashboardScriptTag.Build(version), DashboardScriptTag.Marker);
            }

            if (spotlight)
            {
                var settings = SpotlightSettings.FromConfiguration(configuration);
                injected = ScriptTagInjector.Inject(injected, SpotlightScriptTag.Build(settings, version));
            }

            if (ReferenceEquals(injected, html))
            {
                await originalBody.WriteAsync(original, context.RequestAborted).ConfigureAwait(false);
                return;
            }

            rewritten = Encoding.UTF8.GetBytes(injected);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Glacier could not add its tags to index.html; serving it unchanged.");
            await originalBody.WriteAsync(original, context.RequestAborted).ConfigureAwait(false);
            return;
        }

        // The validators describe bytes that are no longer being sent.
        context.Response.Headers.Remove("ETag");
        context.Response.Headers.Remove("Last-Modified");
        context.Response.Headers.Remove("Accept-Ranges");
        context.Response.ContentLength = rewritten.Length;
        await originalBody.WriteAsync(rewritten, context.RequestAborted).ConfigureAwait(false);

        if (Interlocked.Exchange(ref _loggedInjection, 1) == 0)
        {
            _logger.LogInformation("Glacier added its tags to index.html (Spotlight: {Spotlight}, icons: {Icons}, selects: {Selects}, details: {Details}, dashboard: {Dashboard}).", spotlight, icons, selects, details, dashboard);
        }
    }
}
