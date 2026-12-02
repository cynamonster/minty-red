import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist-itch-relic',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: 'relic-standalone.html'
      }
    }
  }
});
