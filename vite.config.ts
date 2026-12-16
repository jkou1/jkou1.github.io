import { defineConfig, loadEnv, type Plugin, type Connect } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { createNowPlayingHandler } from './server/now-playing';

function localSpotify(): Plugin {
  const handle = createNowPlayingHandler();
  const mount = (server: { middlewares: Connect.Server }) => {
    const env = { ...loadEnv('spotify', process.cwd(), 'SPOTIFY_'), ...process.env };
    server.middlewares.use('/api/now-playing', async (req, res) => {
      try {
        // A checkout without secrets can preview the owner's public metadata.
        // Never forward the browser's cookies or authorization headers.
        const remote = env.SPOTIFY_PUBLIC_ENDPOINT;
        const response = remote && !env.SPOTIFY_REFRESH_TOKEN && req.method === 'GET'
          ? await fetch(remote, { signal: AbortSignal.timeout(6500) })
          : await handle(new Request('http://127.0.0.1/api/now-playing', { method: req.method }), {
              SPOTIFY_CLIENT_ID: env.SPOTIFY_CLIENT_ID || '',
              SPOTIFY_CLIENT_SECRET: env.SPOTIFY_CLIENT_SECRET || '',
              SPOTIFY_REFRESH_TOKEN: env.SPOTIFY_REFRESH_TOKEN || '',
            });
        res.statusCode = response.status;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        const retry = response.headers.get('Retry-After');
        if (retry) res.setHeader('Retry-After', retry);
        res.end(JSON.stringify(await response.json()));
      } catch {
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'Listening status is temporarily unavailable' }));
      }
    });
  };
  return { name: 'local-spotify-api', configureServer: mount, configurePreviewServer: mount };
}

export default defineConfig({
  plugins: [react(), localSpotify()],
  build: { rollupOptions: { input: {
    home: resolve(import.meta.dirname, 'index.html'),
    board: resolve(import.meta.dirname, 'board/index.html'),
  } } },
});
