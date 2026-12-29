import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'logo.webp',
          'logo-512.webp',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'pwa-192x192.webp',
          'pwa-512x512.webp',
          'pwa-maskable-512x512.webp',
          'apple-touch-icon.png',
        ],
        manifest: {
          id: '/',
          name: 'Rich Poultry Farm',
          short_name: 'RichPoultry',
          description: 'Manage Farmi Hens, collect daily eggs, sell to egg markets, and track your team earnings.',
          theme_color: '#005953',
          background_color: '#fff5db',
          display: 'standalone',
          orientation: 'portrait',
          scope: '/',
          start_url: '/',
          prefer_related_applications: false,
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-192x192.webp',
              sizes: '192x192',
              type: 'image/webp',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.webp',
              sizes: '512x512',
              type: 'image/webp',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.webp',
              sizes: '512x512',
              type: 'image/webp',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,svg,webp,woff2}'],
          globIgnores: ['**/node_modules/**/*', 'sw.js', 'workbox-*.js', '**/certificates/**', '**/src/assets/images/**'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/\.well-known\//],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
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
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // In Vite 8, @vite/client still opens an HMR WebSocket even when server.hmr/ws are false.
      // Disable the client socket when DISABLE_HMR=true while preserving style/overlay exports.
      {
        name: 'disable-hmr-client-ws',
        apply: 'serve' as const,
        transform(code: string, id: string) {
          if (process.env.DISABLE_HMR !== 'true') {
            return null;
          }
          const cleanId = id.replace(/\\/g, '/').split('?')[0];
          if (!cleanId.endsWith('/vite/dist/client/client.mjs')) {
            return null;
          }
          const connectCall = 'transport.connect(createHMRHandler(handleMessage));';
          if (!code.includes(connectCall)) {
            return null;
          }
          const patched = code
            .replace(connectCall, '/* HMR WebSocket disabled via DISABLE_HMR=true */')
            .replaceAll('await wsTransport.connect(handlers);', 'return;')
            .replace('await wsTransport.disconnect();', 'return;')
            .replace('wsTransport.send(data);', 'return;')
            .replace(
              'this.transport.send(payload).catch((err) => {\n\t\t\tthis.logger.error(err);\n\t\t});',
              'return;'
            );
          return { code: patched, map: null };
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Also disable Vite 8's standalone WebSocket server when HMR is disabled.
      ws: process.env.DISABLE_HMR === 'true' ? (false as const) : undefined,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
