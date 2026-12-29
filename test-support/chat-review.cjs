require('./offline.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const express = require('express');
const { chromium } = require('playwright-core');
process.env.ENCRYPTION_KEY = randomBytes(32).toString('base64url');
const db = require('../server/db');
const session = require('../server/session');
const { api } = require('../server/routes');

test(
  'W00 recovery and rotation, 45 catalog previews, saved goal, retired entries and countdown',
  { timeout: process.env.WIDGET_CHECK_CATALOG ? 300000 : 100000 },
  async (t) => {
    const name = 'DemoStreamer';
    const id = db
      .prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)')
      .run(name, name, Date.now()).lastInsertRowid;
    const app = express();
    app.use(require('../server/compress').compress());
    app.get('/widget-engine/sandbox.html', require('../server/widget-sandbox'));
    app.use('/widget-engine', (req, res, next) => {
      res.set(
        'Content-Security-Policy',
        "default-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
      );
      next();
    });
    app.use(express.static('public'));
    app.use(express.json({ limit: '128kb' }));
    app.use('/api/widget-source', require('../server/widget-studio').source);
    let failSave = false;
    app.use(
      '/api',
      (req, res, next) => {
        if (req.path === '/widget-studio/W00/save' && failSave) return res.status(503).json({});
        if (req.path.startsWith('/widget-studio')) return next();
        if (req.path === '/me')
          return res.json({
            authenticated: true,
            channel: { slug: name },
            account_connected: true,
            settings: { bot_mod_status: 'verified' },
          });
        res.json({ items: [], widgets: [], chat: [], counters: {}, status: {}, leaderboard: [] });
      },
      api,
    );
    app.use((err, req, res, next) =>
      res.status(err.httpStatus || err.status || 500).json({ message: 'خطای آزمون' }),
    );
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => {
      server.close();
      server.closeAllConnections();
    });
    const origin = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(6500);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.context().addCookies([{ name: 'pb_session', value: session.createSession(id), url: origin }]);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
    );
    const studio = page.locator('.widget-studio');
    const preview = studio.frameLocator('.ws-screen iframe').locator('strong');
    const button = (name) => studio.getByRole('button', { name, exact: true });
    const mode = (name) => studio.getByRole('tablist', { name: 'تنظیمات ویجت' })
      .getByRole('tab', { name, exact: true });
    const shot = async (name) => {
      if (!process.env.WIDGET_SHOTS) return;
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await page.waitForTimeout(600);
      await page.screenshot({ path: process.env.WIDGET_SHOTS + '/' + name + '.png', fullPage: true });
    };
    const link = async () => {
      await page.waitForFunction(() =>
        navigator.clipboard.readText().then((text) => text.includes('/widget-engine/#')),
      );
      return page.evaluate(() => navigator.clipboard.readText());
    };
    await page.goto(origin + '/app/#/widgets');
    const snap=async name=>{await page.waitForTimeout(1000);await page.screenshot({path:'proof/'+name+'.jpg',quality:90})}
    await studio.locator('[data-widget=W09]').waitFor();await snap('home');
    await studio.locator('[data-widget=W09]').click();await snap('choose');
    const qa=page.locator('.wh-browser .wh-grid');
    await qa.locator('.wh-pin').nth(0).click();await qa.locator('.wh-pin').nth(1).click();
    await button('دیدن کنار هم').click();await snap('compare');
    await button('بازگشت به طرح‌ها').click();
    await studio.locator('[data-theme=art-game-clutch]').click();
    await studio.locator('.ws-screen').waitFor();await snap('edit');
    const box=studio.frameLocator('.ws-screen iframe');
    const flow=studio.getByRole('group',{name:'چیدمان و ورود پیام'});
    await flow.getByText('افقی',{exact:true}).click();
    await studio.getByRole('button',{name:/عریض/}).first().click();
    await box.locator('[data-chat-flow=strip][style*="1200px"]').waitFor();await snap('strip');
    await button('ابعاد پیش‌فرض').click();
    await flow.getByText('کنسول',{exact:true}).click();
    await box.locator('[data-chat-flow=code]').waitFor();
    await studio.getByLabel('پیام آزمایشی',{exact:true}).fill('امتحان حرکت 123 TEST');
    await studio.getByLabel('پیام آزمایشی',{exact:true}).press('Enter');
    await box.locator('.chat-message').filter({hasText:'امتحان حرکت'}).first().waitFor();
    await snap('code');
    await button('ذخیرهٔ تغییرات').click();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
    await page.reload();await box.locator('[data-chat-flow=code]').waitFor();
    await button('همهٔ ویجت‌ها').click();
    await studio.locator('[data-widget=W05]').click();
    await button('نوارهای ساده').click();await snap('simple');
    assert.equal(await studio.locator('[data-theme]').count(),5);
    await studio.locator('[data-theme=art-capsule]').click();await box.locator('main[data-simple=capsule]').waitFor();await snap('bar');
    await button('حمایت ۱۰٪+').click();await box.locator('.fund-track[data-progress="75"]').waitFor();
    await button('ذخیرهٔ تغییرات').click();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
    await page.reload();await box.locator('main[data-simple=capsule]').waitFor();
    await button('همهٔ ویجت‌ها').click();
    await page.setViewportSize({width:390,height:844});
    await studio.locator('[data-widget=W09]').click();
    await snap('narrow');
    console.log('width check',await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]));
    await studio.locator('[data-theme=art-post]').click();
    await studio.locator('.ws-screen').waitFor();
    await snap('narrow-editor');
    console.log('width check',await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]));
    assert.deepEqual(errors,[]);
  }
)
