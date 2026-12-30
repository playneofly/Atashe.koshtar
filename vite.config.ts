import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {defineConfig} from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Automatically scans all built JS/CSS chunks, 3D models, and assets at build time
      // to generate preload-manifest.json for the preload screen.
      {
        name: 'generate-preload-manifest',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(rootDir, 'dist');
          if (!fs.existsSync(distDir)) return;

          const assets: Array<{ path: string; size: number }> = [];

          // 1. Scan emitted chunks in dist/assets
          const assetsDir = path.resolve(distDir, 'assets');
          if (fs.existsSync(assetsDir)) {
            for (const file of fs.readdirSync(assetsDir)) {
              if (file.endsWith('.map')) continue;
              const full = path.join(assetsDir, file);
              assets.push({ path: '/assets/' + file, size: fs.statSync(full).size });
            }
          }

          // 2. Scan all models in dist/models or public/models
          function scan(dir: string, prefix: string) {
            if (!fs.existsSync(dir)) return;
            for (const file of fs.readdirSync(dir)) {
              const full = path.join(dir, file);
              const stat = fs.statSync(full);
              if (stat.isDirectory()) {
                scan(full, prefix + '/' + file);
              } else {
                assets.push({ path: prefix + '/' + file, size: stat.size });
              }
            }
          }
          scan(path.resolve(distDir, 'models'), '/models');

          // 2b. Scan weapon audio files in dist/sounds
          const soundsDir = path.resolve(distDir, 'sounds');
          if (fs.existsSync(soundsDir)) {
            for (const file of fs.readdirSync(soundsDir)) {
              if (!file.endsWith('.mp3')) continue;
              const full = path.join(soundsDir, file);
              assets.push({ path: '/sounds/' + file, size: fs.statSync(full).size });
            }
          }

          // 3. Static icons
          for (const icon of ['/icon.svg', '/pwa-192x192.png', '/pwa-512x512.png', '/apple-touch-icon.png', '/manifest.webmanifest']) {
            const full = path.resolve(distDir, icon.slice(1));
            if (fs.existsSync(full)) {
              assets.push({ path: icon, size: fs.statSync(full).size });
            }
          }

          assets.sort((a, b) => a.path.localeCompare(b.path));

          // Save dist/preload-manifest.json
          fs.writeFileSync(
            path.resolve(distDir, 'preload-manifest.json'),
            JSON.stringify(assets, null, 2),
            'utf8'
          );

          // Update public/preload-manifest.json
          fs.writeFileSync(
            path.resolve(rootDir, 'public/preload-manifest.json'),
            JSON.stringify(assets, null, 2),
            'utf8'
          );
        },
      },
    ],
    build: {
      chunkSizeWarningLimit: 900,
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three')) return 'three-vendor';
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
              return 'react-vendor';
            }
            if (id.includes('node_modules/lucide-react')) return 'icons-vendor';
            if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
              return 'firebase-vendor';
            }
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'lucide-react',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'firebase/database',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': rootDir,
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
