# ADR-0006 · Glacier on the admin dashboard and the metadata manager

- **Status:** Accepted
- **Date:** 2026-09-18
- **Deciders:** Jeansy91
- **Supersedes:** — (extends ADR-0001's injection with a sixth tag)
- **Tags:** injection, dashboard, custom CSS

## Context

The user asked for the metadata manager and Jellyfin's admin settings to be
drawn in Glacier.

Verified against `release-12.z` and the live 12.1 client:

- The dashboard app (`apps/dashboard/routes/routes.tsx`, `DASHBOARD_APP_PATHS`:
  `#/dashboard/*`, `#/metadata`, `#/configurationpage`) renders **no**
  `BrandingOptions.CustomCss`. Only the home and library layouts mount
  `components/CustomCss.tsx`. Measured: 0 Glacier styles and Jellyfin blue
  `#00a4dc` on every dashboard route. The metadata manager is a legacy page
  (`edititemmetadata`) inside the same layout.
- Jellyfin leaves it out on purpose. A broken theme there would lock an admin
  out of the page that fixes it, and Glacier's own config page lives there.
- Glacier's injected tags (ADR-0001) do reach the dashboard. `index.html` is
  one shell, which is why the Lucide icons already showed there.
- `/Branding/Css` is anonymous and returns the whole field, with Glacier's
  block between `CssBlockMerger`'s markers.
- `CustomCss.tsx` skips the field when `userSettings.disableCustomCss()` is
  set. That is the local key `<userId>-disableCustomCss`, and ADR-0005 makes
  it mean "this user chose a theme other than Glacier".
- Nearly every dashboard page is React/MUI. Its tables are Material React
  Table, which paints its own `rgb(32,32,32)` outside the `--jf-*` palette,
  with `!important` on rows.
- The reference design has no dashboard or metadata manager screen.

## Decision

1. **A sixth injected script mounts Glacier's block, and only that, on
   dashboard routes.** `Web/glacier-dashboard.js` is served by
   `DashboardScriptTag` (marker `data-glacier-dashboard`) at
   `/Glacier/dashboard.js`. It is behind the new `DashboardTheme` setting
   (default on, per the user's call) and follows `Enabled`. It fetches
   `/Branding/Css` when it enters the dashboard and cuts out the block. It
   appends that block as `<style id="glacier-dashboard-css">` to `<body>`,
   where `CustomCss.tsx` would put it, and marks `<html>` with
   `glacier-dashboard`. It removes both when it leaves. The admin's own CSS
   and other plugins' blocks stay out, as Jellyfin intends.
2. **It stays out when:**
   - the user disabled the server's CSS. This is the same local key
     `CustomCss.tsx` reads.
   - the address carries `glacier=off`. This escape hatch holds for the
     browser tab (`sessionStorage`) until an address carries `glacier=on`.
   - the config page is saved with the option or the theme off.
3. **The config page talks to it by event, not by rewriting.** After a save,
   `glacierConfig.js` sends `glacier-branding-changed` with the new field and
   `dashboard: Enabled && DashboardTheme`. Its own 90 s rewrite of React's
   `<style>` elements now skips the dashboard sheet. Otherwise it would have
   put the whole field there.
4. **Look: derived, not designed** (user's call). Every rule is scoped by
   `html.glacier-dashboard` and carries an existing Glacier part over:
   - Papers take the settings card.
   - Tables sit in that card (user's call). Column heads are the metadata
     editor's section labels, and rows are separated by hairlines.
   - Status chips take the accent-tinted square in their own colour.
   - Filter chips take the pill, with the accent when chosen.
   - Picture-less users and devices take the login avatars' gradient.
   - The metadata manager's tree takes the drawer (user's call): glass
     sidebar, with the drawer's accent wash, ink and edge on the chosen row.
     Its editor header takes the form dialog's header, with an accent save
     pill.
   - Jellyfin's `!important` rules (MRT rows, jstree states,
     `.button-accent-flat`) are matched, not fought.

## Consequences

- An admin gets Glacier where Jellyfin chose not to render custom CSS. A
  broken block can now break the dashboard. Mitigation: the escape hatch, the
  setting, and fail-open loading (any fetch error leaves Jellyfin's look).
- One fetch of the field (~270 KB on the test server) per entry into the
  dashboard. Within it, the sheet is appended once and never moved, because
  moving a `<style>` re-parses it.
- Switching the option on takes effect on the next page load, as with the
  other injected features. Switching it off takes effect at once, through
  the event.
- The user's `dashboardTheme` setting (a separate MUI theme for the dashboard)
  is drawn over by the bridge, just as `theme` is in the client.
- The per-user accent (ADR-0005) applies here too. Its `html:root:root`
  outranks the block regardless of order.

## Alternatives rejected

- **Mounting the whole `CustomCss`.** This drops Jellyfin's protection
  against the admin's or another plugin's CSS breaking the dashboard.
- **A plugin-served `dashboard.css` assembled in C#.** This is a second
  assembly path for the same block, and it could drift from what the client
  shows.
- **Detecting React's mounted sheet instead of the route.** This is timing
  dependent, and the route list is jellyfin-web's own (`DASHBOARD_APP_PATHS`,
  pinned by a test).
