<div align="center">

<a href="README.md">Русский</a> · <b>English</b>

<img src="assets/cover.svg" width="100%" alt="Horizon">

A fast, minimal Lampa theme for Smart TVs.<br>Designed to stay responsive even on low-memory devices.

<a href="https://github.com/DanielFadeeev/lampa/tree/v1.7.1"><img alt="v1.7.1" src="https://img.shields.io/badge/v1.7.1-354762?style=flat-square"></a>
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

- Strict ES5 with zero runtime dependencies. No `backdrop-filter`, card shadows or focus `scale()`.
- Light mode activates automatically on LG webOS, Samsung Tizen and TVs with ≤2 GB of RAM. `resetBitmap` releases unused buffers.
- Posters and Hero artwork fade in smoothly. **Back** immediately reveals the catalog.
- 12 settings in Russian, English, Ukrainian and Belarusian.
- Hero shows local watch progress and time left. Movie details show the finish time. Posters show a thin progress bar without labels, and torrent lists highlight bitrate and size.

## Built-in features

Horizon includes the details layout, Hero banner, OLED theme, header clock, top navigation and optional Shots hiding. Disable overlapping UI plugins such as Cardify to avoid conflicting styles.

Extended ratings average the selected scores on a 10-point scale. Native scores need no key. Optional keys are stored in Lampa and sent directly to their respective providers with the title ID. Clear a key by submitting an empty field. Horizon defers to avgrating.js.

- [Free OMDB key](https://www.omdbapi.com/apikey.aspx) for Rotten Tomatoes and Metacritic. Enter just the key.
- [Free MDBList key](https://mdblist.com/preferences) also covers Letterboxd and Trakt. Enter just the key.

## Gallery

<div align="center">
  <img src="assets/screenshots/home-hero.png" width="100%" alt="Horizon Hero">
  <br><sub>Home with Hero · Google TV Streamer</sub>
</div>

<table>
  <tr>
    <td width="50%" align="center"><img src="assets/screenshots/home-oled.png" alt="OLED without Hero"><br><sub>OLED without Hero</sub></td>
    <td width="50%" align="center"><img src="assets/screenshots/full-card.png" alt="Movie details"><br><sub>Movie details</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="assets/screenshots/settings.png" alt="Theme settings"><br><sub>Theme settings</sub></td>
    <td width="50%" align="center"><img src="assets/screenshots/top-nav.png" alt="Top navigation"><br><sub>Top navigation</sub></td>
  </tr>
</table>

## Settings → Horizon

| Control | Options |
| --- | --- |
| Enable theme | On by default. Turn it off to restore Lampa while keeping this menu. |
| Top banner (Hero) | On by default. Shows a landscape image or a poster when the image is slow or missing. |
| Performance mode | Auto (default) · Standard · Light |
| Palette | Graphite (default) or OLED black |
| Poster size | Compact, Standard (default) or Large |
| Header clock | On by default |
| Top navigation | Off by default. Home, Movies and TV shows on wide screens with native menu entries. |
| Extended ratings | Off by default |
| Sidebar | Hide sections and their top shortcuts. Home and Settings stay available. |
| Dim backdrops | Darken Hero and movie artwork. Off by default. |
| Rating sources and keys | Choose scores and configure OMDb or MDBList |
| Hide Shots | Off by default. Defers to No Shots when active. |

### Performance

- **Auto** picks a profile based on platform, browser version and reported hardware.
- **Standard** requests w1280 with w780 fallback, caches up to six frames and preloads two ahead and one behind.
- **Light** uses w780 without a frame cache or adjacent image prefetch.

---

[Changelog](CHANGELOG.md) · [MIT](LICENSE) · [Lampa Club](store/listing.md)
