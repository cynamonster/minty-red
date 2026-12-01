import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Dev-only middleware serving /local-relic-assets/* directly from .relic-assets-staging/
 * so local Vite dev works cleanly against staged R2 WebP assets.
 */
function localRelicAssetsPlugin() {
  const stagingRoot = path.resolve('.relic-assets-staging');
  return {
    name: 'local-relic-assets',
    configureServer(server) {
      server.middlewares.use('/local-relic-assets', (req, res, next) => {
        const relPath = (req.url || '').split('?')[0].replace(/^\/+/, '');
        const filePath = path.resolve(stagingRoot, relPath);
        if (!filePath.startsWith(stagingRoot) || !fs.existsSync(filePath)) {
          return next();
        }
        const ext = path.extname(filePath).toLowerCase();
        const mime = ext === '.webp' ? 'image/webp' : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'application/octet-stream';
        res.setHeader('Content-Type', mime);
        res.setHeader('Cache-Control', 'public, max-age=3600');
        fs.createReadStream(filePath).pipe(res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localRelicAssetsPlugin()],
  server: {
    host: true,
    port: 3000,
  },
});
