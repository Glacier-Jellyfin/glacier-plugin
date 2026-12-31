# ADR-0002 · Plugin settings: server-wide, bilingual, no free accent colour

- **Status:** Accepted, amended 2026-09-13 (sources selectable, see Amendment) — follow-on 1–4 implemented; the config page and the Spotlight each carry their own en/de table rather than one shared file
- **Date:** 2026-09-12
- **Deciders:** Jeansy91
- **Supersedes:** —
- **Tags:** configuration, Spotlight, localisation, accents

## Context

M2 adds a Spotlight (ADR-0001), which needs settings. The existing config page
has three: `Enabled`, `Accent`, `AccentColorRgb`. Two problems with it today:
the page mixes German (accent names, hard-coded in `AccentCatalog` and the
`<option>` list) with English (all other text), and `AccentColorRgb` is a
free-text field whose value is never contrast-checked, although Jellyfin uses
the accent for text as well as for fills.

Spotlight configurability is Glacier's own feature. The Abyss Spotlight has no
settings, only constants (Resume ≤ 3 + NextUp ≤ 5, falling back to recently
added movies and series; 5 s auto-advance; 60 s refresh). Those serve as a
sanity check for defaults, nothing more.

Verified against `release-12.z`:

- jellyfin-web sets `<html lang>` to the user's normalised display language in
  `globalize.updateCurrentCulture()` and updates it when the user changes it.
- Every source below maps onto a stock endpoint: `GET /UserItems/Resume`,
  `GET /Shows/NextUp`, and `GET /Items` with `isFavorite`, `isPlayed`,
  `maxPremiereDate` and `SortBy` `DateCreated` / `PremiereDate` / `Random`.

Single user, single server.

## Decision

1. Settings are **server-wide** plugin configuration, editable by admins
   only. The Spotlight receives its settings as `data-*` attributes on the
   injected `<script>` tag. There is no settings endpoint.
2. The config page and the Spotlight UI are **English and German**, following
   the client's language (`document.documentElement.lang`, prefix match,
   English fallback). String tables are keyed by language so further
   languages are a file each.
3. The **free accent colour is removed**: `AccentColorRgb`, `AccentOverride`
   and its tests go. The accent is chosen from the catalog only.
4. Spotlight settings for v1:

| Setting | Type | Default | Range / values |
|---|---|---|---|
| `SpotlightEnabled` | bool | `true` | switches the ADR-0001 middleware |
| `SpotlightSources` | comma-separated string ids | `continue,recent` | any combination of `continue`, `recent`, `releases`, `favorites`, `random`; none known → default *(amended 2026-09-13, see below)* |
| `SpotlightMaxItems` | int | `5` | clamped to 1–10 |
| `SpotlightIntervalSeconds` | int | `8` | `0` = no auto-advance, else clamped to 3–30 |
| `SpotlightIncludeMovies` | bool | `true` | |
| `SpotlightIncludeSeries` | bool | `true` | if both are false, both are treated as true |
| `SpotlightHideWatched` | bool | `true` | |
| `SpotlightReleaseDays` | int | `30` | `0` = no limit, else clamped to 1–365; only the `releases` source uses it (`MinPremiereDate`) *(added 2026-09-13)* |

Source semantics:

| Id | Label (en / de) | Query |
|---|---|---|
| `mix` | Mix / Mischung | `continue`, then filled up with `recent`; one entry per series |
| `continue` | Continue watching / Weiterschauen | `/UserItems/Resume` + `/Shows/NextUp`; `HideWatched` does not apply |
| `recent` | Recently added / Neu in der Bibliothek | `/Items` `SortBy=DateCreated` desc |
| `releases` | New releases / Neue Releases | movies by `PremiereDate` desc; series by their newest episode's `PremiereDate`; both `maxPremiereDate=now` |
| `favorites` | Favourites / Favoriten | `/Items` `isFavorite=true` |
| `random` | Random / Zufall | `/Items` `SortBy=Random` |

All `/Items` queries: `Recursive=true`, `IncludeItemTypes` from the two type
switches, `isPlayed=false` when `HideWatched`, and only items with a backdrop
image. Auto-advance stops under `prefers-reduced-motion`.

### Amendment 2026-09-13 — selectable sources, translated config page

Decided by the user after 1.1.0.0 was live:

- **Sources are a multi-select.** The single `SpotlightSource` with its
  `mix` id is replaced by `SpotlightSources`: one checkbox per source. The
  selected sources are queried together and mixed **in turn** (first of each,
  then second of each), in catalog order, so continue watching takes the
  first slide and every selected source gets a slide; one entry per series.
  The default `continue,recent` is what `mix` meant. An old stored
  `SpotlightSource` element is ignored on load (`XmlSerializer` skips unknown
  elements) and the default applies.
- **The config page is English and German** by the client's `<html lang>`,
  from `Web/glacierConfig.strings.json` (served as plugin page
  `glacierConfigStrings`). Accent display names moved there from
  `AccentCatalog` (follow-on 2). The Spotlight keeps its own small table in
  `spotlight.js`; the two are not yet one file.
- **Number fields show and restore their default**: `data-default` on the
  input, shown in the description, saved for an empty field.

### Amendment 2026-09-14 — Lucide icons

`LucideIcons` (bool, default `true`) switches the injected icon stylesheet
(ADR-0003). It has no effect while `Enabled` is off. Labelled on the config
page in both string tables; like the Spotlight's settings it takes effect on
the next load of `index.html`.

### Amendment 2026-09-14 — titles come from the server

ADR-0004: the Spotlight's **titles** are now built and kept on the server and
served by `GET /Glacier/Spotlight` (authenticated, per user). Its
**settings** still travel only as `data-*` attributes — "no settings
endpoint" stands. The source semantics above are unchanged, with one
implementation detail: every `/Items` query is made once per item type and
the results joined (newest first for `recent`, in turn for `favorites` and
`random`), because Jellyfin 12 answers a `Movie,Series` query many times
slower than the two separately. Saving the configuration rebuilds every
user's titles.

## Rationale

- **Server-wide:** one user; per-user settings would need their own storage
  and an authenticated endpoint. `data-*` attributes add no surface and change
  on the next page load because `index.html` is served `no-cache`.
- **String-id source, not a C# enum:** `XmlSerializer` throws on an unknown
  enum value, which would break loading the whole plugin config after a
  downgrade or a typo. A string with a catalog and a fallback — the
  `AccentCatalog` pattern — degrades to the default instead.
- **No free accent:** the catalog accents are contrast-checked, a free colour
  is not, and the reference design treats the accent as a curated choice. It
  also removes the one piece of generated CSS in the theme.
- **Client language, not server language:** the admin and the viewer may use
  different languages; the client already knows its own.

## Options Considered

### Server-wide settings, `data-*` attributes ✅ chosen

See Rationale.

### Server-wide defaults with per-user overrides

- **Rejected because:** needs user-scoped storage and an authenticated
  endpoint for a single-user server.

### Server-wide, settings endpoint instead of `data-*`

- **Rejected because:** an extra authenticated route and a second request per
  load, for values that are not sensitive.

### Keep the free accent colour, add a colour picker and validation

- **Rejected because:** decided against free accent choice altogether.

### Single language (English or German)

- **Rejected because:** the client already exposes its language; following it
  costs one lookup.

## Consequences

**Positive:** one language per page; the theme contains no generated CSS; the
Spotlight is tunable without code changes.

**Negative:** removing `AccentColorRgb` silently drops a colour someone set —
`XmlSerializer` ignores the unknown element, so the config still loads, but
the theme falls back to the chosen catalog accent. Settings values are
readable in the public `index.html`. Accent display names move out of
`AccentCatalog`, so the test that pins names to ids moves to the string
tables.

**Neutral:** `PROJECT.md`'s CSS assembly becomes two stages.

**Follow-on work:**

1. Remove `AccentColorRgb`, `AccentOverride`, `AccentOverrideTests`, the
   branch in `GlacierCssService.BuildCss`, and the field on the config page.
2. String tables (en, de) for the config page, accent names, source labels and
   Spotlight UI text; one table per language, shared by config page and
   Spotlight. Test: every key in `en` exists in every other table; every
   accent id and source id has a label.
3. `SpotlightSourceCatalog` (ids, `Resolve` with fallback to `mix`) and a pure
   normaliser for the numeric clamps and the both-types-off rule, with tests.
4. Config page: a Spotlight section, the language switch, and a settings
   → `data-*` mapping that the injector (ADR-0001 follow-on 1) renders.

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| `<html lang>` not yet set when the config page script runs | low | low — English shown | Resolve the language on `viewshow`, not at module load |
| "New releases" for series is costly (episode query + grouping) | med | low | Cap the episode query; fall back to series `PremiereDate` if it times out |
| An old config still carries `AccentColorRgb` | high (on this server, if set) | low | Accepted; mentioned in the release changelog |

### Amendment 2026-10-14 — icons and form elements always on

`LucideIcons` and `NativeSelectReplacement` are removed (user's call): the
Lucide stylesheet and `glacier-selects.js` are part of the theme and follow
`Enabled` alone, like the details and preferences scripts. A stored value
in an existing configuration is ignored - `XmlSerializer` skips unknown
elements.

## Revisit When

- A second user with different taste appears (per-user overrides).
- Settings grow sensitive or large enough that public `data-*` attributes stop
  fitting.
- A third language is requested and the string tables need a real loader.

## References

- Related: ADR-0001
- Code: `Configuration/PluginConfiguration.cs`, `Theme/AccentCatalog.cs`,
  `Theme/AccentOverride.cs`, `GlacierCssService.cs`, `Web/glacierConfig.*`
- jellyfin-web `src/lib/globalize/index.js` @ `release-12.z`
- jellyfin `Jellyfin.Api/Controllers/ItemsController.cs`,
  `TvShowsController.cs`, `Jellyfin.Data/Enums/ItemSortBy.cs` @ `release-12.z`
