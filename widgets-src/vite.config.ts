import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// Batch 15 part 1: the Studio SPA is served by the main Express app.
// Gallery/editor live behind session auth at /widgets, the OBS renderer
// at /widget/<type>?token=... loads the same bundle. The built bundle is
// committed under public/widgets/ so deploys never need a frontend build.
export default defineConfig({
  base: '/widgets/',
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: { '@': path.resolve(__dirname, '.') },
  },
  build: {
    outDir: path.resolve(__dirname, '../public/widgets'),
    emptyOutDir: true,
    sourcemap: false,
    minify: 'esbuild',
    // Few, small files for the snapshot-push budget: renderer chunks stay
    // lazy (OBS loads only its widget), everything else is one bundle.
    chunkSizeWarningLimit: 1200,
  },
});
