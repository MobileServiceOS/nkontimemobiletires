import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import fs from 'node:fs';

/**
 * Stamp dist/sw.js with a unique build id.
 *
 * The worker purges every cache whose name does not match its VERSION,
 * and that purge is the only thing that evicts a bad cache. But the
 * browser only installs a new worker when the sw.js BYTES change — with
 * a static VERSION the file is identical every deploy, no new worker is
 * ever installed, and an installed PWA stays pinned to the shell it
 * first cached. Replacing __BUILD_ID__ at build time guarantees the
 * change is detected.
 */
function stampServiceWorker() {
  return {
    name: 'stamp-sw-build-id',
    apply: 'build' as const,
    closeBundle() {
      const swPath = path.resolve(__dirname, 'dist/sw.js');
      try {
        const raw = fs.readFileSync(swPath, 'utf8');
        const buildId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        fs.writeFileSync(swPath, raw.split('__BUILD_ID__').join(buildId));
        console.log(`[stamp-sw] dist/sw.js stamped with build id ${buildId}`);
      } catch (e) {
        console.warn('[stamp-sw] could not stamp dist/sw.js', e);
      }
    },
  };
}

// Asset base path.
//
// The app is served from a GitHub Pages PROJECT url:
//   https://mobileserviceos.github.io/nkontimemobiletires/
// so every asset must resolve under /nkontimemobiletires/. If this app ever
// moves to a custom domain root, set VITE_BASE_PATH=/ at build time.
const base = process.env.VITE_BASE_PATH ?? '/nkontimemobiletires/';

export default defineConfig({
  base,
  plugins: [react(), stampServiceWorker()],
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
