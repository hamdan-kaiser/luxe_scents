// Converts the source images in assets/images/ into web-ready files in public/.
// Usage:  node scripts/optimize-images.mjs   (re-run after replacing any source image)
import { mkdir, copyFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (f) => path.join(root, 'assets/images', f);
const out = path.join(root, 'public/img');
await mkdir(out, { recursive: true });
await mkdir(path.join(root, 'public/3d'), { recursive: true });

const files = await readdir(path.join(root, 'assets/images'));
const jobs = [];
const webp = (file, width, name, quality = 80) =>
  jobs.push(sharp(src(file)).resize({ width, withoutEnlargement: true })
    .webp({ quality, effort: 5 }).toFile(path.join(out, name)).then(() => console.log('  ', name)));

for (const f of files) {
  const base = f.replace(/\.(png|jpe?g)$/i, '');
  if (f.startsWith('story-')) {          // full-bleed story backgrounds
    webp(f, 2400, `${base}-2400.webp`, 78);
    webp(f, 1200, `${base}-1200.webp`, 78);
  } else if (f.startsWith('product-')) { // editorial / product photos
    webp(f, 1600, `${base}-1600.webp`, 80);
    webp(f, 800, `${base}-800.webp`, 80);
  } else if (f === 'bottle-cutout.png') { // transparent fallback bottle
    webp(f, 1000, 'bottle-cutout-1000.webp', 85);
    webp(f, 600, 'bottle-cutout-600.webp', 85);
  } else if (f === 'logo-gold-transparent.png') {
    webp(f, 347, 'logo-gold.webp', 90);
    jobs.push(copyFile(src(f), path.join(out, 'logo-gold.png')));
  }
}

// Favicons from the logo artwork (black square, gold mark)
for (const s of [32, 180, 512]) {
  jobs.push(sharp(src('logo-on-black.jpg')).resize(s, s).png()
    .toFile(path.join(root, 'public', s === 180 ? 'apple-touch-icon.png' : `favicon-${s}.png`)));
}
// Open Graph image, 1200x630 crop of the hero line-up
jobs.push(sharp(src('product-hero-lineup.png')).resize(1200, 630, { fit: 'cover', position: 'centre' })
  .jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(root, 'public/og-image.jpg')));
// 3D bottle
jobs.push(copyFile(path.join(root, 'assets/3d/luxe-bottle.glb'), path.join(root, 'public/3d/luxe-bottle.glb')));

await Promise.all(jobs);
console.log('\nImages optimised into public/.');
