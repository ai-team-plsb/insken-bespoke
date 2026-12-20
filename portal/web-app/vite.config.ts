import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const here = path.dirname(fileURLToPath(import.meta.url));

// One HTML file per page, at the same addresses as the old static pages (CONTRACT 10).
const PAGES = ['index', 'login', 'pemohon', 'contoh', 'admin-login', 'admin'];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(here, 'src') } },
  build: {
    rollupOptions: { input: Object.fromEntries(PAGES.map((p) => [p, path.resolve(here, `${p}.html`)])) },
  },
  // `npm run dev` beside `npm run local` in portal/api: the API answers on 8787.
  server: {
    host: '127.0.0.1',
    proxy: { '/api': 'http://127.0.0.1:8787', '/_local': 'http://127.0.0.1:8787', '/samples': 'http://127.0.0.1:8787' },
  },
});
