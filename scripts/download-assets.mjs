// Downloads every image in assets/manifest.json into assets/images/.
// Usage (Node 18+):  node scripts/download-assets.mjs
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(await readFile(path.join(root, 'assets/manifest.json'), 'utf8'));
const outDir = path.join(root, 'assets/images');
await mkdir(outDir, { recursive: true });

let ok = 0, failed = 0;
for (const { file, url } of manifest.images) {
  const dest = path.join(outDir, file);
  try { await access(dest); console.log('exists  ', file); ok++; continue; } catch {}
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await writeFile(dest, Buffer.from(await res.arrayBuffer()));
    console.log('saved   ', file); ok++;
  } catch (e) {
    console.error('FAILED  ', file, '-', e.message); failed++;
  }
}
console.log(`\n${ok} ready, ${failed} failed.`);
if (failed) process.exitCode = 1;
