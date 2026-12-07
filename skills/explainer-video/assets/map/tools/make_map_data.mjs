#!/usr/bin/env node
// make_map_data.mjs: turn Natural Earth GeoJSON (public domain, naturalearthdata.com) into the compact data map.js reads.
//   node make_map_data.mjs <folder with the .geojson files> <output folder>   (the output folder is this one, assets/map/)
// It needs, from https://github.com/nvkelso/natural-earth-vector/tree/master/geojson :
//   ne_110m_land  ne_110m_lakes  ne_110m_admin_0_boundary_lines_land
//   ne_50m_land   ne_50m_lakes   ne_50m_admin_0_boundary_lines_land
// and writes map-world.js (the 1:110m set, for wide shots) and map-detail.js (1:50m, for regional shots).
// Each line is one flat array of integers: the first point, then steps, in units of 1/STEP of a degree.
// The bundled files were made from the repository at commit ca96624 (December 2026). Run this only to change the detail or the lake cut-off.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error("usage: node make_map_data.mjs <geojson folder> <output folder>"); process.exit(1); }
const load = n => JSON.parse(readFileSync(join(src, n + ".geojson"), "utf8")).features;
const pack = (pts, step) => { const a = []; let px = 0, py = 0, n = 0;
  for (const [lon, lat] of pts) { const x = Math.round(lon * step), y = Math.round(lat * step); if (n && x === px && y === py) continue; a.push(x - px, y - py); px = x; py = y; n++; }
  return n >= 2 ? a : null; };
const rings = f => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat();
const lines = f => (f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates);
function build(key, res, step, lakeRank, file) {
  const land = load(`ne_${res}_land`).flatMap(rings).map(r => pack(r, step)).filter(r => r && r.length >= 8);
  const lakes = load(`ne_${res}_lakes`).filter(f => (f.properties.scalerank ?? 0) <= lakeRank).flatMap(rings).map(r => pack(r, step)).filter(r => r && r.length >= 8);
  const borders = load(`ne_${res}_admin_0_boundary_lines_land`).flatMap(lines).map(l => pack(l, step)).filter(Boolean);
  const js = `// Natural Earth 1:${res} land, large lakes and land borders (public domain). Made by tools/make_map_data.mjs; do not edit.\n` +
    `(window.MAPDATA = window.MAPDATA || {}).${key} = ${JSON.stringify({ step, land, lakes, borders })};\n`;
  writeFileSync(join(out, file), js);
  const n = a => a.reduce((s, r) => s + r.length / 2, 0);
  console.log(`${file}: ${(js.length / 1024).toFixed(0)} KB, land ${land.length} rings ${n(land)} points, lakes ${lakes.length}, borders ${borders.length} lines ${n(borders)} points`);
}
build("world", "110m", 20, 1, "map-world.js");
build("detail", "50m", 100, 1, "map-detail.js");
