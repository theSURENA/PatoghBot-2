import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
// Dastkhat is stored as base64 text (repo pushes are UTF-8) and emitted as a
// real .woff2 asset at build time, so the CSS stays small and the font loads
// in parallel with a long cache lifetime. Same font, same weights.
const dastkhatFont = (): any => ({
  name: 'dastkhat-font-asset',
  generateBundle() {
    const b64 = readFileSync(fileURLToPath(new URL('./src/assets/dastkhat.b64.txt', import.meta.url)), 'utf8');
    this.emitFile({ type: 'asset', fileName: 'fonts/dastkhat.woff2', source: Buffer.from(b64.replace(/\s/g, ''), 'base64') });
  },
});

export default defineConfig({
  base: '/app/',
  plugins: [dastkhatFont(), react(), tailwindcss()],
  server: { host: '0.0.0.0', port: 3000, allowedHosts: true },
  build: { outDir: '../public/app', emptyOutDir: true, chunkSizeWarningLimit: 900,
    rollupOptions: { output: { manualChunks: (id: string) => id.includes('node_modules/react') ? 'react' : id.includes('node_modules/motion') ? 'motion' : id.includes('node_modules/lucide') ? 'icons' : undefined } } },
});
