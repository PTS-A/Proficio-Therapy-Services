process.env.TZ = 'America/Los_Angeles';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {
  createApiApp,
  startBackgroundRunners,
  CUSTOM_PRODUCTION_SSO_DOMAIN,
  ENABLE_CUSTOM_DOMAIN_REDIRECT,
  APPROVED_WHITELIST_DOMAINS,
} from './server/createApiApp.ts';
import { attachWebSocketHub } from './server/wsHub.ts';

export {
  CUSTOM_PRODUCTION_SSO_DOMAIN,
  ENABLE_CUSTOM_DOMAIN_REDIRECT,
  APPROVED_WHITELIST_DOMAINS,
};

async function startServer() {
  const app = createApiApp();

  const cwdDist = path.join(process.cwd(), 'dist');
  const localDist = typeof __dirname !== 'undefined' ? __dirname : cwdDist;
  const distPath = fs.existsSync(path.join(cwdDist, 'index.html'))
    ? cwdDist
    : fs.existsSync(path.join(localDist, 'index.html'))
    ? localDist
    : cwdDist;

  const isBundled = typeof __dirname !== 'undefined' && path.basename(__dirname) === 'dist';
  const isProduction = process.env.NODE_ENV === 'production' || isBundled;

  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  startBackgroundRunners();

  // Vite middleware for development / Static file serving for production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      try {
        const indexHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf-8');
        const transformedHtml = await vite.transformIndexHtml(req.originalUrl || req.url, indexHtml);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformedHtml);
      } catch (e) {
        next(e);
      }
    });
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        const rootIndex = path.join(process.cwd(), 'index.html');
        if (fs.existsSync(rootIndex)) {
          res.sendFile(rootIndex);
        } else {
          res.status(200).send('<!DOCTYPE html><html><head><meta http-equiv="refresh" content="0; url=/"></head><body>Loading...</body></html>');
        }
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening securely on port ${PORT} (${isProduction ? 'production' : 'development'})`);
  });

  attachWebSocketHub(server);

  process.on('SIGTERM', () => {
    console.log('SIGTERM signal received: closing HTTP server');
    server.close(() => {
      console.log('HTTP server closed');
      process.exit(0);
    });
  });
}

startServer();
