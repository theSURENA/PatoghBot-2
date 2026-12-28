require('./offline.cjs');
const assert = require('node:assert/strict');
const test = require('node:test');
const express = require('express'),
  db = require('../server/db'),
  { api } = require('../server/routes'),
  session = require('../server/session'),
  { chromium } = require('playwright-core');
test(
  'stream assistant keeps notes and settings after reload, exports a vertical story, works on a narrow phone',
  { timeout: 60000 },
  async (t) => {
    const now = Date.now(),
      id = 74770;
    db.prepare(
      'INSERT INTO channels (id,slug,username,access_token,token_expires_at,created_at) VALUES (?,?,?,?,?,?)',
    ).run(id, 'demo_test_7', 'demo_test_7', 'fixture', now + 3600000, now);
    db.prepare(
      "INSERT INTO chat_messages(id,channel_id,sender_id,username,content,created_at) VALUES('msg',?,?,?, ?,?)",
    ).run(id, 77881, 'بینندهٔ آزمایشی', 'امشب کی بازی می‌کنیم؟', now);
    const app = express();
    app.use(express.static('public', { index: false }));
    app.get('/', (_, res) => res.sendFile(process.cwd() + '/public/app/index.html'));
    app.use(express.json());
    app.get('/api/calendar', (req, res) => res.json(require('../server/assistant/store').publicBoard()));
    app.use(
      '/api',
      (req, res, next) => {
        if (/^\/(assistant|commands|automations)/.test(req.path)) return next();
        if (req.path === '/me')
          return res.json({
            authenticated: true,
            channel: { id, slug: 'demo_test_7' },
            role: 'owner',
            account_connected: true,
            settings: { bot_mod_status: 'verified' },
          });
        res.json({ items: [], widgets: [], queue: [], chat: [], counters: {}, status: {} });
      },
      api,
    );
    app.use((e, req, res, next) => {
      res.status(e.httpStatus || 500).json({ message: e.message });
    });
    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1380, height: 940 } });
    const origin = 'http://127.0.0.1:' + server.address().port;
    await page.context().addCookies([{ name: 'pb_session', value: session.createSession(id), url: origin }]);
    await page.route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    page.setDefaultTimeout(7500);
    await page.goto(origin + '/#/assistant');
    const btn = (name) => page.getByRole('button', { name, exact: true }).first().click(),
      tab = (name) => page.getByRole('tab', { name }).click();
    const shot = async (n) => {
      if (process.env.PB_SHOTS) {
        await page.waitForTimeout(500);
        await page.screenshot({ path: process.env.PB_SHOTS + '/' + n + '.png' });
      }
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth + 2));
    };
    try {
      await page.getByText('جواب دادم').first().waitFor();
      const items = [{ name: 'درودتست', response: 'درود' }];
      const imported = await page.request.post(origin + '/api/assistant/import', { data: { items } });
      assert.equal(imported.status(), 200);
      const { ids } = await imported.json();
      const read = await page.request.get(origin + '/api/assistant/import?batch=' + ids.join(','));
      assert.deepEqual((await read.json()).items, [{ ...items[0], enabled: 0 }]);
      await shot('start');
      await btn('جواب دادم');
      await btn('برگرداندن آخرین مورد');
      await tab('برنامه و قول‌ها');
      await page.getByPlaceholder('عنوان یا یادداشت').fill('مرور بازی');
      await btn('افزودن');
      await page.getByText('مرور بازی', { exact: true }).waitFor();
      await page.reload();
      await tab('برنامه و قول‌ها');
      await page.getByText('مرور بازی', { exact: true }).waitFor();
      await shot('planner');
      await tab('تنظیمات');
      await page.getByLabel('هشدارهای نگهبان').check();
      await btn('ذخیره و بررسی تنظیمات');
      await page.getByText('تنظیمات ذخیره و بازخوانی شد.').waitFor();
      await page.reload();
      await tab('تنظیمات');
      assert.ok(await page.getByLabel('هشدارهای نگهبان').isChecked());
      await tab('انتخاب چت');
      await shot('vote');
      await tab('تقویم و همکاری');
      await shot('network');
      await tab('مرور پخش');
      const download = page.waitForEvent('download');
      await btn('تصویر استوری');
      const file = await download;
      assert.equal(await file.failure(), null);
      if (process.env.PB_SHOTS) await file.saveAs(process.env.PB_SHOTS + '/Story.png');
      await page.setViewportSize({ width: 390, height: 844 });
      await tab('همین حالا');
      await shot('phone');
      await tab('برنامه و قول‌ها');
      await shot('mobileplan');
      await page.goto(origin + '/?a=2#/public?tab=calendar');
      await page.getByText('تقویم پخش‌های فارسی', { exact: true }).waitFor();
      await shot('calendar');
      assert.deepEqual(errors, []);
    } catch (e) {
      if (process.env.PB_SHOTS) {
        console.log(errors, (await page.locator('body').innerText()).slice(-660));
        await page.screenshot({ path: process.env.PB_SHOTS + '/error.png' });
      }
      throw e;
    }
  },
);
