import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
export default defineConfig({
  base: '/app/',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../public/app', emptyOutDir: true, chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: (id: string) => id.includes('node_modules/react') ? 'react' : id.includes('node_modules/motion') ? 'motion' : id.includes('node_modules/lucide') ? 'icons' : undefined } } },
});
