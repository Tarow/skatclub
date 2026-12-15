import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    svelte(),
    paraglideVitePlugin({ project: './project.inlang', outdir: './src/paraglide', emitTsDeclarations: true }),
  ],
  // Lightning CSS resolves the @custom-media breakpoints from src/styles/breakpoints.css
  css: { transformer: 'lightningcss', lightningcss: { drafts: { customMedia: true } } },
  server: {
    port: 5173,
    proxy: {
      // keep the browser's Host header so the request stays same-origin for Better Auth's origin check
      '/api': { target: 'http://127.0.0.1:3210', changeOrigin: false },
      '/ws': { target: 'ws://127.0.0.1:3210', ws: true },
    },
  },
});
