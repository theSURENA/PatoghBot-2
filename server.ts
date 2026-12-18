import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const isProd = process.env.NODE_ENV === 'production';

const OFFLINE_MESSAGE = 'سرور بک‌اند اصلی در این پیش‌نمایش متصل نیست.';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Bootstrap API stubs so the SPA boots cleanly into Landing / Demo Mode
  // (the original backend directories server/, public/js/, and scripts/ are absent in this repo import).
  app.get('/api/me', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ authenticated: false });
  });

  app.get('/api/status', (_req: Request, res: Response) => {
    res.json({
      overall: 'operational',
      checkedAt: 'هم‌اکنون',
      services: [],
    });
  });

  app.get('/api/yalda', (_req: Request, res: Response) => {
    res.json({ enabled: false });
  });

  app.get('/api/announcement', (_req: Request, res: Response) => {
    res.json({
      item: {
        title: '',
        message: '',
        audience: 'all',
        active: false,
      },
    });
  });

  app.post('/api/support/chat', (_req: Request, res: Response) => {
    res.status(503).json({
      message: `${OFFLINE_MESSAGE} برای بررسی بخش‌های پنل می‌توانید وارد نسخهٔ نمایشی شوید.`,
    });
  });

  app.post('/api/support/escalate', (_req: Request, res: Response) => {
    res.status(503).json({ message: OFFLINE_MESSAGE });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(503).json({ ok: false, message: OFFLINE_MESSAGE });
  });

  app.use('/admin/api', (_req: Request, res: Response) => {
    res.status(503).json({ ok: false, message: OFFLINE_MESSAGE });
  });

  app.get('/auth/kick/start', (_req: Request, res: Response) => {
    res.redirect('/#/login');
  });

  if (!isProd) {
    const appPublicDir = path.resolve(__dirname, 'app-src', 'public');
    const indexPath = path.resolve(__dirname, 'app-src', 'index.html');

    // Keep hardcoded /app/... public asset references inside app-src working in dev preview.
    app.use('/app', express.static(appPublicDir));

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: path.resolve(__dirname, 'vite.config.ts'),
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
      }
      try {
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexPath = path.resolve(distDir, 'index.html');

    // Serve built SPA assets at both / and /app so hardcoded /app/... links and assets resolve.
    app.use('/app', express.static(distDir));
    app.use(express.static(distDir));

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
      }
      if (!fs.existsSync(indexPath)) {
        res.status(503).send('Build output not found. Run npm run build first.');
        return;
      }
      res.status(200).sendFile(indexPath);
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`[PatoghBot preview] Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[PatoghBot preview] Failed to start server:', err);
  process.exit(1);
});
