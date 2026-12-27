import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: true,
    port: 5173,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks: {
          'three-vendor': ['three'],
          'geospatial-atmo': [
            '@takram/three-atmosphere',
            '@takram/three-clouds',
            '@takram/three-geospatial',
            '@takram/three-geospatial-effects',
          ],
          'postfx-vendor': ['postprocessing'],
        },
      },
    },
  },
});
