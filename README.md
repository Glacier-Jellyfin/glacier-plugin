# Glacier for Jellyfin

A server plugin that brings the look of Glacier (dark glass, one accent
colour) to the Jellyfin web client. It applies itself through the server's
custom CSS (Dashboard › Branding) and leaves the CSS you already have alone.

The look follows the
[Glacier app for Android TV](https://github.com/Glacier-Jellyfin/glacier-androidtv).
The two are separate: this plugin styles the web client only, and clients that
bring their own interface are not affected.

Glacier is an independent project and is not affiliated with the Jellyfin
project.

## Requirements

Jellyfin server 12.0 or newer.

## Installation

1. In the Jellyfin dashboard, open the plugin repositories and add
   `https://raw.githubusercontent.com/Glacier-Jellyfin/glacier-plugin/main/manifest.json`
2. Install **Glacier** from the plugin catalogue.
3. Restart the server and reload the web client.

## Settings

The settings are on the **Glacier** page in the dashboard and apply to the
whole server.

| Setting | Default | What it does |
|---|---|---|
| Enable Glacier theme | on | Applies or removes the theme. |
| Accent | Crevasse | Crevasse, Alpenglow, Dawn, Midnight sun, Aurora, Blue ice, Polar night, Twilight or Firn. |
| Keep the Jellyfin logo | off | Shows Jellyfin's icon in the header instead of Glacier's mark. |
| Login picture | empty | An `http(s)` address or a path on your server. Empty keeps Glacier's picture. |
| Style the dashboard | on | Styles the admin dashboard and metadata manager too. Add `?glacier=off` to the address to switch it off in one browser tab. |
| Show the Spotlight | on | A banner on the home screen that cycles through titles. Has its own switch, independent of the theme. |
| Spotlight titles | Continue watching, Recently added | Any of: Continue watching, Recently added, New releases, Favourites, Random. |
| Number of titles | 5 | 1 to 10. |
| Seconds per title | 8 | 3 to 30, or 0 to change titles only by hand. |
| Days a release counts as new | 30 | 1 to 365, or 0 for no limit. |
| Include movies / series | on | Which kinds the Spotlight shows. |
| Hide watched titles | on | Does not apply to Continue watching. |

Each user can also pick their own accent and hide the Favourites pill in their
display preferences.

## Fonts

The theme uses Google Sans. The browser loads it from Google Fonts
(`fonts.gstatic.com`); the server does not ship it.

## Disabling and uninstalling

Glacier writes one marked block into the custom CSS, between
`/* >>> Glacier Theme >>> */` and `/* <<< Glacier Theme <<< */`. Switching
**Enable Glacier theme** off and saving removes exactly that block; your own
CSS stays.

Uninstalling the plugin does not remove the block by itself. Switch the theme
off and save **before** you uninstall. If the block is left over, delete it,
markers included, under Dashboard › Branding.

## Building and testing

Requires the .NET 10 SDK.

```sh
dotnet build -c Release
dotnet test -c Release
```

To build the release zip (needs Python 3 with PyYAML):

```sh
dotnet publish Jellyfin.Plugin.Glacier/Jellyfin.Plugin.Glacier.csproj -c Release -o artifacts/publish
python scripts/package_release.py --publish-dir artifacts/publish --output-dir artifacts/release
```

See [PROJECT.md](PROJECT.md) and [docs/adr](docs/adr) for how the plugin works.

## License and credits

Glacier is licensed under the [GNU General Public License v3.0 or later](LICENSE).
Third-party parts keep their own licences, listed in [REUSE.toml](REUSE.toml)
with the texts in [LICENSES/](LICENSES/):

- Icons: the Glacier TV app's glyphs, and [Lucide](https://lucide.dev) (ISC;
  some derived from Feather, MIT) where it has none
- Language flags from [flag-icons](https://github.com/lipis/flag-icons) (MIT)
- Login picture by Rick Waalders on
  [Unsplash](https://unsplash.com/photos/3HlgJNdnD7I) (Unsplash License)
