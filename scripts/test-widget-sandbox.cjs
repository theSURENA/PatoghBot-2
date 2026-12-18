// CHROME_BIN=/usr/bin/chromium node --test scripts/test-widget-sandbox.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const { chromium } = require('playwright-core');

test('custom code is limited to display data and cannot hang the host', { timeout: 75000 }, async (t) => {
  const app = express();
  app.get('/', (_, res) => res.set('Content-Security-Policy', "default-src 'self'").send('<main></main>'));
  app.get('/widget-engine/sandbox.html', require('../server/widget-sandbox'));
  app.use('/widget-engine', express.static('public/widget-engine'));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ timeout: 40000, executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const forbidden = [];
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname === '/private') {
      forbidden.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(origin);
  await page.evaluate(async () => {
    document.cookie = 'fixture=ViewerOne';
    localStorage.setItem('fixture', 'ViewerOne');
    const { mountSandbox } = await import('/widget-engine/sandbox.js');
    window.mount = (customJs) => {
      window.box?.destroy();
      window.errors = [];
      window.alerts = [];
      window.box = mountSandbox(document.querySelector('main'), {
        customJs,
        initialText: 'زیرنویس',
        customCss: '#output { color: #E0A040; background-image: url(/private); }',
        settings: { title: 'درود' },
        session: { counters: { views: 2 } },
        onAlert: (alert) => window.alerts.push(alert),
        onError: (error) => window.errors.push(error),
      });
    };
  });
  const frame = page.frameLocator('iframe');
  const output = frame.locator('#output');
  await page.evaluate(() => {
    window.mount(`
      Patogh.on('event', async event => {
        const checks = [
          () => document.cookie, () => window.parent, () => localStorage.fixture,
          () => fetch('${location.origin}/private'), () => fetch('https://example.invalid/private'),
          () => new Worker('blob:null/unknown'),
        ];
        let blocked = 0;
        for (const check of checks) try { await check(); } catch { blocked++; }
        if (event.raw || event.actor.token) throw Error();
        Patogh.render.text(Patogh.settings.get().title + blocked + ':' + Patogh.counter.increment('views'));
        for(let i=0;i<30;i++) Patogh.alerts.push({kind:'custom', payload:{message:event.message}});
      });
    `);
    window.box.emit({ kind: 'custom', message: 'پیام', raw: { private: true }, actor: { token: true } });
  });
  assert.equal(await page.locator('iframe').getAttribute('sandbox'), 'allow-scripts');
  await output.getByText('درود6:3').waitFor();
  assert.equal(await output.evaluate((el) => getComputedStyle(el).color), 'rgb(224, 160, 64)');
  assert.deepEqual(await page.evaluate(() => window.alerts), [
    { kind: 'custom', payload: { message: 'پیام' } },
  ]);
  assert.deepEqual(forbidden, []);
  assert.equal(await output.evaluate(() => document.referrer), '');
  assert.equal(
    await output.evaluate(() => {
      try {
        return document.cookie;
      } catch (error) {
        return error.name;
      }
    }),
    'SecurityError',
  );
  for (const [code, message] of [
    ['\nthrow Error()', 'خط ۲'],
    [
      'Patogh.render.tick(() => { const start = performance.now(); while (performance.now() - start < 55) {} });',
      'کند است',
    ],
    ['while (true) {}', 'کند است'],
  ]) {
    await page.evaluate((code) => window.mount(code), code);
    await page.waitForFunction((text) => window.errors[0]?.includes(text), message);
  }
  await page.evaluate(() => window.mount('Patogh.render.text("<b>درود</b>")'));
  await output.getByText('<b>درود</b>').waitFor();
  await page.evaluate(() => window.mount(''));
  await output.getByText('زیرنویس').waitFor();
  assert.equal(await output.evaluate(async () => (await document.fonts.load('18px Dastkhat')).length), 1);
  await page.evaluate(() => window.box.emit({ kind: 'custom' }, 'آزمایش'));
  await output.getByText('آزمایش').waitFor();
  await page.evaluate(() => window.box.setText('پایان'));
  await output.getByText('پایان').waitFor();
  await page.evaluate(() => window.box.destroy());
  assert.equal(await page.locator('iframe').count(), 0);
});
