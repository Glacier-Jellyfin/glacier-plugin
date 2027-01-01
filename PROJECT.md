# PROJECT.md

> Conventions, commands and rules of this repository.

## Project

- **Name:** Glacier Jellyfin Theme (`Jellyfin.Plugin.Glacier`) — a Jellyfin
  server plugin that applies the "Glacier" design system (dark glassmorphism,
  one cyan accent) to the web client automatically. Original CSS, inspired by
  Abyss (MIT) in spirit only.
- **Specification:** the Glacier Android TV app's design language (`Glacier-Jellyfin/glacier-androidtv`
  repo, `core/designsystem` and its screens), sizes at three quarters of its
  1920 layout (ADR-0007). The Claude Design prototype is retired.
- **Lifetime / quality:** months+, personal use, prototype-leaning-production —
  but must never destroy the user's own Branding settings.

## Stack

C# / .NET 10, Jellyfin plugin ABI `Jellyfin.Controller 12.0.0` (pinned to `targetAbi`), xUnit v3.
No datastore — theme state lives in `BrandingOptions.CustomCss`.

## Commands

```bash
dotnet build
dotnet test
dotnet publish Jellyfin.Plugin.Glacier/Jellyfin.Plugin.Glacier.csproj -c Release -o artifacts/publish
```

- **Test server:** the author's server — layout and spacing are judged there,
  on a real Jellyfin. Changes are checked by injecting the working tree over
  CDP. Logins never go into this public repository.
- Headless check: Edge `--headless=new --screenshot=… --user-data-dir=<fresh>`;
  `--dump-dom` writes nothing in this build, and run one invocation per call.

## Releasing

CI (`.github/workflows/ci.yml`) builds and tests every pull request and every
push to `main`. A push to `main` that bumps `version:` in `build.yaml` also
tags `v<version>`, packages the zip, publishes a GitHub release and writes the
new entry into `manifest.json`, which it commits to `main`. The repository
URL users add to Jellyfin is that file on `main`. `changelog` in `build.yaml`
holds **only** the new version's changes. Versions are semantic
(`MAJOR.MINOR.PATCH`, tag `v1.0.0`); the scripts add the fourth part Jellyfin
expects. `images/glacier.png` ships in the
zip; `imageUrl` must end in the same file name (the release fails otherwise).

## Rules

- **The look follows the Android TV app** (ADR-0007). Where the web has more,
  derive from its parts, not from own taste. **Ask before deviating** or when
  deriving needs a real design choice. Hover = solid accent with void ink,
  buttons also frame + 5%. Icons are the app's own glyphs, Lucide where it has
  none (ADR-0003).
- **Never overwrite `BrandingOptions.CustomCss` wholesale.** Merge only the
  delimited block `/* >>> Glacier Theme >>> */ … /* <<< Glacier Theme <<< */`;
  disabling removes exactly that block. Save only when the string changed.
- **Script injection is additive, idempotent and fail-open** (ADR-0001): only
  GET `/web`, `/web/`, `/web/index.html` `200 text/html`, one tag per marker
  (`data-glacier`, `-icons`, `-selects`, `-details`, `-preferences`,
  `-dashboard`) before the last `</body>`, original bytes on any error, other
  plugins' tags untouched.
- `Web/glacier-icons.css` is generated — edit `scripts/lucide-icons.map.json`
  (`glacier:<name>` = app glyph in `scripts/glacier-icons.json`),
  run `python scripts/build_lucide_icons.py`.
- Enumerated settings are string ids with a catalog and fallback, never C#
  enums (`XmlSerializer` throws on unknown values).
- `CssBlockMerger` stays pure and `internal` (tested via `InternalsVisibleTo`).
  XML doc comments on all public members (warnings are errors).

## Forbidden

- No File Transformation Plugin dependency, no injection by any other route.
- Never write to jellyfin-web's folder on disk.
- Never ship `Newtonsoft.Json.dll`.
- No vendored Abyss CSS/assets.

## Architecture

- `Plugin : BasePlugin<PluginConfiguration>, IHasWebPages`;
  `PluginServiceRegistrator : IPluginServiceRegistrator` registers
  `GlacierCssService` (`IHostedService`), which merges the CSS on start and on
  config save.
- **CSS assembly is concatenation:** `glacier.css` → the chosen
  `Theme/accents/<id>.css` (always; default `crevasse`) → enabled
  `Theme/options/*`. An accent overrides its two colour channels and nothing
  else; adding one = file + `AccentCatalog` entry + config `<option>` (tests
  enforce it).
- Injected scripts (`Web/*.js`, served by `Api/GlacierController`): Spotlight
  hero, select replacement, item details, per-user preferences (ADR-0005),
  dashboard theme (ADR-0006). Spotlight titles are built and cached on the
  server (ADR-0004).
- ADRs in `docs/adr/` (0001–0007) hold the details.

## Glossary

| Term | Meaning |
|---|---|
| Branding options | Jellyfin's named config `"branding"` (`BrandingOptions`), holds `CustomCss`. |
| Glacier block | The delimited section this plugin owns inside `CustomCss`. |
| Bridge | The part of `glacier.css` mapping `--glacier-*` onto Jellyfin's `--jf-*` MUI variables. |
| Accent | A two-channel colour file under `Theme/accents/`. |

## Known Debt

- Not seen on a real client: `.layout-tv`, parts of `.layout-mobile`, several
  dialogs and Live TV states — check when touching them.

## Gotchas

- `IServerEntryPoint` does not exist in Jellyfin 12 — use
  `IPluginServiceRegistrator` + `IHostedService`.
- `CustomCss` is on `BrandingOptions` (key `"branding"`), not `ServerConfiguration`.
- The modern MUI layout is default; `.skinHeader`, `.headerButton`,
  `.mainDrawer` etc. are dead markup. Cards, home sections and the detail page
  are still classic markup.
- Jellyfin lazy-loads CSS chunks after `CustomCss`; contested rules on a
  route-loaded chunk need `!important`, not just specificity.
- `--jf-font-family` does not reach MUI — set the font on the MUI classes.
- No `@import` in `glacier.css` (the block is not first, so it is dropped);
  fonts go in as `@font-face`. `document.fonts.check()` proves nothing.
- Icons are codepoints (`.play_arrow:before`), MUI icons are SVGs.
- A `CustomCss` change reaches an open client only after ~60 s (react-query
  cache); the dashboard renders no `CustomCss` at all (hence ADR-0006).
- Config page scripts: load via inline `import()`, a `data-controller`
  `blob:` import is blocked by the server's CSP.
- A container query cannot restyle the element that establishes the container.
- Settle "does this selector do anything" in the live DOM, never by grepping
  the vendored CSS.
