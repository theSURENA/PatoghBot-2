const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const express = require('express');
const { once } = require('node:events');
test(
  'raid handoff rejects account changes and supports blocked clipboard access without extensions',
  { timeout: 40000 },
  async (t) => {
    const owner = 'demo_test_owner',
      target = 'demo_test_destination';
    let active = owner;
    const app = express();
    app.use('/app', express.static('public/app'));
    app.use('/api', (req, res) => {
      if (req.path === '/me')
        return res.json({
          authenticated: true,
          role: 'owner',
          channel: { slug: owner },
          account_connected: true,
          settings: { bot_mod_status: 'verified' },
        });
      if (req.path === '/raids')
        return res.json({
          owner: active,
          checked_at: Date.now(),
          stale: false,
          items: [{ slug: target, viewers: 10, title: 'پخش تست', category: 'بازی' }],
        });
      res.json({ items: [], widgets: [], counters: {}, chat: [], status: {} });
    });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    const origin = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1250, height: 875 } });
    let chats = 0;
    await page.route('**/*', (r) => {
      if (r.request().url() === 'https://kick.com/popout/' + owner + '/chat') {
        chats++;
        return r.fulfill({ contentType: 'text/html', body: '<textarea>draft</textarea>' });
      }
      return new URL(r.request().url()).origin === origin ? r.continue() : r.abort();
    });
    await page.goto(origin + '/app/#/raids');
    await page.evaluate(() => {
      window.attempts = [];
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.attempts.push(text);
            if (window.attempts.length === 1) throw new Error('needs gesture');
          },
        },
      });
    });
    const go = page.getByRole('button', { name: 'انتخاب مقصد رید' });
    await go.click();
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    await go.click();
    active = 'fixture_other_owner';
    await page.getByText(/کانال یا پخش زندهٔ مقصد تأیید نشد/).waitFor({ timeout: 10000 });
    assert.equal(chats, 0);
    assert.deepEqual(await page.evaluate(() => window.attempts), []);
    active = owner;
    await page.getByRole('button', { name: 'بازگشت به فهرست' }).click();
    await go.click();
    await page.getByText(/مرورگر اجازهٔ کپی نداد/).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'کپی فرمان', exact: true }).click();
    await page.getByText(/فرمان کپی شد/).waitFor();
    assert.equal(await page.frameLocator('iframe').locator('textarea').inputValue(), 'draft');
    assert.equal(chats, 1);
    assert.deepEqual(await page.evaluate(() => window.attempts), ['/raid ' + target, '/raid ' + target]);
  },
);

test('OBS source setup stays visible but never requests a private redeem link in demo or moderator mode',{timeout:30000},async t=>{
  const app=express();let calls=0;
  app.use('/app',express.static('public/app'));app.use('/api',(req,res)=>{
    if(req.path==='/channel-points/source')calls++;
    if(req.path==='/me')return res.json({authenticated:true,role:'moderator',permissions:{points:true},channel:{id:1234,slug:'fixture_source_channel'},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],counters:{},chat:[],status:{}});
  });
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const moderator=await browser.newPage({viewport:{width:1360,height:850}});
  await moderator.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await moderator.goto(origin+'/app/#/channel-points');
  const button=moderator.getByRole('button',{name:'کپی لینک OBS',exact:true});
  await button.waitFor();
  assert.ok(await button.isDisabled());
  assert.ok((await moderator.locator('.redeem-source-card').boundingBox()).height<=120,'compact moderator source');
  await moderator.getByText('دریافت لینک خصوصی OBS فقط برای صاحب کانال است.',{exact:false}).waitFor();
  assert.equal(await moderator.locator('#redeem-private-link').count(),0);
  const demo=await browser.newPage({viewport:{width:1360,height:850}});
  await demo.addInitScript(()=>localStorage.setItem('patogh_demo_session','1'));
  await demo.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.pathname==='/api/me')return r.fulfill({json:{authenticated:false}});
    return url.origin===origin?r.continue():r.abort();
  });
  await demo.goto(origin+'/app/#/channel-points');
  const demoButton=demo.getByRole('button',{name:'کپی لینک OBS',exact:true});
  await demoButton.waitFor();
  assert.ok(await demoButton.isDisabled());
  const card=demo.locator('.redeem-source-card');
  assert.ok((await card.boundingBox()).height<=90,'compact demo source uses one desktop row');
  await demo.getByText('در حالت نمایشی هیچ لینکی ساخته نمی‌شود.',{exact:false}).waitFor();
  assert.equal(calls,0);
});
