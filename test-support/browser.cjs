require('./offline.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const { chromium } = require('playwright-core');
const db = require('../server/db');
const session = require('../server/session');
const { api } = require('../server/routes');

test('Studio saves commands on desktop and timers on mobile across full page reloads', { timeout: 60000 }, async t => {
  const now = Date.now();
  db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(723, 'studio', 'studio', 'fixture', now + 3600000, now);
  const app = express();
  app.use('/app', express.static('public/app'));
  app.get('/', (_, res) => res.sendFile('public/app/index.html', { root: process.cwd() }));
  app.use(express.json());
  // Keep the two flows real. Other dashboard panels need no external services.
  app.use('/api', (req, res, next) => {
    if (/^\/(commands|timers)(\/\d+)?$/.test(req.path)) return next();
    if (req.path === '/me') return res.json({ authenticated: true, channel: { slug: 'studio' }, settings: {} });
    res.json({ items: [], widgets: [], queue: [], chat: [], counters: {}, status: {} });
  }, api);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.context().addCookies([{ name: 'pb_session', value: session.createSession(723), url: origin }]);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const [section, width, placeholder, name, message] of [
    ['commands', 1280, 'مثلاً !سیستم', '!درود', 'سلام به پاتوق'],
    ['timers', 390, 'مثلاً یادآور دیسکورد', 'یادآوری', 'زمان استراحت است'],
  ]) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(origin + '/#/' + section);
    const form = page.locator('form').filter({ has: page.getByPlaceholder(placeholder) });
    await form.getByPlaceholder(placeholder).fill(name);
    await form.locator('textarea').fill(message);
    const saved = page.waitForResponse(r => r.url() === origin + '/api/' + section && r.request().method() === 'POST');
    await form.locator('button[type="submit"]').click();
    assert.equal((await saved).status(), 200);
    await page.getByText(message, { exact: true }).first().waitFor();
    await page.reload();
    await page.getByText(message, { exact: true }).first().waitFor();
  }
  assert.deepEqual(errors, []);
});
