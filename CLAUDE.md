# Notes for editing this site

Plain HTML pages served by Cloudflare Pages. There is no build step, except these:

- **Shared styles**: edit `assets/site.css`, then run `node scripts/inline-css.mjs`. Each page
  has a copy of the shared styles inside it (`<style id="site-css">`), so a first visit doesn't
  wait for a separate stylesheet. `node scripts/inline-css.mjs --check` lists pages that are out of date.
- **New page**: copy the `<head>` of an existing page, add its path to `PAGES` in `sw.js`, and add
  a `Cache-Control` rule for it in `_headers` like the other pages.
- **Travel map shapes**: drawn ahead of time by `scripts/build-travel-map.mjs` (`cd scripts && npm install && npm run map`).
  Visited places, stories and photos are in `travel.html` (`visitedPlaces`) and need no rebuild.
  Zoom and pan are a small copy of d3-zoom's behavior at the end of `travel.html`.
- **Photos**: `scripts/optimize-images.mjs` makes the WebP versions the pages use.

`sw.js` keeps a copy of each page in visitors' browsers. After an update, someone who has been here
before may see the old version of the first page they open; every click after that, or a refresh,
shows the new one. Pages must never reload by themselves. Its header explains how to switch it off.
