import { defineConfig } from 'vite';

// Relative URLs, so the build also works from a folder or behind a proxy.
export default defineConfig({
  base: './',
  build: { target: 'es2023', assetsInlineLimit: 0 },
});
