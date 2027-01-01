# ADR-0003 · Lucide icons via an injected, plugin-served stylesheet

- **Status:** Accepted — implemented 2026-09-14, not yet verified on a deployed build
- **Date:** 2026-09-14
- **Deciders:** Jeansy91
- **Supersedes:** —
- **Tags:** icons, Lucide, jellyfin-web, injection, CSS masks

> **Amendment 2027-01-01 - the TV app's glyphs come first.** Where the Glacier
> TV app has a glyph, the web draws that one; Lucide only fills the gaps. The
> glyphs are in `scripts/glacier-icons.json` (path data from the app's
> `GlacierIcons.kt`), and `scripts/lucide-icons.map.json` refers to them as
> `glacier:<name>`. "Lucide for every icon" below no longer holds.

## Context

The reference prototype draws thin stroke icons. Jellyfin 12 shows filled
Material icons, through two unrelated mechanisms (verified against the 12.0.0
client on the test server, 2026-09-13):

- **Classic views** (cards, detail page, player, settings, library toolbar)
  render an empty `.material-icons.<name>` element; `1133.*.css` paints the
  glyph as a codepoint, `.play_arrow:before{content:"\e037"}`. 133 names in use.
- **The modern chrome** (header, menus, drawer, dashboard) renders inline SVGs
  from `@mui/icons-material` (130 shipped). No font reaches them. Each carries
  `data-testid="<PascalName>Icon"`.

Together about 202 distinct icons. The prototype itself covers 44.

A first attempt had Claude Design draw the missing ~131 in the prototype's
style (brief uploaded to the prototype project on 2026-09-13). The user then
decided to use **Lucide for every icon** instead — accepting that Lucide's
round caps differ from the prototype's square ones.

Earlier the same day the user had chosen, for any icon set, a **separate file
served by the plugin with its own switch** over inlining the masks into
`CustomCss` (≈60 KB against 41 KB of `CustomCss` today).

## Decision

1. Jellyfin's icons are replaced with **Lucide** (`lucide-static`, pinned
   1.45.0) by CSS masks: a classic icon's `::before` becomes a 1em box in
   `currentColor` masked by the Lucide SVG; a MUI icon's `<svg>` element is
   masked the same way and its own paths are hidden.
2. The stylesheet is **generated** by `scripts/build_lucide_icons.py` from
   `scripts/lucide-icons.map.json` (Material name → Lucide name) with the SVGs
   inlined as data URIs, and **committed** as
   `Jellyfin.Plugin.Glacier/Web/glacier-icons.css`, so the build needs no
   network.
3. It is **served** anonymously at `/Glacier/icons.css` and **linked** from
   `index.html` by the ADR-0001 middleware as a second tag,
   `<link data-glacier-icons rel="stylesheet" href="../Glacier/icons.css?v=…">`.
4. ~~A setting **`LucideIcons`** (bool, default `true`) switches it.~~ It
   applies only while the theme (`Enabled`) is on. *Amended 2026-10-14: the
   setting is removed, the icons are always on with the theme (ADR-0002).*
5. The Spotlight's own inline icons (chevrons, play) use Lucide's paths.
6. **Ligature icons** - the glyph name as element text, no naming class
   (`#randomItemButton`'s `casino`, Jellyfin Enhanced's `translate` language
   marker) - are addressed by their container through
   `scripts/lucide-icons.context.json`, only where the container identifies
   one icon. Jellyfin Enhanced's `tune` in the account menu sits in a bare
   `MuiListItemIcon` slot and is left as Material: a rule there would restyle
   whatever other text icon shares the slot.

## Rationale

Deciding factor: **one mechanism covers both icon systems** without touching
jellyfin-web's bundles. Masks are the only CSS route to an SVG MUI icon, and
the same rule shape works for the codepoint icons. A committed, generated file
keeps the mapping reviewable (one JSON line per icon) while CI stays offline.
A plugin-served file keeps `CustomCss` small, is cached per release, and can
be switched independently of the theme's block.

## Options Considered

### Masks from a plugin-served stylesheet, injected ✅ chosen

- **Pro:** reaches classic and MUI icons alike; `CustomCss` unchanged in
  size; cacheable; own switch; no CDN at runtime (data URIs, CSP-safe).
- **Con:** depends on the injection middleware (ADR-0001) and on MUI's
  `data-testid`; unmapped icons keep Material's look; not visible in clients
  that do not load `index.html` (native apps).

### Masks inlined into `CustomCss`

- **Rejected because:** triples `CustomCss`, and cannot be switched without
  rewriting the theme block (user choice, 2026-09-13).

### An icon font with Lucide glyphs at Material codepoints

- **Rejected because:** needs a custom-built font, and still cannot reach the
  MUI SVG icons.

### Icons drawn by Claude Design in the prototype's style

- **Rejected because:** the user chose Lucide (2026-09-14); ~131 bespoke
  icons would also need maintenance as Jellyfin adds icons.

## Consequences

**Positive:** a consistent line-icon set across the whole client, including
views the prototype does not cover.

**Negative:** a deliberate deviation from the prototype (round instead of
square caps, Lucide's shapes instead of the prototype's own). `index.html`
now carries two Glacier tags, so the injector's idempotency is keyed per
marker (ADR-0001 amendment). New icons in a Jellyfin release stay Material
until mapped.

**Neutral:** the abandoned attempt's brief and 47 reference icons were deleted
from the prototype project on 2026-09-14. The ~131 icons Claude Design had
already drawn, and its `Glacier Icons.dc.html` overview, remain there unused.

**Follow-on work:**

1. Deploy and verify on the live client: both tags once; classic and MUI
   icons render; sizes and vertical alignment; unmapped icons unaffected;
   switch off removes the link.
2. Map any Material names still seen unstyled on the live client.

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| MUI drops `data-testid` from `createSvgIcon` | low | med — modern icons back to Material | Verified in the 12.0 bundle; recheck after Jellyfin upgrades |
| A mapped Material name is wrong for its context | med | low | One JSON line to fix and re-run the generator |
| Mask box misaligned against the text baseline | med | low | `vertical-align: top` on a 1em box; check live |
| Jellyfin renames an icon | low | low | It falls back to Material; add a map entry |

## Revisit When

- Jellyfin ships its own icon theming.
- Lucide is bumped (regenerate; the version is one constant).
- The prototype adopts its own icon set after all.

## References

- Related: ADR-0001 (injection), ADR-0002 (settings)
- Code: `scripts/build_lucide_icons.py`, `scripts/lucide-icons.map.json`,
  `Web/glacier-icons.css`, `Injection/IconStylesheetTag.cs`,
  `Api/GlacierController.cs`
- Lucide: https://lucide.dev, `lucide-static` 1.45.0 (ISC)
