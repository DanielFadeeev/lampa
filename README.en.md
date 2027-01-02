<div align="center">

<a href="README.md">Русский</a> · <b>English</b>

<img src="assets/cover.svg" width="100%" alt="Horizon">

A fast, minimal Lampa theme for Smart TVs.<br>Designed to stay responsive even on low-memory devices.

<a href="https://github.com/DanielFadeeev/lampa/tree/v1.7.3"><img alt="v1.7.3" src="https://img.shields.io/badge/v1.7.3-354762?style=flat-square"></a>
<img alt="ES5 · 0 deps" src="https://img.shields.io/badge/ES5_·_0_deps-263448?style=flat-square">
<img alt="webOS · Tizen · Android TV" src="https://img.shields.io/badge/webOS_·_Tizen_·_Android_TV-263448?style=flat-square">
<a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/MIT_License-354762?style=flat-square"></a>

</div>

## Installation

```text
https://danielfadeeev.github.io/lampa/apple.js
```

1. Copy the URL using the button in the top right of the block.
2. In Lampa, open **Settings → Extensions → Add plugin** and paste the URL.
3. Save and restart Lampa.

## Features

- One ES5 file with no runtime dependencies. Posters stay the same size on focus, and Back returns directly to the catalog.
- Auto selects Light on LG webOS, Samsung Tizen and devices reporting 2 GB of RAM or less.
- 12 settings in Russian, English, Ukrainian and Belarusian.

## Built-in features

- **Home.** Hero shows artwork and local watch progress from Lampa, including the season and episode when available and minutes left when duration is known. Posters use a thin progress bar without truncated labels.
- **Movie details.** Ratings sit in an aligned row. The finish time assumes you start the full movie now. Torrent lists emphasize bitrate and file size.
- **Display and menus.** Choose Graphite or OLED black, dim backdrops at night, and customize the header clock, top navigation and sidebar. Optional Shots hiding defers to No Shots when active.

### Extended ratings

The **~** average uses available scores from selected sources on a 10-point scale. There are eight distinct sources.

- **No key required** for TMDB, IMDb, Kinopoisk (KP) and CUB when present in the card.
- A [free OMDb key](https://www.omdbapi.com/apikey.aspx) adds Rotten Tomatoes and Metacritic.
- A [free MDBList key](https://mdblist.com/preferences) adds the same two scores plus Letterboxd and Trakt.

In **Rating sources and keys**, paste a key or a link containing `apikey=`. Lampa stores the key. Horizon sends it directly to the matching provider with the title ID. Confirm an empty field to remove it. Horizon defers to `avgrating.js` and other recognized ratings plugins. Individual third-party badges stay visible. Settings indicate when another plugin manages ratings or Shots.

## Gallery

<div align="center">
  <img src="assets/screenshots/home-hero.png" width="100%" alt="Graphite · Hero with progress and time left · Google TV Streamer · 1920×1080">
  <br><sub>Graphite · Hero with progress and time left · Google TV Streamer · 1920×1080</sub>
</div>

<table>
  <tr>
    <td width="50%" align="center"><img src="assets/screenshots/home-oled.png" alt="OLED black · Hero on"><br><sub>OLED black · Hero on</sub></td>
    <td width="50%" align="center"><img src="assets/screenshots/full-card.png" alt="Ratings and movie finish time"><br><sub>Ratings and movie finish time</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="assets/screenshots/settings.png" alt="First six settings over Home"><br><sub>First six settings over Home</sub></td>
    <td width="50%" align="center"><img src="assets/screenshots/top-nav.png" alt="Top navigation · Home selected"><br><sub>Top navigation · Home selected</sub></td>
  </tr>
</table>

## Settings → Horizon

| Control | Options |
| --- | --- |
| Top banner (Hero) | On. Uses an available poster if artwork is missing or fails to load. |
| Performance mode | Auto (default) · Standard · Light |
| Enable theme | On by default. Turn it off to restore Lampa while keeping this menu. |
| Palette | Graphite (default) or OLED black |
| Poster size | Compact, Standard (default) or Large |
| Header clock | On by default |
| Top navigation | Off by default. Home, Movies and TV shows on wide screens with native menu entries. |
| Hide Shots | Off by default. Defers to No Shots when active. |
| Extended ratings | Off by default |
| Rating sources and keys | Choose scores and configure OMDb or MDBList |
| Sidebar | Hide sections, including supported plugin entries, their top shortcuts and orphan dividers. Home and Settings stay available. |
| Dim backdrops | Darken Hero and movie artwork. Off by default. |

### Performance

- **Auto** picks a profile based on platform, browser version and reported hardware.
- **Standard** requests w1280 with w780 fallback, caches up to six frames and preloads two ahead and one behind.
- **Light** uses w780 without a frame cache or adjacent image prefetch.

---

[Changelog](CHANGELOG.md) · [MIT](LICENSE) · [Lampa Club](store/listing.md)
