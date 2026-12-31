# ADR-0001 · Inject client script via Glacier's own request-time middleware

- **Status:** Accepted — implemented and verified live 2026-09-13 (v1.1.0.0 on the 12.0.0 test server, next to Jellyfin Enhanced and File Transformation 3.0.0.0); Follow-on work 1–6 done
- **Date:** 2026-09-12
- **Deciders:** Jeansy91
- **Supersedes:** —
- **Tags:** M2, Spotlight, jellyfin-web, ASP.NET Core middleware, File Transformation Plugin

## Context

M2 (the Spotlight hero carousel, later card overlays and layout work) needs
JavaScript running in jellyfin-web. `BrandingOptions.CustomCss` — the only
channel M1 uses — cannot deliver script. PROJECT.md forbade any DOM/JS
injection mechanism until a compatibility spike had been done; this ADR is
that spike's record.

Facts established on 2026-09-12:

- **Jellyfin 12 has no native script-injection hook.** `index.html` is served
  by `UseDefaultFiles`/`UseStaticFiles` inside `app.Map(BaseUrl, …)` with
  `Cache-Control: no-cache` (`Jellyfin.Server/Startup.cs@release-12.z`).
  `UseResponseCompression` sits inside that map, so a middleware installed via
  `IStartupFilter` runs outside compression and outside the base-URL map.
- **File Transformation Plugin (FTP) 3.0.0.0** (released 2026-09-08) replaced
  Harmony patching with an `IStartupFilter` middleware. The consumer API did
  **not** change: plugins still call
  `Jellyfin.Plugin.FileTransformation.PluginInterface.RegisterTransformation(JObject)`
  by reflection, as the README says; Plugin Pages 3.0.0.0 does exactly that.
  Its release zip ships no `Newtonsoft.Json.dll`, so plugins share the
  server's copy (referenced by `MediaBrowser.Providers`) and the `JObject`
  type identity holds across `PluginLoadContext`s — provided the consumer
  does not ship its own copy either.
- **FTP pipeline quirk:** `WebFileTransformationService.RunTransformation`
  runs the exact-match pipeline or else only the *first* regex key that
  matches. Two plugins registering different patterns for the same file do
  not compose.
- **FTP health:** single maintainer, 4 days old, issue #84 ("Upgraded to JF12
  and the plugin won't install") open without response.
- **Jellyfin Enhanced** (actively maintained, last commit 2026-09-12) no
  longer uses FTP. It ships its own `ScriptInjectionStartupFilter`: GET-only,
  `/web`, `/web/`, `/web/index.html` only, strips `Accept-Encoding`/`Range`,
  buffers, inserts before the last `</body>`, idempotent, fail-open, removes
  `ETag`/`Last-Modified`/`Accept-Ranges`.
- **The live server** (the author's server, 12.0.0) serves
  `index.html` without `ETag`, `Last-Modified` or `Accept-Ranges` while static
  files next to it carry all three, and the body contains the Jellyfin
  Enhanced tag — the fingerprint of that middleware. This is strong indirect
  evidence that request-time `IStartupFilter` injection works on our target
  build. It is not a test of Glacier's own code.
- **The Abyss Spotlight is already live**, installed by hand:
  `web/ui/spotlight-loader.js` + `spotlight.html` (modified 2026-09-11), an
  iframe loader referenced by `<script src="ui/spotlight-loader.js"
  data-abyss-spotlight>` written into the on-disk `index.html`. That
  modification is lost on every jellyfin-web / container update.

Lifetime: months+, single user, single server. The user decided Glacier's
Spotlight **replaces** the Abyss one.

## Decision

We will inject Glacier's client script into jellyfin-web's `index.html` at
request time with Glacier's own `IStartupFilter` middleware, and serve the
script itself from a Glacier controller. Glacier takes no dependency on the
File Transformation Plugin and never writes to the web folder.

### Amendment 2026-09-14 — a second tag (ADR-0003)

The middleware now also links the Lucide icon stylesheet,
`<link data-glacier-icons …>`, behind `LucideIcons` (and only while the theme
is enabled; since 2026-10-14 the setting is gone and the theme alone decides,
ADR-0002); the Spotlight's tag stays behind `SpotlightEnabled`. The request
is buffered when either is on. Idempotency is **per marker, by whole
attribute name**: `data-glacier` is a prefix of `data-glacier-icons`, and the
original substring check would have let the first tag suppress the second.
Each tag is still inserted at most once, before the last `</body>`.

## Rationale

Deciding factor: **evidence on the target server versus none.** The
mechanism is already proven on this exact Jellyfin build by another plugin;
FTP v3 is unproven here, has an open install failure, and adds a second
plugin the user must keep compatible. Second factor: it keeps Glacier's
existing shape — a pure, unit-testable core (like `CssBlockMerger`) behind a
thin Jellyfin adapter — and disabling it leaves nothing behind to undo.

## Options Considered

### Option A — Own `IStartupFilter` middleware ✅ chosen

- **Pro:** no third-party dependency; mechanism observed working on the live
  12.0.0 server (Jellyfin Enhanced); ~150 lines; pure injector testable
  without Jellyfin; disable = stop injecting, no state on disk; survives
  jellyfin-web updates.
- **Con:** Glacier owns the HTTP edge cases (HEAD, Range, 304, compression);
  `index.html` loses compression and validators for remote clients (5.7 KB,
  already `no-cache` — acceptable); depends on Jellyfin continuing to honour
  plugin-registered `IStartupFilter`s, which is undocumented behaviour.

### Option B — File Transformation Plugin v3

- **Pro:** designed for multiple plugins on one file; handles ETag/304 and
  Brotli/gzip recompression; `RemoveTransformation(Guid)` for clean disable.
- **Con:** extra plugin to install and keep in lockstep with Jellyfin
  releases; reflection plus shared-Newtonsoft type identity is fragile
  across load contexts; first-matching-regex pipeline quirk; open JF12
  install issue; unverified on our server.
- **Rejected because:** it adds risk and a dependency for capabilities
  (multi-plugin composition, recompression of a 5.7 KB file) Glacier does not
  need.

### Option C — Rewrite `index.html` on disk (Abyss / Jellyfin Enhanced legacy)

- **Rejected because:** needs a writable web folder (not a given in Docker),
  is wiped on every update, and a failed or partial write can break the
  client — the opposite of the "never destroy the user's settings" rule.

### Option D — Do nothing (stay CSS-only)

- **Rejected because:** M2 and the prototype's layout work are unreachable
  without script.

## Consequences

**Positive:** M2 is unblocked; the manual Abyss install can be retired;
Glacier's injection survives server updates.

**Negative:** Glacier now touches the HTTP pipeline of every `/web` shell
request — a much wider blast radius than a CSS block. Three independent
buffering middlewares (Glacier, Jellyfin Enhanced, and FTP if ever
installed) will each rewrite `index.html`; that composes only because each
is idempotent, fail-open and inserts before the last `</body>`. Non-web
clients with a bundled UI (Android TV, some desktop players) never receive
the script.

**Neutral:** the Forbidden rule in PROJECT.md is replaced by injection Rules;
a Glacier API controller appears for the first time.

**Follow-on work:**

1. `ScriptTagInjector` — pure `internal` class: HTML in, HTML out; inserts one
   marked tag (`data-glacier`) before the last `</body>`; no-op if the marker
   is present or `</body>` is missing. Unit-tested.
2. `GlacierScriptInjectionStartupFilter` — thin adapter with the Jellyfin
   Enhanced guard set: GET only; `/web`, `/web/`, `/web/index.html` only
   (base-URL-safe `EndsWith`); strip `Accept-Encoding`, `Range`, `If-Range`;
   rewrite only `200 text/html`; drop `ETag`/`Last-Modified`/`Accept-Ranges`;
   rethrow downstream exceptions, swallow only its own.
3. Config toggle (`EnableSpotlight`); off = middleware passes through.
4. Controller serving the embedded `Web/spotlight.js`, tag `src` relative to
   `/web/` (`../Glacier/spotlight.js`) so a base URL needs no configuration.
5. Build on a machine with the .NET 10 SDK, deploy, verify on the live
   server: tag present once alongside Jellyfin Enhanced's, HEAD/304 behave,
   toggle off removes it. Only then flip this ADR's status note.
6. On go-live, the user removes the Abyss tag from the on-disk `index.html`
   and `web/ui/spotlight*` by hand — Glacier does not touch them.
   *(2026-09-13: the tag is already gone from the live `index.html` — only
   Jellyfin Enhanced's remains — so there is nothing left to migrate.)*

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| A future Jellyfin stops applying plugin `IStartupFilter`s | low | med — Spotlight silently absent, CSS theme unaffected | Fail-open design; live check after each Jellyfin upgrade; Revisit When below |
| Injection breaks `index.html` (whole client down) | low | high | Pure injector with tests; any own exception serves the original bytes; toggle off |
| Double Spotlight during migration (Abyss + Glacier) | med | low | Follow-on step 6; script may bail if `[data-abyss-spotlight]` is present |
| Interaction with Jellyfin Enhanced / FTP middleware | low | med | Idempotent marker, insert-before-last-`</body>`, verify with both active |
| Loss of compression on `index.html` for remote clients | high | low | 5.7 KB, accepted |

## Revisit When

- Jellyfin ships a native plugin script-injection API.
- A Jellyfin release stops honouring plugin-registered `IStartupFilter`s.
- Glacier needs to patch JS bundles rather than append one tag (FTP's
  regex pipelines become worth their cost).
- FTP has several stable releases behind it and Glacier would share a file
  with a plugin that requires it.

## References

- Code (planned): `Jellyfin.Plugin.Glacier/Injection/`, `Web/spotlight.js`
- Jellyfin: `Jellyfin.Server/Startup.cs`, `Emby.Server.Implementations/Plugins/PluginLoadContext.cs` @ `release-12.z`
- FTP: https://github.com/IAmParadox27/jellyfin-plugin-file-transformation (3.0.0.0 — `PluginInterface.cs`, `Infrastructure/FileTransformationMiddleware.cs`, `Infrastructure/WebFileTransformationService.cs`), issue #84
- Plugin Pages 3.0.0.0 (`v12`): `Services/StartupService.cs`
- Jellyfin Enhanced: `Services/ScriptInjectionStartupFilter.cs`, `PluginServiceRegistrator.cs`
