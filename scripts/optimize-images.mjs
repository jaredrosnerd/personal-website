// Makes small WebP copies of the site's photos, sized for how big they are shown.
// Originals are left untouched; pages point at the .webp copies.
//
//   cd scripts && npm install && npm run images
//
// Run it after adding a photo, then reference the .webp file instead of the original.
// Only images that are new or changed since their .webp was made are re-encoded.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const jobs = [
  // Travel map tooltips show photos at most 150px wide: 300px covers 2x screens.
  { dir: 'travel/travel-photos', width: 300, quality: 78 },
  // Book and movie covers are shown about 120-150px wide.
  { dir: 'books/media-photos', width: 320, quality: 82 },
  // Homepage hover popup is at most 300px wide.
  { file: 'oppenheimer.png', width: 600, quality: 80 },
];

const isSource = f => /\.(jpe?g|png)$/i.test(f);
let made = 0, skipped = 0, before = 0, after = 0;
for (const job of jobs) {
  const files = job.file ? [job.file] : fs.readdirSync(path.join(root, job.dir)).filter(isSource).map(f => path.join(job.dir, f));
  for (const rel of files) {
    const src = path.join(root, rel);
    const out = src.replace(/\.(jpe?g|png)$/i, '.webp');
    before += fs.statSync(src).size;
    if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs) { skipped++; after += fs.statSync(out).size; continue; }
    await sharp(src)
      .rotate() // apply the camera's EXIF orientation so sideways phone photos stay upright
      .resize({ width: job.width, withoutEnlargement: true })
      .webp({ quality: job.quality, effort: 6 })
      .toFile(out);
    after += fs.statSync(out).size;
    made++;
    console.log(`${rel} -> ${path.relative(root, out)} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
  }
}
console.log(`\n${made} made, ${skipped} already up to date. ${Math.round(before / 1024)} KB of originals -> ${Math.round(after / 1024)} KB of WebP.`);
