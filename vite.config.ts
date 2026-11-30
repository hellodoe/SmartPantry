/**
 * Vite config for the PWA under `web/`, built to `dist/` (NFR2).
 * In `vite` dev mode, `/api/*` is served in-process by the same app the Netlify
 * function runs, over in-memory adapters (`dev-memory`), so the browser still talks
 * only to `/api` (NFR6).
 */
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

function devApi(): Plugin {
  return {
    name: 'smart-pantry-dev-api',
    apply: 'serve',
    configureServer(server) {
      let app: Promise<{ handle(request: Request): Promise<Response> }> | null = null;
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          next();
          return;
        }
        app ??= import('./server/container.ts').then(({ createContainer }) => createContainer('dev-memory').app);
        void (async () => {
          try {
            const { toWebRequest, sendWebResponse } = await import('./server/http/node-adapter.ts');
            const request = await toWebRequest(req, `http://${req.headers.host ?? 'localhost'}`);
            await sendWebResponse(await (await app!).handle(request), res);
          } catch (error) {
            next(error);
          }
        })();
      });
    },
  };
}

export default defineConfig({
  root: 'web',
  publicDir: 'public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Smart Pantry',
        short_name: 'Cămara',
        description: 'Ce ai acasă, ce expiră, ce poți găti și ce să cumperi.',
        lang: 'ro',
        start_url: '/',
        display: 'standalone',
        background_color: '#f7f5ef',
        theme_color: '#2f6b3c',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        // App shell only: API responses are never cached.
        globPatterns: ['**/*.{js,css,html,svg}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [],
      },
    }),
    devApi(),
  ],
});
