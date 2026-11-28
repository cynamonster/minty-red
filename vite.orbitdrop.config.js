import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist-itch-orbitdrop',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: 'orbitdrop-standalone.html'
      }
    }
  }
});
