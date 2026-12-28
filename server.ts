import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app.ts';
import { config } from './server/config.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = createApiApp();

  const isProd = process.env.NODE_ENV === 'production';
  let vite: Awaited<ReturnType<typeof createViteServer>> | null = null;
  if (!isProd) {
    // Vite 8 injects /@vite/client even with hmr: false and ws: false,
    // which opens a WebSocket to port 24678 and logs an unhandled rejection.
    // Serve a minimal compatible shim that keeps CSS injection working with zero WebSockets.
    const viteClientShim = `
const sheetsMap = new Map();

export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}

export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}

export function injectQuery(url, queryToInject) {
  if (!url || !queryToInject) return url;
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const search = (url.match(/\\?[^#]*/) || [''])[0];
  const hash = (url.match(/#.*$/) || [''])[0];
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + hash;
}

export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    invalidate: noop,
    decline: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}

export class ErrorOverlay {}
`.trimStart();

    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(viteClientShim);
    });

    vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        host: '0.0.0.0',
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `BolBodh server running on http://0.0.0.0:${config.port} (http://localhost:${config.port}) [${isProd ? 'production' : 'development'}]`,
    );
  });

  const shutdown = () => {
    httpServer.close(() => {
      if (vite) {
        void vite.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start BolBodh server:', err);
  process.exit(1);
});
