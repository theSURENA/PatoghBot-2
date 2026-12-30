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
    await button('کپی لینک خصوصی').click();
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
    await mode('ساده').click();
    const input = studio.getByLabel('عنوان روی تصویر');
    const title = 'درود به پاتوق';
    await input.fill(title);
    await preview.filter({ hasText: title }).waitFor();
    assert.notEqual(await source.locator('strong').textContent(), title);
    await button('ذخیرهٔ ویجت').click();
    await source.locator('strong').filter({ hasText: title }).waitFor();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').waitFor();
    await page.reload();
    await mode('ساده').click();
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
    for (const tab of ['ظاهر', 'رفتار', 'تست', 'داده']) {
      await mode(tab).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    }
    await mode('ساده').click();
    failSave = true;
    await input.fill('خوش آمدید');
    await button('ذخیرهٔ تغییرات').click();
    await button('تلاش مجدد').waitFor();
    assert.equal(await input.inputValue(), 'خوش آمدید');
    failSave = false;
    await page.reload();
    await mode('ساده').click();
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
    await mode('ساده').click();
    await input.fill('');
    await studio.getByLabel('متن کوتاه', { exact: true }).fill('');
    await preview.filter({ hasText: 'هنوز پیامی نداریم' }).waitFor();
    await mode('رفتار').click();
    await studio.getByRole('switch', { name: 'حالت سبک' }).click();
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
    assert.equal(available.length,46);
    assert.equal(new Set(available).size,46);
    assert.ok(await studio.getByRole('navigation',{name:'دستهٔ ویجت'}).isVisible());
    assert.equal(await studio.locator('.wh-widget-main[data-widget=W09]').count(),1);
    assert.ok(!available.includes('W17e')); // Retired, existing URLs remain readable.
    for (const id of ['W00','W01','W05','W09','W17a']) assert.ok(available.includes(id));
    await studio.getByPlaceholder('جست‌وجوی ویجت، مثلاً چت یا Goal').fill('alert');
    assert(await studio.locator('[data-widget=W01]').isVisible());
    await studio.getByPlaceholder('جست‌وجوی ویجت، مثلاً چت یا Goal').fill('');
    await shot('catalog');
    await studio.locator('[data-widget=W09]').click();
    await button('گیمینگ').click();
    await studio.locator('.wh-more').click();
    assert.equal(await studio.locator('[data-theme^="art-game-"]').count(),27);
    // Previews mount only near the viewport. Expanding the gallery scrolls to the bottom.
    await studio.locator('[data-theme=art-game-clutch]').scrollIntoViewIfNeeded();
    await studio.frameLocator('[data-theme=art-game-clutch] iframe').locator('main[data-game=clutch] .chat-line').first().waitFor();
    await button('تصویری و کاراکتری').click();
    await studio.locator('.wh-more').click();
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
    assert.equal(await studio.getByLabel('هدف',{exact:true}).count(),0);
    assert.equal(await studio.getByRole('switch',{name:'نمایش ویجت در حالت خالی'}).count(),1);
    assert.equal(await studio.getByLabel('منطقهٔ زمانی').count(),0);
    await button('بازگشت به کتابخانه').click();
    await open('W09');
    await theme('amber');
    await button('حالت قبلی').click();
    const chatFrame=studio.frameLocator('.ws-screen iframe');
    await chatFrame.locator('main[data-chat-flow=""] .chat-line').first().waitFor();
    await studio.getByLabel('رنگ نام',{exact:true}).fill('#00ff00');
    await studio.getByRole('switch',{name:'بدون قاب پیام'}).click();
    await chatFrame.locator('main[data-plain=true][data-name-color=true] .chat-line').first().waitFor();
    assert.equal(await chatFrame.locator('.chat-author').first().evaluate(el=>getComputedStyle(el).color),'rgb(0, 255, 0)');
    assert.equal(await chatFrame.locator('.chat-line').first().evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
    await mode('داده').click();
    assert.equal(await studio.getByLabel('پیشوند',{exact:true}).count(),0);
    assert.equal(await studio.getByRole('switch',{name:/پنهان کردن فرمان/}).count(),0);
    assert.equal(await studio.getByLabel('صدای پیش‌فرض رویداد').count(),0);
    assert.equal(await studio.getByText('صدا و پالایش پیام',{exact:true}).count(),0);
    await mode('رفتار').click();
    await studio.getByText('صدا و پیش‌شنیدن',{exact:true}).click();
    assert.equal(await studio.getByLabel('صدای پیش‌فرض رویداد').count(),1);
    await mode('ساده').click();
    await button('خودکار').click();
    assert.equal(await button('خودکار').getAttribute('aria-pressed'),'true');
    await button('ذخیرهٔ تغییرات').click();
    await page.getByText('ذخیره شد و از سرور بازخوانی شد.').first().waitFor();
    await page.reload();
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
    for (let i = 1; i <= 45; i++) {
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
    assert.equal(new Set([...available,...tools]).size,54);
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
        if(quick)await mode('ساده').click();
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
