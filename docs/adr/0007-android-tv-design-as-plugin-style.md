# ADR-0007 · The Android TV app's design language is the plugin's style

- **Status:** Accepted (amended 2026-10-14: hover; the prototype retired;
  2026-12-31: the look after app 0.12)
- **Date:** 2026-10-10
- **Deciders:** Jeansy91
- **Supersedes:** — (amends the "look follows the prototype" rule in PROJECT.md)
- **Tags:** design, CSS, settings

## Context

The plugin's look was transcribed from the Claude Design prototype
("Jellyfin Theme Abyss Glacier"). The Glacier Android TV app (`glacier` repo)
uses the same tokens - ground, glass, ink, accent, type, radii - but a more
distinct design language: focus as a frame of light, a tinted current entry
in the navigation, moving backdrops, a glowing page ground, its own player.

On the same day the user asked for that language on the web, first as an
option (`TvLook`, `Theme/options/tv-look.css`, 1.40-1.42), then, after
several rounds of web-specific adjustments, as the plugin's only style.

Adjustments made for the web during those rounds, which are part of the
decision and not the TV app's literal values:

- **Hover is the TV app's focus, plus a frame** (amended 2026-10-14, see
  below). Under the pointer or keyboard focus a control turns solid accent
  with void ink, as the TV app fills a focused control; buttons also gain a
  frame (a void gap, then a 2px accent-light ring, `--glacier-hover-ring`)
  and grow by 5%, rows and tiles fill only. Destructive controls fill with
  `--glacier-danger`, with the frame in red as well. Cards (the frame of
  light), text links, sliders, inputs, avatars, drop zones, rows of data and
  the side navigation (the drawer) keep their own, quieter hover.
- Card frames are a step lighter (accent-light, ring 0.6).
- The card's play button appears translucent and fills with the accent only
  under the pointer itself.
- Only `transform` is animated on cards; frame and shadow switch at once (an
  animated 48px shadow made library grids stutter).
- The Spotlight is darkened less than the TV app's hero. (Superseded
  2026-12-31, see below.)
- The player uses the TV app's sizes at three quarters, with smaller steps
  below 1000px and 600px and a single row of controls.

## Decision

1. **The TV app's design language is the plugin's style.** It is no longer an
   option: `TvLook`, its checkbox and strings, the option file and the
   service's branch are gone. A stored `TvLook` element is ignored by
   `XmlSerializer` on load.
2. **One stylesheet.** The option's rules are folded into `glacier.css` at
   the places they belong, and the rules they only overrode are removed
   (the flat ground, the hover scrim, 6/8px posters, the solid active nav
   entry, accent-deep hover fills, the settings menu's own glow, the OSD
   slider reset). The Spotlight's TV rules (dots with countdown, shade, Ken
   Burns, hover) live in `spotlight.js`'s own stylesheet instead of
   overriding it from `CustomCss`.
3. **The player enhancements always run.** `glacier-details.js` no longer
   checks `--glacier-tv-look`; the title block, clock and segment hatching
   are built whenever the player shows.
4. **Specification order.** Where the TV app's design system covers
   something - cards, buttons, navigation, ground, Spotlight, player,
   loading mark, tabs - it is the reference, with the web adjustments above.
   Everything it does not cover (dialogs, forms, settings, dashboard,
   login, search, ...) still follows the Claude Design prototype.

## Consequences

- One look to maintain and test; no option combinations.
- A user who preferred the prototype's look has no way back short of an
  older release. Accepted - the user's call.
- `GlacierCss_StillCarriesTheReferenceDesignsValues` still pins the shared
  tokens; a new test checks that `glacier.css` reads only tokens it declares
  (`--glacier-hover-ring` and `--glacier-ground` are new).
- A tab updated without a reload may run the previous script against the
  new stylesheet (`CustomCss` refreshes live, scripts do not); the player's
  header keeps its buttons right either way, the title block appears after a
  reload.

## Amendment 2026-10-14 - hover

The first round (2026-10-10) kept every control's fill on hover and showed
only the frame: a fill change had read as pressed on a desktop. Four days
later the glass buttons on the detail page, the card's small circles and
the Spotlight's "Mehr Info" were filled with the accent under the pointer
one by one, and the user then asked for that everywhere, the player
included: no glass wash, no translucent tint - solid accent with void ink.
MUI's own hover (a primary tint at 8 %) is replaced for every clickable MUI
control without a rule of its own. Content rows keep a quiet hover, as the
TV app's track and episode rows do.

## Amendment 2026-10-14 - the prototype retired

The user's call: the Claude Design prototype is outdated and no longer a
reference. The Glacier Android TV app's design language is the guideline for
everything. The web client is more extensive than the TV app (dialogs,
forms, the dashboard, Jellyfin Enhanced, more breakpoints); where the TV app
has no counterpart, the web part is derived from the TV app's components and
tokens, not from the prototype. Values already transcribed from the
prototype stay until a change touches them; nothing is re-transcribed for
its own sake. First applied on the detail page: the video format as the
TV app's FactBadge in the meta line, the audio and subtitle pickers showing
its LanguageFlag and track-sheet pills, the audio languages with its
LanguageFlag, the plot under an uppercase label and credits, tags and links
in a glass card. Taking the TV app as the
guideline does not mean taking over its layout where the web's own reads
better: the detail header kept title and actions on one line, Jellyfin's
picker rows and the full content width (user's calls, 2026-10-15, after a
day with the TV app's stacked header, track chips and a 675px plot).

## Amendment 2026-12-31 - after app 0.12

- Backdrops follow the app: the whole picture, fitted to the height and set
  against the end edge, its start fading out softly. On detail pages it
  scrolls with the page over a solid ground. Right to left mirrors it.
- The Spotlight therefore takes the app's shade in place of the lighter one:
  the picture now sits clear of the darkest part.
- A library's name sits below its tile, as on every other card, no longer
  inside the picture.
- Menus, popovers and action sheets are a dense deep fill, not glass, so the
  artwork behind them does not tint them. Pills on artwork take the app's
  GlassOnImage.
- A detail page shows the backdrop behind the text and the poster beside it,
  without a logo, its content starting right below the header (user's call,
  2027-01-01). A page without a backdrop keeps the list pages' ground.
- The Spotlight is only as tall as its content needs: 490px, its content
  growing up to 1.35 times on windows larger than 1600x900, and 520px on
  narrow screens. A long title costs overview lines, not height.

## Amendment 2027-01-01 - the detail page's content column

The user's call: the poster stays at the start edge, the backdrop lies behind
the text, and there is no logo. The column beside the poster follows the app's
episode page (`EpisodeDetail`, `DetailScreen.kt`) at three quarters. This
replaces the decisions of 2026-10-15 (title and actions on one line,
Jellyfin's picker rows, full content width).

- Desktop and mobile layout, all at the column's start edge: title (48px);
  facts (rating, age rating, dot-separated rest, video badge); tagline and
  plot, 675px wide at most, without a heading; one row of actions, a divider
  and the version, audio and subtitle chips; credits, tags and links as plain
  rows without a box; Jellyfin's lists.
- With a position to resume from, play reads "Resume · {n} min left" (films
  and episodes) and Jellyfin's replay button is a "From start" pill.
- The chips are Jellyfin's selects with their menus; their labels are kept
  for screen readers. On hover and focus they fill with the accent, as the
  app's chips do.
- The action row wraps where it does not fit, on phones too (it scrolled
  sideways there since 2026-09-30).
- The shade over the backdrop is stronger than the app's where the column
  lies, so that mist type holds over a bright picture; chips take the app's
  GlassOnImage, as the buttons do. At 860px and below the picture fades out
  behind the poster.
- Only a page that is showing a backdrop lies on void, with the header's
  scrim; CSS reads that from Jellyfin's backdrop layers.
- `.layout-tv` keeps Jellyfin's arrangement and picker rows.
