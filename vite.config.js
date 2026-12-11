import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// content/products.json is the single source of truth for products.
// It is served at /content/products.json in dev and copied into dist/ on build,
// so the live site reads it at runtime (edit it, rebuild or edit dist/content/products.json).
const productsFile = fileURLToPath(new URL('./content/products.json', import.meta.url));

const contentJson = () => ({
  name: 'luxe-content-json',
  configureServer(server) {
    server.watcher.add(productsFile);
    server.watcher.on('change', (f) => {
      if (f.replace(/\\/g, '/') === productsFile.replace(/\\/g, '/')) server.ws.send({ type: 'full-reload' });
    });
    server.middlewares.use('/content/products.json', (_req, res) => {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.end(readFileSync(productsFile));
    });
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'content/products.json', source: readFileSync(productsFile) });
  },
});

export default defineConfig({
  base: './',
  plugins: [contentJson()],
  build: { target: 'es2020', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
  server: { host: true },
});
