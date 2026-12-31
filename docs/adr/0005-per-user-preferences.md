# ADR-0005 · Per-user preferences: Glacier as a theme, own accent, Favourites pill

- **Status:** Accepted
- **Date:** 2026-09-18
- **Deciders:** Jeansy91
- **Supersedes:** — (amends ADR-0002, which made every setting server-wide)
- **Tags:** configuration, accents, display settings

## Context

The user asked for three things on jellyfin-web's display settings page
(`#/mypreferencesdisplay`):

1. **Glacier offered and selected as the theme.** Choosing another theme ticks
   Jellyfin's own "disable the server's custom CSS" box; unticking the box
   chooses Glacier again.
2. **An accent per user** that overrides the server's `Accent`.
3. **A choice that hides the "Favoriten" pill** in the header's navigation.

Verified against `release-12.z` and the live 12.1 client:

- The page is React (`apps/modern/routes/user/display`), a MUI form whose
  state lives in `useDisplaySettingForm`. It only loads with `?userId=` in the
  hash. Its theme list comes from the web config (`useThemes`); `theme` and
  `disableCustomCss` are local `userSettings` (per browser), saved on
  "Speichern". A value that is not a real theme id is dropped by MUI's Select.
- Glacier is not a Jellyfin theme: it is the server's custom CSS
  (`BrandingOptions.CustomCss`) over the `dark` theme
  (`FALLBACK_THEME_ID`). With the box ticked, no Glacier CSS is on the page.
- `GET/POST /DisplayPreferences/{id}` keeps a separate record per
  (user, id, client), custom prefs included — an id of our own is a record
  jellyfin-web never reads or writes. The update resets every field the
  request omits, so a write has to send the whole record back.
- The Favourites pill is `a[href="#/home?tab=1"]` in the AppBar.

## Decision

1. **Glacier is a virtual theme: "server CSS on" is the whole state.** A fifth
   injected script, `Web/glacier-preferences.js` (`PreferencesScriptTag`,
   marker `data-glacier-preferences`, `/Glacier/preferences.js`), follows
   `Enabled` like the details script. It adds a "Glacier" row to the theme
   menu and shows "Glacier" in the select while the box is unticked; choosing
   it unticks the box and sets the theme to `dark`, choosing any real row ticks
   it. React's controls are only driven as a user would drive them (a click on
   the box, the value setter plus `input` on the select's native input), so
   Jellyfin's own save stores everything. Nothing new is stored for this.
2. **Own accent and the Favourites pill are per user, on the server, in
   Jellyfin's display preferences** under id `glacier`, client `emby`
   (`glacierAccent`: accent id or empty for the server's; `glacierHideFavorites`:
   `"true"`/`"false"`), read-modify-written as that user. The two controls are
   clones of the page's own MUI controls (same classes, so `glacier.css`
   styles them alike), inserted after the custom-CSS box and saved on the same
   submit. The accent control is shown only while Glacier is the theme.
3. **The accents travel in the tag**: `data-server-accent` and `data-accents`
   (JSON: id, both channels, en/de name), built by `AccentDefinitions` from the
   accent files and the config page's string table, so there is one source for
   each. An override is `html:root:root { --glacier-accent-channel; …-deep-… }`,
   which outranks the accent file's `html:root` wherever React mounts the
   custom CSS. The last applied choice is cached in `localStorage` per user and
   applied at script start; the login screen falls back to the server's.

## Consequences

- No new plugin storage, endpoint or permission: Jellyfin authorises the
  display-preferences calls. An admin editing another user's display page
  (`?userId=`) edits that user's Glacier choices too, as Jellyfin does for its
  own fields.
- Theme and custom-CSS box stay per browser (Jellyfin's decision); accent and
  pill follow the user across browsers.
- Hiding the pill applies with any theme, since it is the script's own rule.
- The page's controls are driven through React internals (value tracker
  bypass, MUI's autofill path) and cloned markup. A jellyfin-web release that
  restructures the page can break the coupling; it then fails visibly (no
  Glacier row), not destructively.

## Alternatives rejected

- **Saving `glacier` as the theme id.** MUI's Select ignores values without a
  row, and jellyfin-web would try to load a `glacier` theme that does not exist.
- **Plugin-side per-user storage plus an endpoint.** More code and an
  authorisation surface of our own for what display preferences already do.
- **The `usersettings` record jellyfin-web uses.** jellyfin-web caches that
  record and writes it back whole, so our keys would be lost on its next save.
- **Duplicating the accent table in the script.** Drifts from the accent files.
