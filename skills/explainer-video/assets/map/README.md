# The map layer

`map.js` draws the world on one canvas for a film whose story moves across it: `references/stage.md`, "A map".
`node <skill>/scripts/new_film.mjs <project> --map` copies this folder (without `tools/`) to the project's `video/map/`.

- `map.js`: the projection (Equal Earth), the camera, routes, pins and names. Its header lists the whole API.
- `map-world.js` (52 KB) and `map-detail.js` (520 KB): land, large lakes and land borders from Natural Earth at
  1:110m and 1:50m. Natural Earth is in the public domain (naturalearthdata.com/about/terms-of-use); no credit is
  required. Made from github.com/nvkelso/natural-earth-vector at commit ca96624.
- `tools/make_map_data.mjs`: rebuilds the two data files from Natural Earth's GeoJSON. Needed only to change the
  detail or the lake cut-off; it downloads nothing itself.
