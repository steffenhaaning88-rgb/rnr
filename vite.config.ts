import { defineConfig } from 'vite';

// base './' så spillet virker på GitHub Pages under /rnr/
export default defineConfig({
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0 },
});
