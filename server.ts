import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { createBaseApp, renderInvitationHtmlWithOg } from './server/createApp.ts';

const SELF_UNREGISTERING_DEV_SW = `self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    } catch {}
    try {
      await self.registration.unregister();
    } catch {}
  })());
});
`;

function resolveServerPort(): number {
  const portFlagIndex = process.argv.indexOf('--port');
  if (portFlagIndex !== -1 && process.argv[portFlagIndex + 1]) {
    const cliPort = Number(process.argv[portFlagIndex + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) {
      return cliPort;
    }
  }

  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);

  if (
    Number.isFinite(envPort) &&
    envPort > 0 &&
    (!Number.isFinite(nginxPort) || envPort !== nginxPort)
  ) {
    return envPort;
  }

  if (Number.isFinite(defaultAppPort) && defaultAppPort > 0) {
    return defaultAppPort;
  }

  return Number.isFinite(envPort) && envPort > 0 ? envPort : 3000;
}

async function bootstrapServer() {
  const app = createBaseApp();
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    app.get(['/dev-sw.js', '/sw.js'], (_req, res) => {
      res
        .status(200)
        .set({
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        })
        .end(SELF_UNREGISTERING_DEV_SW);
    });

    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get(
      [
        '/i/:publicToken',
        '/i/:publicToken/*',
        '/invite/:publicToken',
        '/invite/:publicToken/*',
        '/invitation/:slug',
        '/invitation/:slug/*',
      ],
      async (req, res, next) => {
      try {
        const templatePath = path.resolve(process.cwd(), 'index.html');
        const html = await renderInvitationHtmlWithOg(req, templatePath);
        const transformed = await vite.transformIndexHtml(req.originalUrl, html);
        res
          .status(200)
          .set({
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          })
          .end(transformed);
      } catch (error) {
        next(error);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      const distIndexPath = path.join(distDir, 'index.html');

      app.get(
        [
          '/i/:publicToken',
          '/i/:publicToken/*',
          '/invite/:publicToken',
          '/invite/:publicToken/*',
          '/invitation/:slug',
          '/invitation/:slug/*',
        ],
        async (req, res, next) => {
        try {
          const html = await renderInvitationHtmlWithOg(req, distIndexPath);
          res
            .status(200)
            .set({
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
            })
            .end(html);
        } catch (error) {
          next(error);
        }
      });

      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(distIndexPath);
      });
    }
  }

  const port = resolveServerPort();
  app.listen(port, '0.0.0.0', () => {
    console.log(`[Cayo Nexus] Serveur démarré sur http://0.0.0.0:${port}`);
  });
}

bootstrapServer().catch((error) => {
  console.error('[Cayo Nexus] Échec critique du démarrage serveur :', error);
  process.exit(1);
});
