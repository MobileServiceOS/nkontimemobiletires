import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

// Asset base path.
//
// The app is served from a GitHub Pages PROJECT url:
//   https://mobileserviceos.github.io/nkontimemobiletires/
// so every asset must resolve under /nkontimemobiletires/. If this app ever
// moves to a custom domain root, set VITE_BASE_PATH=/ at build time.
const base = process.env.VITE_BASE_PATH ?? '/nkontimemobiletires/';

export default defineConfig({
  base,
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5174,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2020',
    rollupOptions: {
      output: {
        // Group heavy third-party deps into stable, cacheable chunks. Every
        // package listed here must be a real installed dependency — naming a
        // package that isn't installed makes Rollup emit a chunk that throws
        // on import, and React never mounts.
        //
        // jspdf is deliberately NOT listed: lib/invoice imports it
        // dynamically so it stays off the boot path, and naming it here
        // would pull it back into an eagerly-loaded chunk.
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          react: ['react', 'react-dom'],
        },
      },
    },
  },
});
