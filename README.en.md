[Русский](README.md) · English

![Horizon](assets/cover.svg)

# Horizon 1.6.0 for Lampa

Browse a row to preview the selected title, artwork and ratings. Turn Hero off to leave more room for posters.

## Install and update

In **Settings → Extensions → Add plugin**, paste the address below and restart Lampa. Keep the same URL for updates. Remove duplicate entries.

https://danielfadeeev.github.io/lampa/apple.js

## Settings → Horizon

Older builds may show the controls under **Interface**. Lampa saves changes immediately.

| Control | Options |
| --- | --- |
| Enable theme | On by default. Turn it off to restore Lampa while keeping this menu. |
| Top banner (Hero) | On by default. Shows a landscape image or a poster when the image is slow or missing. |
| Performance mode | Auto (default), Standard or Light |
| Palette | Graphite (default) or OLED black |
| Poster size | Compact, Standard (default) or Large |
| Header clock | On by default |
| Top navigation | Off by default. Home, Movies and TV shows on wide screens with native menu entries. |

**Auto** selects Light on webOS, Tizen, older Chromium and devices reporting 2 GB RAM or less. **Light** requests w780 artwork, releases unused buffers and skips next-card prefetch. **Standard** requests w1280 with w780 fallback, caches four frames and can preload one adjacent image after focus settles. The theme uses Lampa's image sources. No runtime dependencies or analytics.

## Google TV Streamer

![Home with Hero](assets/screenshots/home-hero.png)

![OLED without Hero](assets/screenshots/home-oled.png)

![Movie details](assets/screenshots/full-card.png)

![Settings](assets/screenshots/settings.png)

![Top navigation](assets/screenshots/top-nav.png)

## Development

`npm ci` → `npm run build` → `npm test` → `node tests/layout.cjs` (Chrome)

[Changelog](CHANGELOG.md) · [MIT](LICENSE) · [DanielFadeeev](https://github.com/DanielFadeeev)
