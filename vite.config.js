import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', rollupOptions: { input: ['index.html', 'radar.html', 'lucarne.html', 'direct.html'] } },
  server: { fs: { allow: ['.'] } },
});
