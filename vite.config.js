import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const ROOT = fileURLToPath(new URL('.', import.meta.url));

// The app lives in app/, imports ../../shared/model.js (shared with the
// simulator) and reads VITE_* keys from the .env that bootstrap.mjs writes.
export default defineConfig({
  root: 'app',
  envDir: ROOT,
  plugins: [react()],
  server: { port: 5175, fs: { allow: [ROOT] } },
  build: { outDir: '../dist', emptyOutDir: true },
});
