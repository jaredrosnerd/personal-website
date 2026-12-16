// Pre-draws the travel map so visitors' browsers don't have to.
//
//   cd scripts && npm install && npm run map
//
// You only need this if you change the map itself (projection, size, small-country dots).
// Adding countries, stories or photos is done in travel.html (visitedPlaces) and needs no rebuild.
//
// It does two things:
//  1. Projects the world-atlas countries and us-atlas states with the same d3 settings the
//     page used to run in the browser, and writes the SVG into travel.html's <template id="map-template">.
//  2. Bundles d3-zoom (pan/zoom, unchanged behavior) into assets/d3-zoom.min.js.
import { geoMercator, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, '..');
const world = JSON.parse(fs.readFileSync(require.resolve('world-atlas/countries-110m.json')));
const states = JSON.parse(fs.readFileSync(require.resolve('us-atlas/states-10m.json')));

const width = 960, height = 530;
const projection = geoMercator().center([0, 20]).scale(150).translate([width / 2, height / 2]);
// 1 decimal place is ~0.07 screen pixels at normal size and well under a pixel at 8x zoom.
const draw = geoPath(projection).digits(1);
const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// geoPath writes absolute "M x,y L x,y ... Z" commands. Rewrite them losslessly in SVG's compact
// relative form, skipping points that round to the same spot. Same shapes, about half the bytes.
// Works in whole tenths so the relative steps add up to exactly the same rounded points.
const num = t => (t < 0 ? '-' : '') + (Math.abs(t) / 10).toString().replace(/^0\./, '.');
const pair = (a, b) => num(a) + (b < 0 ? '' : ' ') + num(b);
function compact(d) {
  let out = '', x = 0, y = 0, inLine = false;
  for (const [, cmd, body] of d.matchAll(/([MLZ])([^MLZ]*)/g)) {
    if (cmd === 'Z') { out += 'z'; inLine = false; continue; }
    const [px, py] = body.split(',').map(v => Math.round(Number(v) * 10));
    if (cmd === 'M') { out += 'M' + pair(px, py); inLine = false; }
    else if (px !== x || py !== y) {
      const step = pair(px - x, py - y);
      out += inLine ? (step[0] === '-' ? '' : ' ') + step : 'l' + step;
      inLine = true;
    }
    x = px; y = py;
  }
  return out;
}

// Countries too small to see or hover at this scale get a dot (shown only if visited).
const smallCountries = [
  { name: 'Singapore', coords: [103.8198, 1.3521] },
  { name: 'Andorra', coords: [1.5218, 42.5063] },
  { name: 'Monaco', coords: [7.4246, 43.7384] },
  { name: 'Bahrain', coords: [50.5577, 26.0667] },
];

const lines = [];
// data-name is the atlas's own name; travel.html maps it to your names with countryNameMap.
for (const f of feature(world, world.objects.countries).features) {
  const d = draw(f) && compact(draw(f));
  if (d) lines.push(`<path class="country" data-name="${esc(f.properties.name)}" d="${d}"/>`);
}
for (const c of smallCountries) {
  const [x, y] = projection(c.coords).map(v => Math.round(v * 10) / 10);
  lines.push(`<circle class="country-marker" data-name="${esc(c.name)}" cx="${x}" cy="${y}" r="2"/>`);
}
for (const f of feature(states, states.objects.states).features) {
  const d = draw(f) && compact(draw(f));
  if (d) lines.push(`<path class="state" data-name="${esc(f.properties.name)}" d="${d}"/>`);
}
const svg = `<svg id="world-map" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet"><g>\n${lines.join('\n')}\n</g></svg>`;

const file = path.join(root, 'travel.html');
const html = fs.readFileSync(file, 'utf8');
const re = /(<template id="map-template">)[\s\S]*?(<\/template>)/;
if (!re.test(html)) throw new Error('travel.html has no <template id="map-template"></template>');
fs.writeFileSync(file, html.replace(re, (_, open, close) => open + svg + close));
console.log(`travel.html: map is ${Math.round(svg.length / 1024)} KB (${lines.length} shapes)`);

await esbuild.build({
  stdin: { contents: `export { select } from 'd3-selection'; export { zoom } from 'd3-zoom';`, resolveDir: import.meta.dirname },
  bundle: true, minify: true, format: 'iife', globalName: 'd3', legalComments: 'none',
  banner: { js: '// d3-selection + d3-zoom (ISC License, Mike Bostock), bundled by scripts/build-travel-map.mjs' },
  outfile: path.join(root, 'assets/d3-zoom.min.js'),
});
console.log(`assets/d3-zoom.min.js: ${Math.round(fs.statSync(path.join(root, 'assets/d3-zoom.min.js')).size / 1024)} KB`);
