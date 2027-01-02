<p align="center">
  <br>
  <img src="docs/badges/wordmark.svg" height="84" alt="Glacier">
  <br>
  <br>
</p>

<h3 align="center">Jellyfin Web, in a new light.</h3>

<p align="center">
  Glacier for Jellyfin is a server plugin that brings the look of the<br>
  Glacier TV app to the browser. Dark glass, one accent colour,<br>
  and your films up front.
</p>

<p align="center">
  <a href="#installation"><img src="docs/badges/install.svg" height="56" alt="Add to Jellyfin as a plugin repository"></a>
  <a href="https://github.com/Glacier-Jellyfin/glacier-androidtv"><img src="docs/badges/app.svg" height="56" alt="Glacier for TV, the app it comes from"></a>
</p>

<p align="center">
  <a href="#installation">Installation</a> ·
  <a href="#settings">Settings</a> ·
  <a href="https://github.com/Glacier-Jellyfin/glacier-plugin/releases">Releases</a> ·
  <a href="https://github.com/Glacier-Jellyfin/glacier-plugin/issues">Report a bug</a>
</p>

<p align="center">
  <a href="https://github.com/Glacier-Jellyfin/glacier-plugin/releases/latest"><img src="https://img.shields.io/github/v/release/Glacier-Jellyfin/glacier-plugin?sort=semver&amp;style=flat&amp;label=release" alt="Latest release"></a>
  <a href="https://github.com/Glacier-Jellyfin/glacier-plugin/releases"><img src="https://img.shields.io/github/downloads/Glacier-Jellyfin/glacier-plugin/total?style=flat&amp;label=downloads" alt="Total downloads"></a>
  <a href="https://github.com/Glacier-Jellyfin/glacier-plugin/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Glacier-Jellyfin/glacier-plugin/ci.yml?branch=main&amp;style=flat&amp;label=CI" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Glacier-Jellyfin/glacier-plugin?style=flat" alt="License"></a>
</p>

<p align="center">
  <img src="docs/screenshots/home.jpg" width="800" alt="The home page with the Spotlight and the Continue watching row">
</p>

## What changes

<p align="center">
  <img src="docs/screenshots/tracks.jpg" width="49%" alt="A film's page with the open audio list and a flag for each language">
  <img src="docs/screenshots/player.jpg" width="49%" alt="The player with title, clock and round glass buttons">
</p>

**A Spotlight on the home page.** It opens with what you are watching and what
is new, in one large picture. Play, open the details or mark a favourite from
there. You choose what it shows and how fast it moves on.

**Pages that show the film.** The picture sits behind the text. Version,
audio and subtitles are a click away, and every language shows its flag.

**A player like the app's.** The title, the clock and skippable parts are on
the screen. The playback info is a card with tabs instead of a wall of text.

**The dashboard too.** Settings, dialogs, the metadata manager and the login
page all look the same. So do the settings of
[Jellyfin Enhanced](https://github.com/n00bcodr/Jellyfin-Enhanced), if you use
it.

<p align="center">
  <img src="docs/screenshots/library.jpg" width="49%" alt="The film library as a wall of posters">
  <img src="docs/screenshots/login.jpg" width="49%" alt="The login page with a picture on the left and the profiles on the right">
</p>

## Nine accents

<p align="center">
  <img src="docs/badges/accents.svg" width="880" alt="The accents Crevasse, Alpenglow, Dawn, Midnight sun, Aurora, Blue ice, Polar night, Twilight and Firn">
</p>

You set one for the server. Everyone can pick their own in their display
settings, and it follows them to every browser.

## On the phone

<p align="center">
  <img src="docs/screenshots/phone-home.jpg" width="24%" alt="The home page on a phone">
  <img src="docs/screenshots/phone-detail.jpg" width="24%" alt="A film's page on a phone">
  <img src="docs/screenshots/phone-album.jpg" width="24%" alt="An album on a phone">
</p>

The same look in the phone's browser. Apps that bring their own interface, such
as the ones for TVs, stay as they are.

## Requirements

Jellyfin server 12.0 or newer.

## Installation

1. In Jellyfin, open **Dashboard › Plugins › Manage repositories** and add a
   new repository with this address:

   ```
   https://raw.githubusercontent.com/Glacier-Jellyfin/glacier-plugin/main/manifest.json
   ```

2. Go back to **Plugins** and install **Glacier**.
3. Restart the server and reload the page in your browser.

The theme is on right away. Your own CSS under Branding stays untouched.

> [!IMPORTANT]
> Do you have an older version, 1.51 or lower? Uninstall it first and remove
> its repository. The version numbers started over at 1.0.0, and Jellyfin does
> not offer a lower number as an update. Your settings are kept.

## Settings

<p align="center">
  <img src="docs/screenshots/settings.jpg" width="800" alt="Glacier's settings in the dashboard">
</p>

The settings are on the **Glacier** page in the dashboard and apply to the
whole server.

| Setting | Default | What it does |
|---|---|---|
| Enable Glacier theme | on | Applies or removes the theme. |
| Accent | Crevasse | One of the nine accents above. |
| Keep the Jellyfin logo | off | Shows Jellyfin's icon in the header instead of Glacier's mark. |
| Login picture | empty | An `http(s)` address or a path on your server. Empty keeps Glacier's picture. |
| Style the dashboard | on | Styles the admin dashboard and metadata manager too. Add `?glacier=off` to the address to switch it off in one browser tab. |
| Show the Spotlight | on | The large picture on the home page. Works without the theme too. |
| Spotlight titles | Continue watching, Recently added | Any of: Continue watching, Recently added, New releases, Favourites, Random. |
| Number of titles | 5 | 1 to 10. |
| Seconds per title | 8 | 3 to 30, or 0 to change titles only by hand. |
| Days a release counts as new | 30 | 1 to 365, or 0 for no limit. |
| Include movies / series | on | Which kinds the Spotlight shows. |
| Hide watched titles | on | Does not apply to Continue watching. |

Each user can also pick their own accent and hide the Favourites entry in their
display settings.

<details>
<summary><b>Disabling and uninstalling</b></summary>

Switch **Enable Glacier theme** off and save **before** you uninstall. This
removes Glacier's part of the custom CSS and keeps yours.

Uninstalling alone leaves that part behind. You can then delete it by hand under
**Dashboard › Branding**, from `/* >>> Glacier Theme` to
`/* <<< Glacier Theme <<< */`, both lines included.

</details>

<details>
<summary><b>Fonts</b></summary>

The theme uses Google Sans. The browser loads it from Google Fonts
(`fonts.gstatic.com`). The server does not ship it.

</details>

## Building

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

## Support

Glacier is built in spare time and stays free. A
[star on GitHub](https://github.com/Glacier-Jellyfin/glacier-plugin) takes one
click and helps other Jellyfin fans find Glacier. If it makes your evenings a
little better, a coffee on Ko-fi keeps it going.

<a href="https://ko-fi.com/jeansy91"><img src="docs/badges/kofi.svg" height="56" alt="Buy me a coffee on Ko-fi"></a>

## License

Glacier is licensed under the [GNU General Public License v3.0 or later](LICENSE).
Third-party parts keep their own licences, listed in [REUSE.toml](REUSE.toml)
with the texts in [LICENSES/](LICENSES/):

- Icons: the Glacier TV app's glyphs, and [Lucide](https://lucide.dev) (ISC,
  some derived from Feather, MIT) where it has none
- Language flags from [flag-icons](https://github.com/lipis/flag-icons) (MIT)
- Login picture by Rick Waalders on
  [Unsplash](https://unsplash.com/photos/3HlgJNdnD7I) (Unsplash License)

The pictures on this page show the made-up library of
[glacier-demo](https://github.com/Glacier-Jellyfin/glacier-demo).

Glacier is an independent project and is not affiliated with the Jellyfin project.
