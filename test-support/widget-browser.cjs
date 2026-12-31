require('./offline.cjs');
const {featureShot}=require('./feature-shots.cjs');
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
  'W00 recovery and rotation, 46 catalog previews, saved goal, retired entries and countdown',
  { timeout: process.env.WIDGET_CHECK_CATALOG ? 300000 : 200000 },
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
    const open = async id => {
      await studio.locator('[data-widget="'+id+'"]').click();
      if (!['scene','W31','W16'].includes(id)) await button('باز کردن تنظیمات فعلی').click();
    };
    const theme = async id => {
      await studio.getByRole('button',{name:/تغییر تم/}).click();
      await studio.locator('.wh-modal input[type=search],.wh-modal .wh-search input').first().fill(id);
      await studio.locator('[data-theme="'+id+'"]').click();
    };
    await open('W00');
    await preview.waitFor();
    await shot('desktop');
    await button('تست در پیش‌نمایش').click();
    await studio.frameLocator('.ws-screen iframe').locator('b').waitFor();
    await button('لینک OBS').click();
    const obsDialog=studio.getByRole('dialog',{name:'لینک نصب در OBS'});
    await obsDialog.getByRole('button',{name:'کپی لینک مستقیم OBS',exact:true}).click();
    const first = await link();
    const source = await browser.newPage({ viewport: { width: 640, height: 200 } });
    source.setDefaultTimeout(6500);
    source.on('pageerror', (e) => errors.push(e.message));
    let loads = 0;
    source.on('load', () => loads++);
    await source.goto(first);
    await source.locator('strong').waitFor();
    assert.equal(await source.locator('b').isVisible(), false);
    page.once('dialog', d=>d.accept());
    await button('تست روی استریم').click();
    await source.locator('b').waitFor();
    assert.equal(await source.locator('b').innerText(), 'TEST');
    await mode('داده').click();
    const input = studio.getByLabel('عنوان روی تصویر');
    const title = 'درود به پاتوق';
    await input.fill(title);
    await preview.filter({ hasText: title }).waitFor();
    assert.notEqual(await source.locator('strong').textContent(), title);
    await button('ذخیرهٔ ویجت').click();
    await source.locator('strong').filter({ hasText: title }).waitFor();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').waitFor();
    await page.reload();
    await mode('داده').click();
    assert.equal(await input.inputValue(), title);
    await button('ویجت‌های من').click();
    await studio.locator('[data-widget=W00]').waitFor();
    assert.equal(await studio.locator('[data-widget]:enabled').count(),1);
    await studio.locator('[data-widget=W00]').click();
    await input.waitFor();
    assert.equal(await input.inputValue(),title);
    const draftTitle='پیش‌نویس بازگشت';
    await input.fill(draftTitle);
    await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('widget-draft:')));
    page.once('dialog',d=>d.accept());
    await button('ویجت‌های من').click();
    await studio.locator('[data-widget=W00]').waitFor();
    await studio.getByText(/پیش‌نویس ذخیره‌نشده/).waitFor();
    await studio.locator('[data-widget=W00]').click();
    await input.waitFor();
    assert.equal(await input.inputValue(),draftTitle);
    assert.equal(await source.locator('strong').textContent(),title);
    await input.fill(title);
    await page.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith('widget-draft:')));
    await page.setViewportSize({ width: 390, height: 844 });
    await mode('ظاهر').click();
    await shot('mobile');
    await button('تست در پیش‌نمایش').click();
    await studio.frameLocator('.ws-screen iframe').locator('b').waitFor();
    page.once('dialog', d=>d.accept());
    await button('تست روی استریم').click();
    await source.locator('b').waitFor();
    await mode('تست').click();
    await button('رد کردن').click();
    await source.locator('b').waitFor({ state: 'hidden' });
    for (const tab of ['ظاهر', 'چیدمان', 'رفتار', 'تست', 'داده']) {
      await mode(tab).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    }
    await mode('داده').click();
    failSave = true;
    await input.fill('خوش آمدید');
    await button('ذخیرهٔ تغییرات').click();
    await button('تلاش مجدد').waitFor();
    assert.equal(await input.inputValue(), 'خوش آمدید');
    failSave = false;
    await page.reload();
    await mode('داده').click();
    assert.equal(await input.inputValue(), 'خوش آمدید');
    await button('تلاش مجدد').click();
    await source.locator('strong').filter({ hasText: 'خوش آمدید' }).waitFor();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').waitFor();
    await button('نسخه‌ها').click();
    await button('بازگردانی به ویرایشگر').first().click();
    assert.equal(await input.inputValue(), title);
    await button('واگرد').click();
    assert.equal(await input.inputValue(), 'خوش آمدید');
    await button('چرخش لینک').click();
    await button('ادامه').click();
    await button('تأیید و کپی لینک تازه').click();
    await source.getByText(/باطل شده/).waitFor();
    assert.equal(loads, 1);
    await page.waitForFunction((old) => navigator.clipboard.readText().then((s) => s !== old), first);
    const second = await link();
    await source.goto(second);
    await source.locator('strong').filter({ hasText: 'خوش آمدید' }).waitFor();
    await mode('داده').click();
    await input.fill('');
    await studio.getByLabel('متن کوتاه', { exact: true }).fill('');
    await preview.filter({ hasText: 'هنوز پیامی نداریم' }).waitFor();
    await mode('رفتار').click();
    await studio.getByText('پیشرفته: عملکرد و کاهش حرکت',{exact:true}).click();
    await studio.getByRole('switch', { name: 'حالت سبک برای دستگاه ضعیف' }).click();
    await button('ذخیرهٔ تغییرات').click();
    await source.locator('main.static strong').filter({ hasText: 'هنوز پیامی نداریم' }).waitFor();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
    await shot('empty');
    await button('نسخه‌ها').click();
    await button('حذف ویجت').click();
    await button('حذف ویجت').click();
    await source.getByText(/باطل شده/).waitFor();
    await button('بازیابی ویجت').click();
    await preview.filter({ hasText: 'هنوز پیامی نداریم' }).waitFor();
    await source.reload();
    await source.locator('strong').filter({ hasText: 'هنوز پیامی نداریم' }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await button('بازگشت به کتابخانه').click();
    const available = await studio.locator('[data-widget]:enabled').evaluateAll(nodes=>nodes.map(el=>el.dataset.widget));
    assert.equal(available.length,47);
    assert.equal(new Set(available).size,47);
    assert.ok(await studio.getByRole('navigation',{name:'دستهٔ ویجت'}).isVisible());
    assert.equal(await studio.locator('.wh-widget-main[data-widget=W09]').count(),1);
    assert.ok(!available.includes('W17e')); // Retired, existing URLs remain readable.
    for (const id of ['W00','W01','W05','W09','W17a','W46']) assert.ok(available.includes(id));
    await studio.getByPlaceholder('جست‌وجوی ویجت، مثلاً چت یا Goal').fill('alert');
    assert(await studio.locator('[data-widget=W01]').isVisible());
    await studio.getByPlaceholder('جست‌وجوی ویجت، مثلاً چت یا Goal').fill('');
    await shot('catalog');
    await studio.locator('[data-widget=W09]').click();
    await button('گیمینگ').click();
    assert.equal(await studio.locator('.wh-more').count(),0);
    assert.equal(await studio.locator('[data-theme^="art-game-"]').count(),27);
    // All theme cards are present; preview frames mount only near the viewport.
    await studio.locator('[data-theme=art-game-clutch]').scrollIntoViewIfNeeded();
    await studio.frameLocator('[data-theme=art-game-clutch] iframe').locator('main[data-game=clutch] .chat-line').first().waitFor();
    await button('تصویری و کاراکتری').click();
    assert.equal(await studio.locator('.wh-more').count(),0);
    assert.equal(await studio.locator('[data-theme]').count(),20);
    await studio.locator('.wh-search input').fill('دخترونه');
    await studio.locator('[data-theme=art-cherry]').scrollIntoViewIfNeeded();
    const sample=studio.frameLocator('[data-theme=art-cherry] iframe');
    await sample.locator('main[data-companion=cherry] .chat-line').first().waitFor();
    await shot('quick');
    await button('بازگشت').click();
    await open('W05');
    // A simulated goal is local to the preview and never changes the source total.
    const goalFrame = studio.frameLocator('.ws-screen iframe');
    await theme('studio-moon');
    await goalFrame.locator('main[data-art=moon] .landscape svg').waitFor();
    await theme('amber');
    await theme('studio-orbit');
    await studio.getByLabel('درصد آزمایشی').fill('73');
    await goalFrame.locator('.ring .fill').filter({hasText: '۷۳٪'}).waitFor();
    await button('مقایسه').click();
    await goalFrame.locator('.meter:not(.ring)').waitFor();
    await button('بازگشت به ویرایش').click();
    await theme('studio-pixel');
    await goalFrame.locator('main[data-edition=pixel] .meter').waitFor();
    const target = studio.getByLabel('هدف', { exact: true });
    await target.fill('2500000');
    await studio.getByLabel('اصلاح دستی').fill('625000');
    await button('ذخیرهٔ تغییرات').click();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
    await page.reload();
    await target.waitFor();
    assert.equal(await target.inputValue(), '2500000');
    await goalFrame.locator('main[data-edition=pixel] .meter').waitFor();
    await studio.getByRole('button',{name:/آرکید .*تغییر تم/}).waitFor();
    await studio.frameLocator('.ws-stage iframe').locator('#sub').filter({ hasText: '۲۵٪' }).waitFor();
    await shot('goal');
    await mode('داده').click();
    assert.equal(await studio.getByLabel('هدف',{exact:true}).count(),1);
    await studio.getByText('متن پیش‌فرض و قالب نمایش',{exact:true}).click();
    await studio.getByRole('switch',{name:'نمایش ویجت در حالت خالی'}).waitFor();
    assert.equal(await studio.getByRole('switch',{name:'نمایش ویجت در حالت خالی'}).count(),1);
    assert.equal(await studio.getByLabel('منطقهٔ زمانی').count(),0);
    await button('بازگشت به کتابخانه').click();
    await open('W09');
    await theme('amber');
    await mode('چیدمان').click();
    await button('حالت قبلی').click();
    const chatFrame=studio.frameLocator('.ws-screen iframe');
    await chatFrame.locator('main[data-chat-flow=""] .chat-line').first().waitFor();
    await mode('ظاهر').click();
    await studio.getByText('رنگ و تأکید پیام چت',{exact:true}).click();
    await studio.getByLabel('رنگ نام',{exact:true}).fill('#00ff00');
    await mode('چیدمان').click();
    await studio.getByRole('switch',{name:'بدون قاب پیام'}).click();
    await chatFrame.locator('main[data-plain=true][data-name-color=true] .chat-line').first().waitFor();
    assert.equal(await chatFrame.locator('.chat-author').first().evaluate(el=>getComputedStyle(el).color),'rgb(0, 255, 0)');
    assert.equal(await chatFrame.locator('.chat-line').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
    await mode('داده').click();
    assert.equal(await studio.getByLabel('پیشوند پیام',{exact:true}).count(),1);
    assert.equal(await studio.getByRole('switch',{name:/پنهان کردن فرمان/}).count(),1);
    assert.equal(await studio.getByRole('group',{name:'چیدمان و ورود پیام'}).count(),0);
    assert.equal(await studio.getByLabel('صدای پیش‌فرض رویداد').count(),0);
    assert.equal(await studio.getByText('صدا و پالایش پیام',{exact:true}).count(),0);
    await mode('رفتار').click();
    await studio.getByText('صدا و پیش‌شنیدن',{exact:true}).click();
    assert.equal(await studio.getByLabel('صدای پیش‌فرض رویداد').count(),1);
    await mode('چیدمان').click();
    await button('خودکار').click();
    assert.equal(await button('خودکار').getAttribute('aria-pressed'),'true');
    await button('ذخیرهٔ تغییرات').click();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
    await page.reload();
    await mode('چیدمان').click();
    assert.equal(await button('خودکار').getAttribute('aria-pressed'),'true');
    await button('بازگشت به کتابخانه').click();
    for (const id of ['scene','W24']) assert.equal(await studio.locator('[data-widget="'+id+'"]').count(),0);
    assert.ok(await studio.locator('[data-widget=W26]').isDisabled());
    await open('W17a');
    await theme('art-countface');
    await studio.frameLocator('.ws-stage iframe').locator('.time-face').waitFor();
    await button('ذخیرهٔ تغییرات').click();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
    await page.reload();
    await studio.frameLocator('.ws-stage iframe').locator('.time-face').waitFor();
    await page.setViewportSize({ width: 1440, height: 940 });
    await shot('timer');
    const frame = studio.frameLocator('.ws-stage iframe');
    for (let i = 1; i <= 46; i++) {
      const kind = 'W' + String(i).padStart(2, '0');
      const { settings } = require('../public/widget-engine/registry.mjs');
      await page
        .locator('.ws-stage iframe')
        .evaluate((el, data) => el.contentWindow.postMessage(data, location.origin), {
          kind,
          config: settings(kind),
          test: true,
        });
      await frame.locator('main[data-kind="' + kind + '"]').waitFor({ state: 'attached' });
    }
    assert.deepEqual(errors, []);
    await page.goto(origin + '/app/#/widgets?source=W33');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    await button('افزودن کی‌فریم').click();
    const middle = studio.getByLabel('حرکت افقی', { exact: true }).last();
    await middle.fill('-332');
    await button('ذخیرهٔ تغییرات').click();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
    await page.reload();
    await button('حذف کی‌فریم').waitFor();
    assert.equal(await middle.inputValue(), '-332');
    await button('کپی لینک خصوصی').click();
    await page.waitForFunction((old) => navigator.clipboard.readText().then((s) => s !== old), source.url());
    await source.goto(await link());
    await source.locator('strong').waitFor();
    const motion = (el) =>
      el
        .getAnimations()[0]
        ?.effect.getKeyframes()
        .map((f) => [f.offset, f.transform]);
    await source.locator('main[data-kind=W33]').waitFor();
    const trajectory = await source.locator('#copy').evaluate(motion);
    assert.equal(trajectory.length, 3);
    assert.match(trajectory[1][1], /-332px/);
    assert.deepEqual(await frame.locator('#copy').evaluate(motion), trajectory);
    await shot('motion');
    await button('بازگشت به کتابخانه').click();
    await studio.locator('[data-widget=W31]').click();
    const surface = studio.locator('.ws-ink');
    await surface.waitFor();
    await button('کپی لینک خصوصی').click();
    await page.waitForFunction((old) => navigator.clipboard.readText().then((s) => s !== old), source.url());
    await source.goto(await link());
    await source.locator('.ink-layer').waitFor();
    const visible = async (value) =>
      source.waitForFunction(
        (expected) => {
          const c = document.querySelector('.ink-layer');
          return (
            !!c &&
            c
              .getContext('2d')
              .getImageData(c.width / 2 - 80, c.height / 2 - 80, 160, 160)
              .data.some((v, i) => i % 4 === 3 && v > 0) === expected
          );
        },
        value,
        { timeout: 5000 },
      );
    const stroke = async (tab, locator) => {
      await locator.scrollIntoViewIfNeeded();
      const { x, y, width, height } = await locator.boundingBox();
      await tab.mouse.move(x + width * 0.25, y + height * 0.25);
      await tab.mouse.down();
      await tab.mouse.move(x + width * 0.75, y + height * 0.75, { steps: 8 });
      await tab.mouse.up();
    };
    await visible(false);
    await stroke(page, surface);
    await visible(true);
    page.once('dialog', (d) => d.accept());
    await button('پاک کردن خطوط زنده').click();
    await visible(false);
    await button('کپی لینک موقت مهمان').click();
    await page.waitForFunction(() => navigator.clipboard.readText().then((s) => s.includes('draw.html#')));
    const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
    guest.setDefaultTimeout(6000);
    await guest.goto(await page.evaluate(() => navigator.clipboard.readText()));
    assert.ok(!guest.url().includes('#'));
    await stroke(guest, guest.locator('canvas'));
    await visible(true);
    await button('بستن دسترسی مهمان').click();
    await studio.getByText('دسترسی مهمان بسته شد.').waitFor();
    await stroke(guest, guest.locator('canvas'));
    await guest.getByText(/زمان آن تمام شده/).waitFor();
    await guest.close();
    await shot('draw');
    await button('بازگشت به کتابخانه').click();
    await studio.getByRole('button',{name:/ابزارهای استودیو/}).click();
    const tools = await studio.locator('[data-widget]:enabled').evaluateAll(nodes=>nodes.map(el=>el.dataset.widget));
    assert.deepEqual(tools.sort(), ['W36','W39','W40','W41','W42','W43','W44','W45']);
    assert.equal(new Set([...available,...tools]).size,55);
    await studio.locator('[data-widget=W42]').click();
    await button('فالو').click();
    await button('علاقه به قطره آرام').click();
    await button('قطره آرام').click();
    await button('ذخیرهٔ تغییرات').click();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
    await page.reload();
    assert.equal(await button('علاقه به قطره آرام').getAttribute('aria-pressed'), 'true');
    assert.equal(await button('قطره آرام').getAttribute('aria-pressed'), 'true');
    await frame.locator('#sub').filter({ hasText: 'قطره آرام' }).waitFor();
    await shot('sounds');

    if (process.env.WIDGET_CHECK_CATALOG) {
      await source.close();
      const originPath = origin + '/app/#/widgets?source=';
      const tab = await browser.newPage({ viewport: { width: 720, height: 400 } });
      tab.on('pageerror', (e) => errors.push(e.message));
      for (const kind of require('../public/widget-engine/registry.mjs').registry.keys()) {
        if (kind === 'W00' || kind === 'scene') continue;
        const i = Number(kind.slice(1)) || 1;
        const apiURL = origin + '/api/widget-studio/' + kind;
        const write = async (path, body = {}) => {
          const result = await page
            .context()
            .request.post(apiURL + path, { headers: { 'X-Patogh-Widget': '1' }, data: body });
          assert.equal(result.status(), 200, kind + ' ' + path);
          return result.json();
        };
        const { config, revision } = await write('/open');
        config.title = 'نسخهٔ آزمایشی ' + i;
        config.theme = 'T' + (2 + (i % 21));
        await write('/save', { revision, config });
        const { url } = await write('/link');
        await tab.goto(origin + url);
        const frame = tab.locator('main[data-kind="' + kind + '"]');
        await frame.waitFor({ state: 'attached', timeout: 6000 });
        await write('/test', { id: require('crypto').randomUUID(), event: 'donation' });
        await tab.locator('b:not([hidden])').waitFor({ state: 'attached', timeout: 5000 });
        if (process.env.WIDGET_SHOTS && [1, 5, 9, 11, 17, 19, 20, 34].includes(i)) {
          await tab.waitForTimeout(550);
          await tab.screenshot({
            path: process.env.WIDGET_SHOTS + '/' + kind + '.png',
            omitBackground: true,
          });
        }
        await tab.reload();
        await frame.waitFor({ state: 'attached', timeout: 6000 });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto(originPath + kind);
        await page.reload();
        if (kind === 'W24' || kind === 'W26') {
          await studio.locator('[data-widget=W09]').waitFor();
          assert.equal(await studio.locator('.ws-stage').count(), 0);
          assert.equal(await studio.locator('[data-widget=W24]').count(), 0);
          assert.ok(await studio.locator('[data-widget=W26]').isDisabled());
          assert.deepEqual(errors, [], kind);
          console.log(kind, 'legacy source reload OK, editor blocked');
          continue;
        }
        await mode('داده').click();
        const quick=['W00','W05','W05b','W05c','W05d','W05e','W09','W17a','W38'].includes(kind);
        assert.equal(await studio.getByLabel(quick?'عنوان روی تصویر':'عنوان پیش‌فرض').inputValue(), config.title, kind);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.equal(overflow, 0, kind);
        assert.deepEqual(errors, [], kind);
        console.log(kind, 'save, TEST, source reload and mobile readback OK');
      }
    }
  },
);

test('both chat overlays render the event clock left-to-right, unbroken and independent of browser timezone',{timeout:30000},async t=>{
  const {settings}=require('../public/widget-engine/registry.mjs');
  const app=express();
  const at='2026-12-30T20:34:20Z';
  const event={kind:'chat',source:'platform',id:'fixture-clock',at,actor:{displayName:'Test_۱۲_نام'.repeat(3)},message:'سلام mixed 123 '.repeat(5)};
  app.get('/api/widget-source/events',(req,res)=>{
    const kind=req.get('authorization').endsWith('x')?'W09':'W38';
    const config=settings(kind);
    config.layout.timestamps=true;
    config.layout.lifetime=0;
    config.numerals=kind==='W09'?'fa':'en';
    config.timeZone=kind==='W09'?'Asia/Tehran':'UTC';
    res.type('text/event-stream');
    res.write('data: '+JSON.stringify({type:'snapshot',config,kind,revision:1,chatRecent:[event,{...event,id:'fixture-unknown',at:null}]})+'\n\n');
  });
  app.use(express.static('public'));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const context=await browser.newContext({timezoneId:'America/New_York',viewport:{width:320,height:500},reducedMotion:'reduce'});
  for(const [suffix,expected] of [['x','۰۰:۰۴'],['y','20:34']]){
    const page=await context.newPage();
    await page.goto('http://127.0.0.1:'+server.address().port+'/widget-engine/#'+'a'.repeat(42)+suffix,{waitUntil:'domcontentloaded'});
    const stamp=page.locator('.chat-time');
    await stamp.waitFor({state:'visible',timeout:5000});
    assert.equal(await stamp.count(),1,'missing timestamp must not be invented');
    assert.equal(await stamp.textContent(),expected);
    assert.deepEqual(await stamp.evaluate(el=>[el.dir,getComputedStyle(el).direction,getComputedStyle(el).whiteSpace,el.getBoundingClientRect().height>0]),['ltr','ltr','nowrap',true]);
    await page.close();
  }
});

test('widget editor Save, My Widgets and draft navigation verify actual persisted source', {timeout:45000}, async t=>{
  const id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run('DraftFixture','DraftFixture',Date.now()).lastInsertRowid;
  const app=express();
  app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));
  app.use(express.static('public'));
  app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  let reject=false;
  app.use('/api',(req,res,next)=>{
    if(req.path==='/widget-studio/W00/save'&&reject)return res.status(503).json({message:'ذخیرهٔ آزمایشی رد شد.'});
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug:'DraftFixture'},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:'خطای آزمون'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});page.setDefaultTimeout(7500);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const studio=page.locator('.widget-studio'),button=name=>studio.getByRole('button',{name,exact:true});
  const apiRead=async()=>await (await page.context().request.get(origin+'/api/widget-studio/W00')).json();
  await page.goto(origin+'/app/#/widgets?source=W00');
  const input=studio.getByLabel('عنوان روی تصویر');
  await input.waitFor();
  const initial=await apiRead();
  // A rejected explicit save of the unchanged initial config must not claim success.
  reject=true;
  await button('ذخیرهٔ ویجت').click();
  await studio.getByText('ذخیره نشد. ذخیرهٔ آزمایشی رد شد.').first().waitFor();
  assert.equal((await apiRead()).revision,initial.revision);
  reject=false;
  await input.fill('نسخهٔ واقعی ذخیره‌شده');
  await button('ذخیرهٔ ویجت').click();
  await studio.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor();
  assert.equal((await apiRead()).config.title,'نسخهٔ واقعی ذخیره‌شده');
  assert.equal((await apiRead()).revision,initial.revision+1);
  await button('ویجت‌های من').click();
  await studio.locator('[data-widget=W00]').waitFor();
  assert.equal(await studio.locator('[data-widget]:enabled').count(),1);
  await page.reload();
  await studio.locator('[data-widget=W00]').click();
  await input.waitFor();assert.equal(await input.inputValue(),'نسخهٔ واقعی ذخیره‌شده');
  await input.fill('پیش‌نویس بازگشت');
  await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('widget-draft:')));
  page.once('dialog',d=>d.accept());
  await button('ویجت‌های من').click();
  await studio.getByText(/پیش‌نویس ذخیره‌نشده/).waitFor();
  await studio.locator('[data-widget=W00]').click();
  await input.waitFor();assert.equal(await input.inputValue(),'پیش‌نویس بازگشت');
  assert.equal((await apiRead()).config.title,'نسخهٔ واقعی ذخیره‌شده');
  await input.fill('نسخهٔ واقعی ذخیره‌شده');
  await page.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.startsWith('widget-draft:')));
  await button('بازگشت به کتابخانه').click();
  await studio.locator('[data-widget=W09]').waitFor();
});

test('manual chat entry layouts show real vertical, mosaic and split geometry and survive save/reload without rotating OBS links',{timeout:65000},async t=>{
  const slug='FixtureChatFlow',id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run(slug,slug,Date.now()).lastInsertRowid;
  const app=express();
  app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));
  app.use(express.static('public'));
  app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:'خطای آزمون'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});page.setDefaultTimeout(9000);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const studio=page.locator('.widget-studio'),button=name=>studio.getByRole('button',{name,exact:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const [kind,choices,persist] of [
    ['W09',[['عمودی','stack'],['کاشی‌ها','tiles'],['کارت تفکیک','splitcard'],['عمودی','stack']],'stack'],
    ['W38',[['کاشی‌ها','tiles'],['کارت تفکیک','splitcard']],'splitcard'],
  ]){
    const apiPath=origin+'/api/widget-studio/'+kind;
    const opened=await page.context().request.post(apiPath+'/open',{data:{},headers:{'X-Patogh-Widget':'1'}});
    assert.equal(opened.status(),200,await opened.text());
    await page.goto(origin+'/app/#/widgets?source='+kind);
    await page.reload();
    await studio.getByRole('tab',{name:'چیدمان',exact:true}).click();
    await button(choices[0][0]).waitFor();
    const link=async()=>{
      const r=await page.context().request.post(apiPath+'/link',{data:{},headers:{'X-Patogh-Widget':'1'}});
      assert.equal(r.status(),200,await r.text());
      const url=(await r.json()).url;assert.match(url,/^\/widget-engine\/#[A-Za-z0-9_-]{43}$/);
      return url;
    };
    const originalLink=await link();
    const frame=studio.frameLocator('.ws-screen iframe');
    const modeGroup=studio.getByRole('group',{name:'چیدمان و ورود پیام'});
    for(const [label,flow] of choices){
      await modeGroup.getByRole('button',{name:label,exact:true}).click();
      assert.equal(await modeGroup.getByRole('button',{name:label,exact:true}).getAttribute('aria-pressed'),'true');
      if(flow==='tiles')await studio.getByRole('button',{name:/دو ستونه ·/}).click();
      if(flow==='splitcard')await studio.getByRole('button',{name:/کارت تفکیک ·/}).click();
      if(flow==='stack')await studio.getByRole('button',{name:/عمودی ·/}).click();
      const main=frame.locator('main[data-chat-flow="'+flow+'"]');
      await main.locator('.chat-line').first().waitFor();
      await main.locator('.chat-line').nth(1).waitFor();
      const geometry=await main.locator('.visual').evaluate(el=>{
        const rect=r=>({x:r.x,y:r.y,width:r.width,height:r.height});
        return {display:getComputedStyle(el).display,flex:getComputedStyle(el).flexDirection,
          grid:getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length,
          rows:[...el.querySelectorAll('.chat-line')].slice(0,2).map(n=>rect(n.getBoundingClientRect())),
          meta:!!el.querySelector('.chat-meta'),animation:getComputedStyle(el.querySelector('.chat-line')).animationName};
      });
      assert.equal(geometry.animation,'none');
      if(flow==='stack'){
        assert.equal(geometry.display,'flex');assert.equal(geometry.flex,'column');
        assert.ok(geometry.rows[1].y>geometry.rows[0].y);
        assert.ok(Math.abs(geometry.rows[1].x-geometry.rows[0].x)<2);
      }
      if(flow==='tiles'){
        assert.equal(geometry.display,'grid');assert.equal(geometry.grid,2);
        assert.ok(Math.abs(geometry.rows[0].x-geometry.rows[1].x)>10);
        assert.ok(Math.abs(geometry.rows[0].y-geometry.rows[1].y)<2);
      }
      if(flow==='splitcard'){
        assert.equal(geometry.meta,true);
        assert.equal(await main.locator('.chat-line').first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
      }
    }
    await featureShot(page,'patogh-chat-layout-'+kind.toLowerCase());
    await studio.getByRole('tablist',{name:'تنظیمات ویجت'}).getByRole('tab',{name:'داده',exact:true}).click();
    const clock=studio.getByRole('switch',{name:'ساعت پیام',exact:true});
    if((await clock.getAttribute('aria-checked'))!=='true')await clock.click();
    await button('ذخیرهٔ ویجت').click();
    await studio.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor();
    const saved=await (await page.context().request.get(apiPath)).json();
    assert.equal(saved.config.layout.chatFlow,persist);
    assert.equal(saved.config.layout.timestamps,true);
    assert.equal(await link(),originalLink);
    await page.reload();
    await studio.getByRole('tab',{name:'چیدمان',exact:true}).click();
    assert.equal(await studio.getByRole('group',{name:'چیدمان و ورود پیام'}).getByRole('button',{name:choices.at(-1)[0],exact:true}).getAttribute('aria-pressed'),'true');
    // Live OBS renderer reads the saved configuration from its unchanged link.
    const source=await browser.newPage({viewport:{width:640,height:880},reducedMotion:'no-preference'});
    source.setDefaultTimeout(9000);source.on('pageerror',e=>errors.push(e.message));
    await source.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await source.goto(origin+originalLink);
    await source.locator('main[data-kind="'+kind+'"][data-chat-flow="'+persist+'"]').waitFor({state:'attached'});
    const at=new Date().toISOString();
    await require('../server/webhooks').onChat(require('../server/channels').getChannel(id),{
      message_id:'fixture-layout-'+kind,content:'سلام Mixed '+(kind==='W09'?'portrait':'editorial')+' 👋',created_at:at,
      sender:{user_id:90010,username:'Fixture_Viewer',identity:{badges:[]}},
    });
    const row=source.locator('.chat-line').filter({hasText:'سلام Mixed '+(kind==='W09'?'portrait':'editorial')});
    await row.first().waitFor();
    const info=await row.first().evaluate(el=>({
      animation:getComputedStyle(el).animationName,clock:el.querySelector('time')?.textContent,
      dir:el.querySelector('time')?.dir,message:el.querySelector('bdi.chat-message')?.tagName,
    }));
    assert.equal(info.dir,'ltr');assert.match(info.clock,/[:：]/);assert.equal(info.message,'BDI');
    assert.equal(info.animation,persist==='stack'?'flow-stack':'flow-split');
    await source.close();
  }
  assert.deepEqual(errors,[]);
});

test('logical widget preview canvas keeps the full source in bounds and saves real OBS dimensions', {timeout:100000}, async t=>{
  const name='GeometryFixture';
  const id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run(name,name,Date.now()).lastInsertRowid;
  const app=express();
  app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));
  app.use(express.static('public'));
  app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug:name},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:'خطای آزمون'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});page.setDefaultTimeout(7500);
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const studio=page.locator('.widget-studio'),button=name=>studio.getByRole('button',{name,exact:true});
  const apiRead=async()=>await (await page.context().request.get(origin+'/api/widget-studio/W00')).json();
  await page.goto(origin+'/app/#/widgets?source=W00');
  const frame=studio.locator('.ws-logical-stage'),sourceBox=frame.locator('.ws-source-box');
  const target=sourceBox.getByRole('group',{name:'جابجایی ویجت در بوم'});
  const preview=frame.frameLocator('iframe');
  const preset=studio.getByLabel('اندازهٔ بوم پیش‌نمایش',{exact:true});
  await preview.locator('strong').waitFor();
  assert.equal(await preset.inputValue(),'1920x1080');
  async function checkFrame(w,h){
    await page.waitForFunction(({w,h})=>{const el=document.querySelector('.ws-logical-stage');if(!el)return false;const r=el.getBoundingClientRect();return Number(el.dataset.frameWidth)===w&&Number(el.dataset.frameHeight)===h&&Math.abs(r.width/r.height-w/h)<.015;},{w,h});
    const computed=await frame.evaluate(el=>({radius:getComputedStyle(el).borderRadius,overflow:getComputedStyle(el).overflow}));
    assert.equal(computed.radius,'0px');assert.equal(computed.overflow,'hidden');
    const b=await sourceBox.evaluate(el=>[+el.dataset.x,+el.dataset.y,+el.dataset.width,+el.dataset.height]);
    assert.ok(b[0]>=-1e-6&&b[1]>=-1e-6&&b[0]+b[2]<=w+1e-6&&b[1]+b[3]<=h+1e-6,b.join(','));
    const visual=await frame.evaluate(el=>{const a=el.getBoundingClientRect(),b=el.querySelector('.ws-source-box').getBoundingClientRect();return {width:a.width,height:a.height,left:b.left-a.left,top:b.top-a.top,right:a.right-b.right,bottom:a.bottom-b.bottom}});
    assert.ok([visual.left,visual.top,visual.right,visual.bottom].every(n=>n>=-1),JSON.stringify(visual));
  }
  await checkFrame(1920,1080);
  await featureShot(page,'patogh-widget-canvas');
  const first=await apiRead();
  const offsetRes=await page.context().request.post(origin+'/api/widget-studio/W00/save',{data:{revision:first.revision,config:{...first.config,offsetX:1920,offsetY:-1920}},headers:{'X-Patogh-Widget':'1'}});
  assert.equal(offsetRes.status(),200);
  await page.reload();await preview.locator('strong').waitFor();
  const initial=await apiRead();
  assert.equal(initial.config.offsetX,1920);assert.equal(initial.config.offsetY,-1920);
  await page.waitForFunction(()=>{const el=document.querySelector('.ws-logical-stage iframe');const m=el?.contentDocument?.querySelector('main');if(!m)return false;const r=m.getBoundingClientRect();return r.x>=-1&&r.y>=-1&&r.right<=el.contentWindow.innerWidth+1&&r.bottom<=el.contentWindow.innerHeight+1;});
  await button('کپی لینک خصوصی').waitFor();
  // The fixture is already persisted, so do not write another no-op revision.

  await studio.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor();
  await button('کپی لینک خصوصی').click();
  await page.waitForFunction(()=>navigator.clipboard.readText().then(x=>x.includes('/widget-engine/#')));
  const link=await page.evaluate(()=>navigator.clipboard.readText());
  const width=studio.getByLabel('عرض منبع OBS',{exact:true}),height=studio.getByLabel('ارتفاع منبع OBS',{exact:true});
  await width.fill('۹۰۰');await width.press('Enter');await height.fill('۳۲۰');await height.press('Enter');
  await preview.locator('main').waitFor();
  await page.waitForFunction(()=>{const el=document.querySelector('.ws-logical-stage iframe');return el?.contentWindow?.innerWidth===900&&el?.contentWindow?.innerHeight===320&&el.contentDocument?.querySelector('main')?.style.width==='900px';});
  const unchanged=await apiRead();assert.equal(unchanged.config.width,initial.config.width);assert.equal(unchanged.config.height,initial.config.height);
  await frame.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const rect=await frame.boundingBox(), src=await target.boundingBox();
  await page.mouse.move(src.x+src.width/2,src.y+src.height/2);await page.mouse.down();await page.mouse.move(rect.x+rect.width+25,rect.y+rect.height+25,{steps:5});await page.mouse.up();
  await checkFrame(1920,1080);
  const moved=await sourceBox.evaluate(el=>({x:+el.dataset.x,y:+el.dataset.y,width:+el.dataset.width,height:+el.dataset.height}));
  assert.ok(moved.x+moved.width>1900&&moved.y+moved.height>1060,JSON.stringify(moved));
  await target.press('ArrowRight');await target.press('ArrowDown');await checkFrame(1920,1080);
  await studio.getByRole('button',{name:'وسط صحنه'}).click();
  const handle=studio.getByRole('button',{name:'دستگیرهٔ تغییر عرض و ارتفاع',exact:true});
  await handle.press('ArrowRight');await handle.press('ArrowDown');
  await page.waitForFunction(()=>Number(document.querySelector('input[aria-label="عرض منبع OBS"]')?.value)>900&&Number(document.querySelector('input[aria-label="ارتفاع منبع OBS"]')?.value)>320);
  const beforeResize=+await width.inputValue();
  await frame.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const hb=await handle.boundingBox(),cb=await frame.boundingBox();
  await page.mouse.move(hb.x+hb.width/2,hb.y+hb.height/2);await page.mouse.down();await page.mouse.move(cb.x+cb.width+8,cb.y+cb.height+8,{steps:4});await page.mouse.up();
  assert.ok(+await width.inputValue()>=beforeResize);await checkFrame(1920,1080);
  const finalWidth=+await width.inputValue(), finalHeight=+await height.inputValue();
  await preset.selectOption('1080x1920');await checkFrame(1080,1920);
  await studio.getByLabel('بزرگ‌نمایی روی بوم',{exact:true}).press('End');await checkFrame(1080,1920);
  await target.press('ArrowLeft');await target.press('ArrowUp');await checkFrame(1080,1920);
  await preset.selectOption('custom');
  const customW=studio.getByLabel('عرض بوم پیش‌نمایش',{exact:true}),customH=studio.getByLabel('ارتفاع بوم پیش‌نمایش',{exact:true});
  await customW.fill('1440');await customW.press('Enter');await customH.fill('900');await customH.press('Enter');await checkFrame(1440,900);
  assert.equal(+await width.inputValue(),finalWidth);assert.equal(+await height.inputValue(),finalHeight);
  assert.equal((await apiRead()).config.width,initial.config.width);
  await button('ذخیرهٔ ویجت').click();await studio.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor();
  const saved=await apiRead();assert.equal(saved.config.width,finalWidth);assert.equal(saved.config.height,finalHeight);
  assert.equal(saved.config.offsetX,initial.config.offsetX);assert.equal(saved.config.offsetY,initial.config.offsetY);
  await button('کپی لینک خصوصی').click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),link);
  const live=await browser.newPage({viewport:{width:finalWidth,height:finalHeight},reducedMotion:'reduce'});live.setDefaultTimeout(7500);
  await live.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await live.goto(link);await live.locator('strong').waitFor();
  const readBox=()=>({width:document.querySelector('main').style.width,height:document.querySelector('main').style.height,transform:document.querySelector('main').style.transform});
  assert.deepEqual(await live.evaluate(readBox),await preview.locator('html').evaluate(readBox));
  assert.equal(saved.config.canvasPlacement.width,1440);assert.equal(saved.config.canvasPlacement.height,900);
  const directPosition=await live.locator('main').evaluate(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
  await page.reload();await width.waitFor();assert.equal(+await width.inputValue(),finalWidth);assert.equal(+await height.inputValue(),finalHeight);
  await checkFrame(1440,900);
  const full=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'});full.setDefaultTimeout(7500);
  await full.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  let canvasLink='';
  async function verifyPlaced(w,h,alignment){
    await preset.selectOption(w+'x'+h);await checkFrame(w,h);
    await studio.getByRole('group',{name:'جانمایی سریع'}).getByRole('button',{name:alignment,exact:true}).click();
    await checkFrame(w,h);
    const expected=await sourceBox.evaluate(el=>[+el.dataset.x,+el.dataset.y,+el.dataset.width,+el.dataset.height]);
    const oldRevision=(await apiRead()).revision;
    await button('ذخیرهٔ ویجت').click();await studio.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor();
    const record=await apiRead();assert.ok(record.revision>oldRevision);
    assert.equal(record.config.canvasPlacement.width,w);assert.equal(record.config.canvasPlacement.height,h);
    await button('کپی لینک تمام‌بوم').click();
    await page.waitForFunction(()=>navigator.clipboard.readText().then(x=>x.includes('/widget-engine/?canvas=1#')));
    const copied=await page.evaluate(()=>navigator.clipboard.readText());
    assert.equal(copied.replace('?canvas=1',''),link);
    if(canvasLink)assert.equal(copied,canvasLink);else canvasLink=copied;
    await full.setViewportSize({width:w,height:h});await full.goto(canvasLink);
    const real=full.locator('main[data-output="canvas"]');await real.waitFor();
    await full.waitForFunction(({expected})=>{
      const r=document.querySelector('main[data-output="canvas"]')?.getBoundingClientRect();
      return r&&[r.x,r.y,r.width,r.height].every((x,i)=>Math.abs(x-expected[i])<1.1);
    },{expected});
    const rendered=await real.evaluate(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
    for(let i=0;i<4;i++)assert.ok(Math.abs(rendered[i]-expected[i])<1.1,[rendered,expected]);
    // Text/card scale and geometry also match the logical editor iframe,
    // not a responsive redesign based on the full browser viewport.
    await full.evaluate(()=>document.fonts.ready);await preview.locator('html').evaluate(()=>document.fonts.ready);
    const zoom=await sourceBox.evaluate(el=>+el.dataset.zoom);
    const inner=await preview.locator('#card').evaluate(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
    const actual=await full.locator('#card').evaluate(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]});
    assert.ok(actual.every((value,i)=>Math.abs(value-(inner[i]*zoom+(i<2?expected[i]:0)))<2),JSON.stringify({actual,inner,zoom,expected}));
    if(alignment==='بالا چپ')assert.ok(expected[0]<.01&&expected[1]<.01);
    if(alignment==='پایین راست')assert.ok(Math.abs(expected[0]+expected[2]-w)<.01&&Math.abs(expected[1]+expected[3]-h)<.01);
    await page.reload();await checkFrame(w,h);
    const reopened=await sourceBox.evaluate(el=>[+el.dataset.x,+el.dataset.y,+el.dataset.width,+el.dataset.height]);
    assert.deepEqual(reopened,expected);
  }
  await verifyPlaced(1920,1080,'بالا چپ');
  await verifyPlaced(1080,1920,'پایین راست');
  assert.deepEqual(await live.locator('main').evaluate(el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}),directPosition);
  // A stale client from before this feature must not reset the placement when
  // it changes unrelated settings in its old config shape.
  const current=await apiRead(),oldConfig={...current.config};delete oldConfig.canvasPlacement;
  const oldSave=await page.context().request.post(origin+'/api/widget-studio/W00/save',{data:{revision:current.revision,config:oldConfig},headers:{'X-Patogh-Widget':'1'}});
  assert.equal(oldSave.status(),200);
  assert.deepEqual((await apiRead()).config.canvasPlacement,current.config.canvasPlacement);
  await full.close();await live.close();await page.reload();await checkFrame(1080,1920);
  await page.setViewportSize({width:390,height:844});await checkFrame(1080,1920);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  await button('تمام‌صفحه').click();await page.getByRole('dialog',{name:'پیش‌نمایش بزرگ'}).waitFor();await checkFrame(1080,1920);
  await button('خروج از تمام‌صفحه').click();await checkFrame(1080,1920);
  const beforeQuality=await apiRead();
  async function quality(editor,expectedDpr){
    const widget=editor.locator('.widget-studio');
    await widget.getByRole('button',{name:'بررسی کیفیت ۱۰۰٪',exact:true}).click();
    const dialog=widget.getByRole('dialog',{name:'پیش‌نمایش بزرگ'});
    const output=dialog.locator('.ws-pixel-output');
    await output.waitFor();
    const iframe=output.frameLocator('iframe');await iframe.locator('main').waitFor();
    async function inspectPixels(magnification){
      const result=await output.evaluate(el=>{
        const r=el.getBoundingClientRect(),f=el.querySelector('iframe'),inner=f.getBoundingClientRect();
        return {dpr:+el.dataset.devicePixelRatio,mag:+el.dataset.magnification,output:[+el.dataset.outputWidth,+el.dataset.outputHeight],
          pixelBox:[r.width*devicePixelRatio,r.height*devicePixelRatio],renderedBox:[inner.width*devicePixelRatio,inner.height*devicePixelRatio],
          source:[f.contentWindow.innerWidth,f.contentWindow.innerHeight]};
      });
      assert.equal(result.dpr,expectedDpr);assert.equal(result.mag,magnification);
      assert.deepEqual(result.source,[finalWidth,finalHeight]);
      assert.ok(result.pixelBox.every((value,i)=>Math.abs(value-result.output[i]*magnification)<1.5),JSON.stringify(result));
      assert.ok(result.renderedBox.every((value,i)=>Math.abs(value-result.output[i]*magnification)<1.5),JSON.stringify(result));
    }
    await inspectPixels(1);
    await dialog.getByRole('group',{name:'بزرگ‌نمایی بررسی کیفیت'}).getByRole('button',{name:'۲۰۰٪',exact:true}).click();
    await inspectPixels(2);
    const modes=dialog.getByRole('group',{name:'حالت خروجی برای بررسی'});
    await modes.getByRole('button',{name:'ویجت مستقیم',exact:true}).click();
    await inspectPixels(2);
    assert.deepEqual(await output.evaluate(el=>[+el.dataset.outputWidth,+el.dataset.outputHeight]),[finalWidth,finalHeight]);
    await dialog.getByRole('button',{name:'بازگشت به بوم',exact:true}).click();
    await dialog.locator('.ws-logical-stage[data-frame-width="1080"][data-frame-height="1920"]').waitFor();
    await dialog.getByRole('button',{name:'خروج از تمام‌صفحه'}).click();
    await widget.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor();
  }
  await page.setViewportSize({width:1280,height:900});await quality(page,1);
  const retina=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:2,reducedMotion:'reduce'});
  retina.setDefaultTimeout(7500);
  await retina.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await retina.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await retina.goto(origin+'/app/#/widgets?source=W00');
  await retina.locator('.ws-logical-stage iframe').waitFor();
  await quality(retina,2);await retina.close();
  const afterQuality=await apiRead();
  assert.equal(afterQuality.revision,beforeQuality.revision);
  assert.deepEqual(afterQuality.config,beforeQuality.config);
});

test('curated samples load only for local preview and show realistic synthetic chat, alerts and song metadata', {timeout:35000}, async t=>{
  const app=express();
  app.get('/',(_,res)=>res.send('<main></main>'));
  app.use(express.static('public'));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1024,height:1000},reducedMotion:'reduce'});
  page.setDefaultTimeout(7000);
  const requests=[],errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const u=new URL(r.request().url());
    requests.push(u.pathname);
    return u.origin===origin&&!u.pathname.startsWith('/api/')?r.continue():r.abort();
  });
  await page.goto(origin);
  await page.evaluate(async()=>{
    const {settings}=await import('/widget-engine/registry.mjs');
    window.setupSample=async(id,kind,layer=false,extra={})=>{
      let frame=document.getElementById(id);
      if(!frame){
        frame=document.createElement('iframe');
        frame.id=id;
        frame.width='440';frame.height='820';
        const ready=new Promise(resolve=>frame.onload=resolve);
        frame.src='/widget-engine/?sandbox=demo';
        document.body.append(frame);await ready;
      }
      const config=settings(kind);
      if(kind==='W09')Object.assign(config.layout,{timestamps:true,roles:true});
      frame.contentWindow.postMessage({kind,config,layer,preview:!layer,scenario:'mid',muted:true,eventType:'donation',...extra},location.origin);
    };
  });
  // A scene layer in OBS uses the same shell with preview:false.
  await page.evaluate(()=>window.setupSample('live-layer','W09',true));
  const live=page.frameLocator('#live-layer');
  await live.getByText('منتظر نخستین پیام').waitFor({state:'attached'});
  assert.equal(await live.locator('b').isVisible(),false);
  assert.ok(!requests.includes('/widget-samples/fixtures.mjs'));
  assert.equal(await live.locator('.chat-line').count(),0);
  await page.evaluate(()=>document.getElementById('live-layer').remove());

  await page.evaluate(()=>window.setupSample('preview','W09'));
  const preview=page.frameLocator('#preview');
  await preview.getByText('DEMO',{exact:true}).waitFor();
  await preview.locator('.chat-line').first().waitFor();
  const visible=await preview.locator('.chat-line').allTextContents();
  assert.ok(visible.length>=3);
  assert.ok(visible.some(t=>/[A-Za-z]{3}/.test(t)));
  assert.ok(visible.some(t=>/[آ-ی]/.test(t)));
  assert.ok((await preview.locator('time').count())>=2);
  assert.ok(requests.includes('/widget-samples/fixtures.mjs'));

  await page.evaluate(()=>window.setupSample('preview','W01',false,{test:true,eventType:'donation'}));
  await preview.getByText('TEST',{exact:true}).waitFor();
  assert.match(await preview.locator('strong').innerText(),/حمایت/);
  assert.match(await preview.locator('#sub').innerText(),/۱۸۵|185/);
  await page.evaluate(()=>window.setupSample('preview','W23',false,{test:false}));
  await preview.locator('#sub').filter({hasText:'چراغ‌های خیالی'}).waitFor();
  assert.ok(!requests.some(path=>path.startsWith('/api/')));
  assert.deepEqual(errors,[]);
});

test('complete catalog auto-cycles real samples gently, keeps explicit play and saves only original theme',{timeout:150000},async t=>{
  const slug='FixtureFlowGallery',id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run(slug,slug,Date.now()).lastInsertRowid;
  const app=express();app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));app.use(express.static('public'));app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:'خطای آزمون'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const errors=[],writes=[],outside=[];
  async function open(page,kind,touch=false){
    page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>{if(r.method()!=='GET'&&r.url().includes('/api/widget-studio/'))writes.push(r.url());});
    await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
    await page.route('**/*',r=>{if(new URL(r.request().url()).origin===origin)return r.continue();outside.push(r.request().url());return r.abort()});
    await page.goto(origin+'/app/#/widgets');
    const widget=page.locator('[data-widget="'+kind+'"]');
    if(touch)await widget.tap();else await widget.click();
    const grid=page.locator('.wh-theme-grid');await grid.locator('.wh-card').first().waitFor();
    return grid;
  }
  const {collectionFor}=await import('../app-src/src/pages/widgetStudio/design/themes.mjs');
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'no-preference'});
  const grid=await open(page,'W09');
  const card=grid.locator('article').first(),canvas=card.locator('.wh-canvas'),sample=card.frameLocator('iframe');
  assert.equal(await grid.locator('article').count(),collectionFor('W09').length);
  assert.equal(await page.getByRole('button',{name:'پیشنهادی',exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:/نمایش همه|مشاهدهٔ همهٔ تم‌های/}).count(),0);
  assert.equal(await page.getByRole('button',{name:'همهٔ تم‌ها',exact:true}).getAttribute('aria-pressed'),'true');
  assert.equal(await grid.locator('iframe').count()<await grid.locator('article').count(),true);
  await card.locator('iframe').waitFor();
  // Deliberately park the mouse outside the catalogue. Automatic animation
  // must occur without hover or keyboard focus and use actual renderer flows.
  await page.mouse.move(2,2);
  await page.evaluate(()=>{
    const grid=document.querySelector('.wh-theme-grid');
    const ids=[...grid.querySelectorAll('.wh-canvas[data-in-view=true][data-variant-count]')]
      .filter(el=>Number(el.dataset.variantCount)>1).map(el=>el.closest('article').dataset.previewTheme);
    window.autoProof={ids,seen:new Set(),max:0};
    const record=()=>{
      const state=window.autoProof;
      state.max=Math.max(state.max,grid.querySelectorAll('iframe[data-auto-running=true]').length);
      for(const el of grid.querySelectorAll('.wh-canvas[data-in-view=true]'))
        if(el.dataset.variant!=='theme')state.seen.add(el.closest('article').dataset.previewTheme);
    };
    record();new MutationObserver(record).observe(grid,{attributes:true,subtree:true,attributeFilter:['data-variant','data-auto-running','data-in-view']});
  });
  await page.waitForFunction(()=>{
    for(const canvas of document.querySelectorAll('.wh-theme-grid .wh-canvas[data-variant]:not([data-variant=theme])')){
      const main=canvas.querySelector('iframe')?.contentDocument?.querySelector('main');
      if(main?.dataset.chatFlow===canvas.dataset.variant&&main.querySelector('.chat-line'))return true;
    }
    return false;
  });
  await page.waitForFunction(()=>window.autoProof.ids.length>=2&&window.autoProof.ids.every(id=>window.autoProof.seen.has(id)),{},{timeout:30000});
  assert.equal(await page.evaluate(()=>window.autoProof.max),1);
  assert.equal(await grid.locator('iframe[data-running=true]').count(),0);
  await featureShot(page,'patogh-widget-catalog');
  // Explicit keyboard button play overrides its own auto phase rather than
  // selecting/saving the theme; other previews stay bounded and independent.
  const play=card.getByRole('button',{name:/پخش نمونهٔ/});
  await play.focus();await page.keyboard.press('Enter');
  await card.locator('iframe[data-running=true]').waitFor();
  await card.locator('.wh-canvas[data-variant=stack]').waitFor();
  await sample.locator('main[data-chat-flow=stack] .chat-line').first().waitFor();
  const design=await sample.locator('main').getAttribute('data-design');
  await card.locator('.wh-canvas[data-variant=strip]').waitFor();
  await sample.locator('main[data-chat-flow=strip] .chat-line').first().waitFor();
  assert.equal(await sample.locator('main').getAttribute('data-design'),design);
  assert.equal(await card.locator('iframe[data-auto-running=true]').count(),0);
  assert.equal(await grid.locator('iframe[data-running=true]').count(),1);
  assert.ok(await grid.locator('iframe[data-auto-running=true]').count()<=1);
  await featureShot(page,'patogh-widget-horizontal');
  // Offscreen cards unmount and stop even though all theme shells exist.
  await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
  await card.locator('iframe').waitFor({state:'detached'});
  assert.equal(await grid.locator('article').count(),collectionFor('W09').length);
  await card.scrollIntoViewIfNeeded();
  await card.locator('iframe').waitFor();
  // Reduced motion makes every auto sample static; explicit button still
  // advances actual layout one click at a time.
  await page.emulateMedia({reducedMotion:'reduce'});
  await grid.locator('iframe[data-auto-running=true]').waitFor({state:'detached'});
  await card.locator('.wh-canvas[data-variant=theme]').waitFor();
  await page.waitForTimeout(1800);
  assert.equal(await grid.locator('iframe[data-running=true],iframe[data-auto-running=true]').count(),0);
  await play.click();
  await card.locator('.wh-canvas[data-variant=stack]').waitFor();
  await sample.locator('main.static[data-chat-flow=stack] .chat-line').first().waitFor();
  await play.click();
  await card.locator('.wh-canvas[data-variant=strip]').waitFor();
  await sample.locator('main.static[data-chat-flow=strip] .chat-line').first().waitFor();
  // Category and search still operate on the full catalog including archive.
  await page.getByRole('button',{name:'آرشیو',exact:true}).click();
  assert.equal(await grid.locator('article').count(),collectionFor('W09').filter(t=>t.group==='پالت‌های قدیمی').length);
  await page.getByRole('button',{name:'همهٔ تم‌ها',exact:true}).click();
  await page.locator('.wh-search input').fill('art-game-clutch');
  assert.equal(await grid.locator('.wh-card[data-theme="art-game-clutch"]').count(),1);
  assert.deepEqual(writes,[]);
  await page.close();

  // Auto progress and event variation are actual synthetic renderer outputs,
  // not label swaps. New tabs are closed before starting the next observed UI.
  const goalPage=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'no-preference'});
  const goals=await open(goalPage,'W05');
  assert.equal(await goals.locator('article').count(),collectionFor('W05').length);
  await goalPage.mouse.move(2,2);
  await goalPage.waitForFunction(()=>{
    for(const el of document.querySelectorAll('.wh-theme-grid .wh-canvas[data-variant=end]')){
      const main=el.querySelector('iframe')?.contentDocument?.querySelector('main');
      if(main?.dataset.completed==='true')return true;
    }
    return false;
  },{},{timeout:30000});
  assert.ok(await goals.locator('iframe[data-auto-running=true]').count()<=1);
  await goalPage.close();

  const alertPage=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'no-preference'});
  const alerts=await open(alertPage,'W01');
  assert.equal(await alerts.locator('article').count(),collectionFor('W01').length);
  await alertPage.mouse.move(2,2);
  await alertPage.waitForFunction(()=>{
    const pattern={follow:/دنبال/,sub:/ساب/,raid:/آمد/,gift:/هدیه/};
    for(const el of document.querySelectorAll('.wh-theme-grid .wh-canvas[data-variant]')){
      const re=pattern[el.dataset.variant];
      const title=el.querySelector('iframe')?.contentDocument?.querySelector('main strong')?.textContent;
      if(re?.test(title||''))return true;
    }
    return false;
  },{},{timeout:30000});
  await alertPage.close();

  const pollPage=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'no-preference'});
  await open(pollPage,'W19');
  await pollPage.mouse.move(2,2);
  await pollPage.waitForFunction(()=>{
    for(const el of document.querySelectorAll('.wh-theme-grid .wh-canvas[data-variant=end]')){
      if(el.querySelector('iframe')?.contentDocument?.querySelector('#sub')?.textContent.includes('پایان رأی‌گیری'))return true;
    }
    return false;
  },{},{timeout:30000});
  await pollPage.close();
  assert.deepEqual(writes,[]);

  const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'no-preference'});
  const mGrid=await open(mobile,'W38',true),mCard=mGrid.locator('article').first();
  const mPlay=mCard.getByRole('button',{name:/پخش نمونهٔ/});
  assert.equal(await mGrid.locator('article').count(),collectionFor('W38').length);
  // A play control can remain visibly tappable while its canvas has just
  // passed above the mobile viewport and the iframe is still near-mounted.
  // Previously this cancelled the new manual preview immediately.
  const mCanvas=mCard.locator('.wh-canvas');
  await mCanvas.scrollIntoViewIfNeeded();
  await mCard.locator('.wh-canvas[data-in-view=true][data-ready=true]').waitFor();
  await mCanvas.evaluate(el=>window.scrollBy(0,el.getBoundingClientRect().bottom-3));
  await mCard.locator('.wh-canvas[data-in-view=false][data-ready=true]').waitFor();
  assert.ok(await mPlay.evaluate(el=>el.getBoundingClientRect().top>=0&&el.getBoundingClientRect().bottom<=innerHeight));
  await mPlay.tap();await mCard.locator('iframe[data-running=true]').waitFor();
  await mCard.locator('.wh-canvas[data-in-view=true]').waitFor();
  await mobile.evaluate(()=>window.dispatchEvent(new Event('scroll')));
  await mCard.locator('.wh-canvas[data-variant=stack]').waitFor();
  await mCard.frameLocator('iframe').locator('main[data-chat-flow=stack] .chat-line').first().waitFor();
  assert.equal(await mGrid.locator('iframe[data-running=true]').count(),1);
  assert.ok(await mGrid.locator('iframe').count()<await mGrid.locator('article').count(),'offscreen catalog frames must not mount');
  assert.equal(await mobile.locator('.ws-screen').count(),0,'preview button does not open editor');
  await mPlay.tap();await mGrid.locator('iframe[data-running=true]').waitFor({state:'detached'});
  assert.deepEqual(writes,[]);
  // Auto variants must never affect the chosen theme/config or the OBS link.
  const theme=await mCard.locator('.wh-card').getAttribute('data-theme');
  await mCard.locator('.wh-card').tap();
  await mobile.locator('.ws-screen iframe').waitFor();
  await mobile.locator('.widget-studio').getByRole('tab',{name:'چیدمان',exact:true}).click();
  await mobile.locator('.widget-studio').getByRole('button',{name:'خودکار',exact:true}).waitFor();
  assert.equal(await mobile.locator('.widget-studio').getByRole('button',{name:'خودکار',exact:true}).getAttribute('aria-pressed'),'true');
  assert.ok(theme);
  assert.ok(writes.every(url=>url.endsWith('/W38/open')));
  assert.deepEqual(errors,[]);
});

test('widget Data tab saves real chat badge preferences and renders live and preview roles', {timeout:55000}, async t=>{
  const id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run('DataFixture','DataFixture',Date.now()).lastInsertRowid;
  db.prepare('INSERT INTO stream_sessions(channel_id,started_at) VALUES(?,?)').run(id,Date.now()-60000);
  const app=express();
  app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));
  app.use(express.static('public'));
  app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug:'DataFixture'},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:'خطای آزمون'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});page.setDefaultTimeout(7500);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const studio=page.locator('.widget-studio'),button=name=>studio.getByRole('button',{name,exact:true});
  const mode=name=>studio.getByRole('tab',{name,exact:true});
  const apiRead=async()=>await (await page.context().request.get(origin+'/api/widget-studio/W09')).json();
  const toggle=async(name,value)=>{
    const el=studio.getByRole('switch',{name,exact:true});await el.waitFor();
    if((await el.getAttribute('aria-checked'))!==String(value))await el.click();
  };
  await page.goto(origin+'/app/#/widgets?source=W09');await mode('داده').click();
  await toggle('نمایش نشان‌های نقش‌ها',true);
  await toggle('نمایش نشان استریمر مهمان',false);
  await toggle('نمایش نشان استریمر مهمان',true);
  await toggle('نمایش نشان تاپ چتر',true);
  await studio.getByLabel('شیوهٔ نمایش نشان').selectOption('both');
  await toggle('ساعت پیام',true);
  const preview=studio.frameLocator('.ws-screen iframe');
  await preview.locator('.chat-role[data-badge="top_chatter"] .chat-badge-icon').waitFor();
  await preview.locator('.chat-role[data-badge="top_chatter"] .chat-badge-label').waitFor();
  const guestPreview=preview.locator('.chat-role[data-badge="guest_streamer"]');
  await guestPreview.locator('.chat-badge-icon').waitFor();
  await guestPreview.locator('.chat-badge-label').waitFor();
  assert.equal(await guestPreview.first().evaluate(el=>getComputedStyle(el).color),'rgb(198, 151, 255)');
  if(process.env.PB_FEATURE_SHOTS)await page.screenshot({path:process.env.PB_FEATURE_SHOTS+'/widget-data-chat.png',fullPage:true});
  await button('ذخیرهٔ ویجت').click();
  await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
  const saved=await apiRead();assert.equal(saved.config.layout.showGuestStreamer,true);assert.equal(saved.config.layout.showTopChatter,true);assert.equal(saved.config.layout.badgeMode,'both');
  await page.reload();await mode('داده').click();
  assert.equal(await studio.getByRole('switch',{name:'نمایش نشان تاپ چتر',exact:true}).getAttribute('aria-checked'),'true');
  assert.equal(await studio.getByLabel('شیوهٔ نمایش نشان').inputValue(),'both');
  const link=await page.request.post(origin+'/api/widget-studio/W09/link',{headers:{'X-Patogh-Widget':'1'},data:{}});
  assert.ok(link.ok());const {url}=await link.json();
  const source=await browser.newPage({viewport:{width:640,height:640}});
  await source.goto(new URL(url,origin).href,{waitUntil:'domcontentloaded'});
  require('../server/channels').recordKnownStreamer(id+9900,'viewer_fixture_badge','viewer_fixture_badge');
  await require('../server/webhooks').onChat(require('../server/channels').getChannel(id),{
    message_id:'badge-fixture',content:'پیام آزمایشی',created_at:new Date().toISOString(),
    sender:{user_id:id+9900,username:'viewer_fixture_badge',identity:{badges:[{type:'subscriber'}]}}
  });
  const top=source.locator('.chat-role[data-badge="top_chatter"]');
  await top.locator('.chat-badge-icon').waitFor();
  await top.locator('.chat-badge-label').waitFor();
  await source.locator('.chat-role[data-badge="subscriber"]').waitFor();
  const guestSource=source.locator('.chat-role[data-badge="guest_streamer"]');
  await guestSource.locator('.chat-badge-icon').waitFor();
  await guestSource.locator('.chat-badge-label').waitFor();
  assert.equal(await guestSource.evaluate(el=>getComputedStyle(el).color),'rgb(198, 151, 255)');
  assert.equal(await source.locator('.chat-role[data-badge="broadcaster"]').count(),0);
  await source.reload();
  await guestSource.locator('.chat-badge-label').waitFor();
  await toggle('نمایش نشان‌های نقش‌ها',false);
  await studio.getByLabel('شیوهٔ نمایش نشان').selectOption('icon');
  await button('ذخیرهٔ ویجت').click();
  await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
  assert.equal((await apiRead()).config.layout.roles,false);
  await source.locator('.chat-role[data-badge="subscriber"]').waitFor({state:'detached'});
  await top.locator('.chat-badge-label').waitFor({state:'detached'});
  await top.locator('.chat-badge-icon').waitFor();
  await guestSource.locator('.chat-badge-label').waitFor({state:'detached'});
  await guestSource.locator('.chat-badge-icon').waitFor();
  await studio.getByLabel('شیوهٔ نمایش نشان').selectOption('text');
  await button('ذخیرهٔ ویجت').click();
  await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
  await guestSource.locator('.chat-badge-label').waitFor();
  await guestSource.locator('.chat-badge-icon').waitFor({state:'detached'});
  await toggle('نمایش نشان استریمر مهمان',false);
  await button('ذخیرهٔ ویجت').click();
  await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
  await guestSource.waitFor({state:'detached'});
  await top.locator('.chat-badge-label').waitFor();
  await page.goto(origin+'/app/#/widgets?source=W01');await mode('داده').click();
  if(process.env.PB_FEATURE_SHOTS)await page.screenshot({path:process.env.PB_FEATURE_SHOTS+'/widget-data-alert.png',fullPage:true});
});

require("./widget-font-browser.cjs");
require("./gradient-browser.cjs");

test('liquid glass is an independent appearance finish saved to the actual source', {timeout:65000}, async t=>{
  const name='LiquidFixture';
  const id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run(name,name,Date.now()).lastInsertRowid;
  const app=express();
  app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));
  app.use(express.static('public'));
  app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug:name},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:'خطای آزمون'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});page.setDefaultTimeout(10000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const studio=page.locator('.widget-studio');
  await page.goto(origin+'/app/#/widgets?source=W00');
  const preview=studio.frameLocator('.ws-screen iframe');
  await preview.locator('strong').waitFor();
  await studio.getByRole('tab',{name:'ظاهر',exact:true}).click();
  const on=studio.getByRole('button',{name:/لیکویید گلس/});
  const read=async()=>await (await page.context().request.get(origin+'/api/widget-studio/W00')).json();
  const original=(await read()).config;
  assert.equal(await on.getAttribute('aria-pressed'),'false');
  await on.click();
  await preview.locator('main[data-liquid=true] #liquid-surface').waitFor();
  const range=studio.getByLabel('غلظت شیشه',{exact:true});
  await range.fill('88');
  const edge=studio.getByLabel('درخشش لبهٔ شیشه',{exact:true});
  await edge.fill('65');
  await studio.getByRole('button',{name:'انعکاس کوتاه هنگام ورود',exact:true}).click();
  const inspected=async(frame)=>await frame.locator('#card').evaluate(card=>{
    const stage=card.closest('main'),glass=card.querySelector('#liquid-surface');
    const c=getComputedStyle(card),g=getComputedStyle(glass);
    return {radius:c.borderRadius,clip:c.clipPath,surface:stage.style.getPropertyValue('--surface'),
      edge:stage.style.getPropertyValue('--liquid-edge'),active:stage.dataset.liquid,
      sheen:stage.dataset.sheen,background:g.backgroundImage,blur:c.backdropFilter,animation:g.animationName};
  });
  await preview.locator('main[data-liquid=true]').waitFor();
  let p=await inspected(preview);
  assert.equal(p.edge,'0.65');assert.equal(p.surface.slice(-2),'e0');assert.equal(p.sheen,'false');
  assert.match(p.background,/radial-gradient/);assert.equal(p.animation,'none');
  await featureShot(page,'widget-liquid-glass-editor');
  await studio.getByRole('button',{name:'ذخیرهٔ ویجت',exact:true}).click();
  await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
  const saved=(await read()).config;
  assert.deepEqual(saved.decor.liquidGlass,{enabled:true,opacity:88,edge:65,blur:6,sheen:true});
  for(const key of ['theme','skin','style','shape','frame','animation','layout','textColor','bgColor'])assert.deepEqual(saved[key],original[key],key);
  const link=await page.request.post(origin+'/api/widget-studio/W00/link',{headers:{'X-Patogh-Widget':'1'},data:{}});
  assert.ok(link.ok());const {url}=await link.json();
  const source=await browser.newPage({viewport:{width:640,height:240},reducedMotion:'reduce'});
  source.on('pageerror',e=>errors.push(e.message));
  await source.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await source.goto(new URL(url,origin).href,{waitUntil:'domcontentloaded'});
  await source.locator('main[data-liquid=true] #liquid-surface').waitFor();
  assert.deepEqual(await inspected(source),p);
  // The same source remains transparent and has visible optical treatment over
  // light, dark and busy synthetic backgrounds without sampling external OBS layers.
  for(const [name,bg] of [['dark','#10151f'],['light','#f8f8f8'],['busy','repeating-linear-gradient(45deg,#2a596f 0 12px,#f0cea5 12px 24px)']]){
    await source.locator('html').evaluate((html,bg)=>{html.style.minHeight='100vh';html.style.background=bg},bg);
    assert.equal((await inspected(source)).edge,'0.65');
    if(name==='busy')assert.match(await source.locator('html').evaluate(e=>getComputedStyle(e).backgroundImage),/repeating-linear-gradient/);
    await featureShot(source,'widget-liquid-glass-'+name);
  }
  await source.reload();await source.locator('main[data-liquid=true] #liquid-surface').waitFor();
  assert.deepEqual(await inspected(source),p);
  await page.reload();await studio.getByRole('tab',{name:'ظاهر',exact:true}).click();
  assert.equal(await on.getAttribute('aria-pressed'),'true');
  assert.equal(await range.inputValue(),'88');
  await on.click();await preview.locator('main[data-liquid=false]').waitFor();
  await studio.getByRole('button',{name:'ذخیرهٔ ویجت',exact:true}).click();
  await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
  await source.reload();await source.locator('main[data-liquid=false]').waitFor();
  assert.equal(await source.locator('#liquid-surface').isVisible(),false);
  assert.deepEqual(errors,[]);
});

test('social W46 widget switches static, simultaneous and rotating accounts in actual saved OBS source', {timeout:75000},async t=>{
  const id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run('SocialFixture','SocialFixture',Date.now()).lastInsertRowid;
  const app=express();
  app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));
  app.use(express.static('public'));
  app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug:'SocialFixture'},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:'خطای آزمون'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});page.setDefaultTimeout(10000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const studio=page.locator('.widget-studio'),button=name=>studio.getByRole('button',{name,exact:true});
  const apiRead=async()=>await (await page.context().request.get(origin+'/api/widget-studio/W46')).json();
  const save=async()=>{await button('ذخیرهٔ تغییرات').click();await studio.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor()};
  await page.goto(origin+'/app/#/widgets?source=W46');await studio.getByRole('tab',{name:'داده',exact:true}).click();
  const preview=studio.frameLocator('.ws-screen iframe');
  await preview.locator('.social-row').waitFor();
  assert.match(await preview.locator('.social-row').innerText(),/نمونه/);
  // No sample is sent to the real source before an account is explicitly saved.
  let link=await page.request.post(origin+'/api/widget-studio/W46/link',{headers:{'X-Patogh-Widget':'1'},data:{}});
  assert.ok(link.ok());const {url}=await link.json();
  const source=await browser.newPage({viewport:{width:720,height:240},reducedMotion:'reduce'});
  source.on('pageerror',e=>errors.push(e.message));
  await source.goto(new URL(url,origin).href,{waitUntil:'domcontentloaded'});
  await source.locator('main').waitFor({state:'hidden'});
  assert.equal(await source.locator('.social-row').count(),0);
  for(let i=1;i<=2;i++)await button('افزودن حساب اجتماعی').click();
  await studio.getByLabel('نام کاربری حساب 1',{exact:true}).fill('@fixture_only');
  await studio.getByLabel('نام نمایشی حساب 1',{exact:true}).fill('کانال نمونه');
  await studio.getByLabel('پلتفرم حساب 2',{exact:true}).selectOption('telegram');
  await studio.getByLabel('نام کاربری حساب 2',{exact:true}).fill('@fixture_group');
  await studio.getByLabel('نام نمایشی حساب 2',{exact:true}).fill('گروه نمونه');
  await button('هم‌زمان').click();
  await preview.locator('.social-handle').filter({hasText:'@fixture_only'}).waitFor();
  await preview.locator('.social-handle').filter({hasText:'@fixture_group'}).waitFor();
  assert.equal(await preview.locator('.social-row').count(),2);
  if(process.env.PB_FEATURE_SHOTS)await page.screenshot({path:process.env.PB_FEATURE_SHOTS+'/patogh-social-widget.png'});
  await save();
  await source.locator('.social-handle').filter({hasText:'@fixture_only'}).waitFor();
  await source.locator('.social-handle').filter({hasText:'@fixture_group'}).waitFor();
  assert.equal(await source.locator('.social-row').count(),2);
  const persisted=await apiRead();
  assert.equal(persisted.config.options.socialMode,'هم‌زمان');
  assert.equal(persisted.config.options.socialAccounts[1].platform,'telegram');
  await page.reload();await studio.getByRole('tab',{name:'داده',exact:true}).click();
  assert.equal(await studio.getByLabel('نام کاربری حساب 2',{exact:true}).inputValue(),'@fixture_group');
  await button('انتقال حساب 2 به بالا').click();
  await button('تکی').click();
  await preview.locator('.social-handle').filter({hasText:'@fixture_group'}).waitFor();
  await save();
  await source.locator('.social-handle').filter({hasText:'@fixture_only'}).waitFor({state:'detached'});
  assert.equal(await source.locator('.social-handle').innerText(),'@fixture_group');
  await button('چرخشی').click();
  await studio.getByLabel('فاصلهٔ تغییر حساب').fill('2');
  await studio.getByLabel('حرکت بین حساب‌ها').selectOption('لغزش');
  await save();
  await source.locator('.social-handle').filter({hasText:'@fixture_only'}).waitFor();
  await source.locator('.social-handle').filter({hasText:'@fixture_group'}).waitFor();
  assert.equal(await source.locator('.social-list').getAttribute('data-transition'),'بدون حرکت');
  await studio.getByRole('switch',{name:'نمایش نشان پلتفرم',exact:true}).click();
  await save();await source.locator('.social-icon').waitFor({state:'detached'});
  await studio.getByLabel('پلتفرم حساب 1',{exact:true}).selectOption('platform');
  await studio.getByRole('switch',{name:'نمایش نشان پلتفرم',exact:true}).click();
  await button('تکی').click();await save();
  const kick=source.locator('.social-row[data-platform=platform] img.social-brand');
  await kick.waitFor();assert.equal(await kick.getAttribute('src'),'/img/brand/kick-logo.svg');
  await kick.evaluate(img=>img.decode());
  assert.ok(await kick.evaluate(img=>img.naturalWidth>0&&Math.abs(img.naturalWidth/img.naturalHeight-3)<.1));
  await studio.getByRole('button',{name:'بازگشت به کتابخانه',exact:true}).click();
  await page.locator('[data-widget=W46]').click();
  const first=page.locator('.wh-theme-grid article').first();
  await first.locator('iframe').waitFor();
  await first.getByRole('button',{name:/پخش نمونهٔ/}).click();
  await first.locator('.wh-canvas[data-variant=social-group]').waitFor({timeout:15000});
  await first.frameLocator('iframe').locator('.social-list[data-mode="هم‌زمان"]').waitFor();
  assert.deepEqual(errors,[]);
});


test('seasonal widget remains visible in selected Studio samples outside the scheduled live dates', {timeout:30000}, async t=>{
  const {settings}=require('../public/widget-engine/registry.mjs');
  const app=express();
  app.get('/season-preview',(_req,res)=>res.send('<iframe src="/widget-engine/?sandbox=demo" style="width:640px;height:360px"></iframe>'));
  app.use(express.static('public'));
  const config=settings('W37');
  config.reducedMotion='on';
  config.options.firstDay='1400/01/01';config.options.lastDay='1400/01/03';
  app.get('/api/widget-source/events',(_req,res)=>{
    res.set('Content-Type','text/event-stream');
    res.write('data: '+JSON.stringify({type:'snapshot',kind:'W37',revision:1,config,stream:{live:true}})+'\n\n');
    res.flushHeaders();
  });
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const preview=await browser.newPage({viewport:{width:1000,height:650}});
  await preview.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await preview.goto(origin+'/season-preview');
  const send=scenario=>preview.evaluate(({config,scenario})=>document.querySelector('iframe').contentWindow.postMessage({kind:'W37',config,scenario,muted:true,test:false},location.origin),{config,scenario});
  await send('mid');
  const main=preview.frameLocator('iframe').locator('main[data-kind=W37]');
  await main.waitFor({state:'visible'});
  await preview.frameLocator('iframe').getByText('DEMO',{exact:true}).waitFor();
  await send('empty');await main.waitFor({state:'hidden'});
  await send('mid');await main.waitFor({state:'visible'});
  // The same date range still suppresses the real browser source. A selected
  // preview must not relax the stream's schedule or invent a live event.
  const source=await browser.newPage({viewport:{width:640,height:360}});
  await source.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await source.goto(origin+'/widget-engine/#'+'a'.repeat(43),{waitUntil:'domcontentloaded'});
  await source.locator('main').waitFor({state:'attached'});
  await source.waitForFunction(()=>document.querySelector('main').style.width==='1920px');
  assert.equal(await source.locator('main').isVisible(),false);
  await source.close();
});

test('catalog and editor recover a dropped renderer load without changing saved widget settings', {timeout:45000}, async t=>{
  const slug='FixturePreviewRecovery',id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run(slug,slug,Date.now()).lastInsertRowid;
  const app=express();app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));app.use(express.static('public'));app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:'خطای آزمون'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  const writes=[];page.on('request',r=>{if(r.method()!=='GET'&&r.url().includes('/api/widget-studio/'))writes.push(r.url())});
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  let dropped=false,droppedTheme='';
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url());
    if(url.origin!==origin)return r.abort();
    if(url.pathname==='/widget-engine/render.mjs'&&!dropped){
      // Initial Hub cards now load previews too. Interrupt the specific
      // theme-grid renderer that this regression verifies, not a Hub card.
      const embed=await r.request().frame().frameElement().catch(()=>null);
      const theme=embed&&await embed.evaluate(el=>el.closest('.wh-theme-grid article')?.dataset.previewTheme).catch(()=>null);
      if(theme){dropped=true;droppedTheme=theme;return r.abort();}
    }
    return r.continue();
  });
  await page.goto(origin+'/app/#/widgets');
  await page.locator('[data-widget="W09"]').click();
  await page.locator('.wh-theme-grid iframe').first().waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll('.wh-theme-grid iframe')].some(f=>f.contentDocument?.querySelector('main[data-kind=W09]')));
  assert.ok(dropped&&droppedTheme,'the local module request was deliberately interrupted');
  const recovered=page.locator('article[data-preview-theme="'+droppedTheme+'"]');
  await recovered.frameLocator('iframe').locator('main[data-kind=W09] .chat-line').first().waitFor({timeout:12000});
  assert.equal(await recovered.locator('.wh-preview-unavailable').count(),0);
  assert.deepEqual(writes,[],'passive recovery must never mutate the widget source');
  await page.close();

  // The single editor iframe also fails silently on a broken module request.
  // It retries at most once, reports the failure, and offers a user retry.
  const editor=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  await editor.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  let fail=true,attempts=0;
  await editor.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin!==origin)return r.abort();
    if(url.pathname==='/widget-engine/render.mjs'){
      attempts++;
      if(fail)return r.abort();
    }
    return r.continue();
  });
  await editor.goto(origin+'/app/#/widgets?source=W09');
  const view=editor.locator('.widget-studio');
  const unavailable=view.getByText('پیش‌نمایش بارگذاری نشد؛ تنظیمات ویجت دست‌نخورده است.',{exact:true});
  await unavailable.waitFor({timeout:14000});
  assert.equal(attempts,2,'one initial attempt and one automatic retry only');
  const before=await (await editor.context().request.get(origin+'/api/widget-studio/W09')).json();
  await editor.waitForTimeout(1800);assert.equal(attempts,2);
  fail=false;
  await view.getByRole('button',{name:'تلاش دوباره برای پیش‌نمایش',exact:true}).click();
  await view.frameLocator('.ws-screen iframe').locator('main[data-kind=W09] .chat-line').first().waitFor({timeout:12000});
  await unavailable.waitFor({state:'hidden'});
  const after=await (await editor.context().request.get(origin+'/api/widget-studio/W09')).json();
  assert.deepEqual(after.config,before.config);
  assert.equal(after.revision,before.revision);
});

test('chat overflow preserves requested readable type across original and themed layouts; canvas origin is pixel aligned',{timeout:55000},async t=>{
  const app=express();app.use(express.static('public'));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:640,height:330},reducedMotion:'reduce'});
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const results=[];
  for(const [kind,theme,flow,newestFirst] of [
    ['W09','inherit','original',true],['W09','studio-pixel','original',false],
    ['W38','art-cherry','original',true],['W38','art-arcade','original',false],
    ['W09','inherit','stack',true],['W38','inherit','strip',false],
    ['W09','inherit','splitcard',true],['W38','inherit','tiles',false]
  ]){
    await page.goto(origin+'/widget-engine/?sandbox=demo');
    await page.evaluate(async({kind,theme,flow,newestFirst})=>{
      const m=await import('/widget-engine/registry.mjs');
      const c=m.settings(kind,{});
      const config={...c,theme,width:640,height:330,textSize:36,font:'Estedad',layout:{...c.layout,chatFlow:flow,newestFirst},options:{...c.options,limit:12},reducedMotion:'on'};
      window.postMessage({kind,config,scenario:'empty',muted:true,eventType:'chat'},location.origin);
    },{kind,theme,flow,newestFirst});
    await page.locator('main[data-kind="'+kind+'"]').waitFor({state:'attached'});
    await page.evaluate(async kind=>{
      for(let i=0;i<10;i++){
        window.postMessage({kind,relay:true,muted:true,event:{id:'fixture-quality-'+i,kind:'chat',source:'platform',at:Date.now()+i,actor:{displayName:'کاربر نمونه '+i},message:'این پیام نمونه برای بررسی وضوح متن فارسی در چت است '+i}},location.origin);
        await new Promise(r=>setTimeout(r,20));
      }
      await document.fonts.ready;
    },kind);
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('.chat-message')).some(n=>/[9۹]/.test(n.textContent)));
    const measured=await page.evaluate(()=>{
      const m=document.querySelector('main'),c=document.querySelector('#card');
      const b=m.getBoundingClientRect();return{size:parseFloat(m.style.fontSize),render:m.dataset.renderedTextSize,transform:getComputedStyle(m).transform,x:b.x,y:b.y,scroll:c.scrollHeight,height:c.clientHeight,rows:[...document.querySelectorAll('.chat-message')].map(el=>el.textContent)};
    });
    results.push({kind,theme,flow,size:measured.size});
    assert.ok(measured.size>=30,JSON.stringify({kind,theme,flow,measured}));
    assert.equal(measured.render,measured.size+'px');
    assert.equal(measured.transform,'none');
    assert.equal(measured.x,0);assert.equal(measured.y,0);
    assert.ok(measured.scroll<=measured.height+1,JSON.stringify(measured));
    assert.ok(measured.rows.some(x=>/[9۹]/.test(x)),JSON.stringify(measured));
  }
  console.log('Quality font sizes:',JSON.stringify(results));
});

test('initial Hub rotates actual supported widget samples only when visible and never saves them',{timeout:65000},async t=>{
  const slug='FixtureHubShowroom',id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run(slug,slug,Date.now()).lastInsertRowid;
  const app=express();app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));app.use(express.static('public'));app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:'خطای آزمون'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'no-preference'});
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  const writes=[],errors=[];
  page.on('request',r=>{if(r.method()!=='GET'&&r.url().includes('/api/widget-studio/'))writes.push(r.url())});
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/app/#/widgets');
  await page.bringToFront();
  const chat=page.locator('.wh-hub-preview[data-preview-kind=W09]');
  const chatCanvas=chat.locator('.wh-canvas[data-in-view=true][data-ready=true]');
  await chatCanvas.waitFor({timeout:20000});
  await chat.frameLocator('iframe').locator('main[data-kind=W09] .chat-line').first().waitFor({timeout:12000});
  const initialTheme=await chat.getAttribute('data-preview-theme');
  await page.waitForFunction(theme=>document.querySelector('.wh-hub-preview[data-preview-kind=W09]')?.dataset.previewTheme!==theme,initialTheme,{timeout:12000});
  await chat.frameLocator('iframe').locator('main[data-kind=W09]').waitFor();
  const pause=page.getByRole('button',{name:'توقف تغییر خودکار',exact:true});
  await pause.click();
  const pausedStep=await chat.getAttribute('data-preview-step');
  await page.waitForTimeout(8200);
  assert.equal(await chat.getAttribute('data-preview-step'),pausedStep);
  await page.getByRole('button',{name:'ادامهٔ نمونه‌ها',exact:true}).click();
  await page.waitForFunction(step=>document.querySelector('.wh-hub-preview[data-preview-kind=W09]')?.dataset.previewStep!==step,pausedStep,{timeout:12000});
  // Scroll a far-away sample into view. The old live source must be torn down.
  const social=page.locator('.wh-hub-preview[data-preview-kind=W46]');
  await social.scrollIntoViewIfNeeded();
  await social.frameLocator('iframe').locator('main[data-kind=W46]').waitFor({timeout:12000,state:'attached'});
  await chat.locator('iframe').waitFor({state:'detached',timeout:8000});
  const offscreenStep=await chat.getAttribute('data-preview-step');
  await page.waitForTimeout(8200);
  assert.equal(await chat.getAttribute('data-preview-step'),offscreenStep);
  await page.emulateMedia({reducedMotion:'reduce'});
  await chat.scrollIntoViewIfNeeded();
  await chatCanvas.waitFor({timeout:10000});
  const staticStep=await chat.getAttribute('data-preview-step');
  await page.waitForTimeout(8200);
  assert.equal(await chat.getAttribute('data-preview-step'),staticStep);
  assert.ok(await page.getByRole('button',{name:'توقف تغییر خودکار',exact:true}).isDisabled());
  await page.locator('button[data-widget=W09]').click();
  await page.locator('.wh-theme-grid [data-theme]').first().waitFor();
  assert.ok(await page.locator('.wh-theme-grid [data-theme]').count()>20);
  assert.deepEqual(writes,[]);
  assert.deepEqual(errors,[]);
});
