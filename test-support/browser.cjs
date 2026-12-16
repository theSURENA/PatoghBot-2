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

test('owner onboarding and saved settings survive reload in two independent channels', { timeout: 60000 }, async t => {
  const app = express();
  app.use('/app', express.static('public/app'));
  app.use(express.json());
  app.use('/api', (req, res, next) => {
    if (['/me', '/setup', '/chat/chatroom', '/chat/status'].includes(req.path)) return next();
    res.json({ items: [], widgets: [], queue: [], chat: [], counters: {}, status: {} });
  }, api);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  for (const [id, width] of [[901, 1280], [902, 390]]) {
    const slug = 'fixture-pb-' + id;
    const room = id + 10000;
    db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(id, slug, slug, Date.now());
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    page.setDefaultTimeout(8000);
    await page.context().addCookies([{ name: 'pb_session', value: session.createSession(id), url: origin }]);
    let lookups = 0;
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url === 'https://kick.com/api/v2/channels/' + slug) {
        lookups++;
        return route.fulfill({ json: { slug, user_id: id, chatroom: { id: room } }, headers: { 'Access-Control-Allow-Origin': origin } });
      }
      return new URL(url).origin === origin ? route.continue() : route.abort();
    });
    const confirmed = page.waitForResponse(r => r.url() === origin + '/api/chat/status');
    await page.goto(origin + '/app/#/dashboard');
    assert.equal((await (await confirmed).json()).chatroom_id, room);
    await page.getByText('/mod PATOGHbot', { exact: true }).first().waitFor();
    await page.getByText('شناسه ثبت شده است.', { exact: false }).first().waitFor();
    if (process.env.PB_SCREEN_DIR) await page.waitForTimeout(650);
    if (process.env.PB_SCREEN_DIR) await page.screenshot({ path: process.env.PB_SCREEN_DIR + '/dashboard-' + width + '.png' });
    await page.goto(origin + '/app/#/settings');
    const field = page.locator('form input[type=text]').nth(1);
    const template = 'درود {donor} ' + id;
    await field.fill(template);
    const read = page.waitForResponse(r => r.url() === origin + '/api/me');
    await page.locator('form button[type=submit]').click();
    assert.equal((await (await read).json()).donation_thanks_text, template);
    await page.reload();
    await page.locator('form input[type=text]').nth(1).waitFor();
    await page.waitForFunction(expected => document.querySelectorAll('form input[type=text]')[1]?.value === expected, template);
    assert.equal(lookups, 1);
    assert.equal(db.prepare('SELECT chatroom_id FROM channels WHERE id = ?').get(id).chatroom_id, room);
    await page.close();
  }
});
