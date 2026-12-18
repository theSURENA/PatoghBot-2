try {
  require('dotenv').config();
} catch {
  // Optional dotenv
}

const express = require('express');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const publicDir = path.join(__dirname, 'public');
const appDistDir = path.join(publicDir, 'app');
const widgetEngineDir = path.join(publicDir, 'widget-engine');
const indexHtml = path.join(appDistDir, 'index.html');

app.use(express.json({ limit: '10mb' }));

// Minimal JSON stubs for original backend routes (server/ was truncated during import)
app.get('/api/me', (_req, res) => {
  res.set('Cache-Control', 'no-store').json({
    ok: true,
    authenticated: false,
    role: null,
    channel: null,
  });
});

app.get('/api/status', (_req, res) => {
  res.json({
    ok: true,
    overall: 'operational',
    checkedAt: 'هم‌اکنون',
    services: [],
  });
});

app.get(['/api/yalda', '/api/yalda/status'], (_req, res) => {
  res.json({ ok: true, enabled: false });
});

app.get('/api/announcement', (_req, res) => {
  res.json({ ok: true, enabled: false, message: '' });
});

app.get('/api/categories/search', (_req, res) => {
  res.json({ ok: true, items: [] });
});

app.get('/api/setup', (_req, res) => {
  res.json({ ok: true, completed: false, mock: true });
});

app.use('/api', (_req, res) => {
  res.status(501).json({
    ok: false,
    error: 'Not yet migrated',
    message: 'سرور اصلی در این پیش‌نمایش فعال نیست. از نسخهٔ نمایشی استفاده کنید.',
  });
});

app.use('/auth', (_req, res) => {
  res.redirect('/app/#/login?auth=failed');
});

// Serve built React SPA and static assets
app.use('/widget-engine', express.static(widgetEngineDir));
app.use('/app', express.static(appDistDir));
app.use(express.static(publicDir, { index: false }));

app.get(['/', '/app', '/app/*'], (_req, res) => {
  if (fs.existsSync(indexHtml)) {
    return res.sendFile(indexHtml);
  }
  return res.status(503).send('SPA bundle not built. Run npm run build:app.');
});

app.get('*', (req, res) => {
  if (fs.existsSync(indexHtml) && req.accepts('html')) {
    return res.sendFile(indexHtml);
  }
  return res.status(404).json({ ok: false, error: 'Not found' });
});

app.listen(PORT, HOST, () => {
  console.log(`PatoghBot listening on http://${HOST}:${PORT}`);
});
