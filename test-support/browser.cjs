require('./offline.cjs');
const {featureShot}=require('./feature-shots.cjs');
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
    if (req.path === '/me') return res.json({ authenticated: true, channel: { slug: 'studio' }, account_connected: true, settings: {bot_mod_status:'verified'} });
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
    const custom=page.getByRole('tab',{name:/دستورهای سفارشی/});
    if(section==='commands')await custom.click();
    const form = page.locator('form').filter({ has: page.getByPlaceholder(placeholder) });
    await form.getByPlaceholder(placeholder).fill(name);
    await form.locator('textarea').fill(message);
    const saved = page.waitForResponse(r => r.url() === origin + '/api/' + section && r.request().method() === 'POST');
    await form.locator('button[type="submit"]').click();
    assert.equal((await saved).status(), 200);
    await page.getByText(message, { exact: true }).first().waitFor();
    await page.reload();
    if(section==='commands')await custom.click();
    await page.getByText(message, { exact: true }).first().waitFor();
    if(section==='commands'){
      await page.getByRole('button',{name:'تایمرها',exact:true}).first().click();
      await page.waitForURL(origin+'/app/#/timers');
      await page.getByPlaceholder('مثلاً یادآور دیسکورد').waitFor();
      await page.reload();
      await page.getByPlaceholder('مثلاً یادآور دیسکورد').waitFor();
      await page.goBack();
      await page.waitForURL(origin+'/#/commands');
      await custom.click();
      await page.getByText(message,{exact:true}).first().waitFor();
    }
  }
  assert.deepEqual(errors, []);
});

test('owner onboarding and saved settings survive reload in two independent channels', { timeout: 60000 }, async t => {
  const app = express();
  app.use('/app', express.static('public/app'));
  app.use(express.json());
  let down = false;
  const card = () => [
    { id: 'kick', title: 'Kick', state: 'ok' },
    { id: 'telegram', title: 'تلگرام', state: 'ok' },
    { id: 'donofa', title: 'Donofa', state: down ? 'down' : 'ok' },
  ];
  app.get('/api/dashboard', (_, res) => res.json({ connection_card: card() }));
  app.get('/api/dashboard/connections', (_, res) => res.json({ card: card() }));
  app.use('/api', (req, res, next) => {
    if (['/me', '/setup', '/chat/chatroom', '/chat/status','/connection/verify'].includes(req.path)) return next();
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
    await page.getByText('اتصال حساب استریم',{exact:true}).waitFor();
    db.prepare('UPDATE channels SET access_token=? WHERE id=?').run('fixture',id);
    await page.reload();
    await page.getByText('/mod PATOGHbot', { exact: true }).first().waitFor();
    await page.getByText('شناسه ثبت شده است.', { exact: false }).first().waitFor();
    if (process.env.PB_SCREEN_DIR) await page.waitForTimeout(650);
    if (process.env.PB_SCREEN_DIR) await page.screenshot({ path: process.env.PB_SCREEN_DIR + '/dashboard-' + width + '.png' });
    await page.goto(origin + '/app/#/settings');
    await page.getByText('راه‌اندازی کانال', {exact:true}).waitFor();
    assert.equal(await page.locator('form input[type=text]').count(), 0);
    db.prepare('UPDATE channels SET access_token = ? WHERE id = ?').run('fixture', id);
    require('../server/channels').updateSettings(id, {bot_mod_status:'verified'});
    await page.reload();
    await page.locator('.studio-shell,form input[type=text]').first().waitFor();
    assert.equal(await page.getByText('راه‌اندازی کانال', {exact:true}).count(), 0);
    const field = page.locator('form input[type=text]').nth(1);
    const template = 'درود {donor} ' + id;
    await field.fill(template);
    const read = page.waitForResponse(r => r.url() === origin + '/api/me');
    await page.locator('button[form="patogh-settings-form"]').click();
    assert.equal((await (await read).json()).donation_thanks_text, template);
    await page.reload();
    await page.locator('form input[type=text]').nth(1).waitFor();
    await page.waitForFunction(expected => document.querySelectorAll('form input[type=text]')[1]?.value === expected, template);
    assert.equal(lookups, 1);
    assert.equal(db.prepare('SELECT chatroom_id FROM channels WHERE id = ?').get(id).chatroom_id, room);
    down = true;
    await page.goto(origin + '/app/#/dashboard');
    const warning = page.locator('section.glass-card').filter({ has: page.getByRole('heading', { name: 'اتصال‌هایی که به بررسی نیاز دارند' }) });
    await warning.getByText('Donofa', { exact: true }).waitFor();
    assert.equal(await warning.locator('button').count(), 1);
    down = false;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await warning.waitFor({ state: 'detached' });
    await page.getByText('رویدادهای اخیر', { exact: true }).first().waitFor();
    await page.close();
  }
});

test('Persian landing demos are local, responsive and respect seasonal and motion settings', { timeout: 60000 }, async t => {
  const app = express();
  app.use('/app', express.static('public/app'));
  app.get('/', (_, res) => res.sendFile('public/app/index.html', { root: process.cwd() }));
  app.get('/api/yalda', (req, res) => res.json({ enabled: req.headers['x-season'] === 'on' }));
  app.use('/api', (_, res) => res.json({ authenticated: false }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  for (const width of [390, 1440]) {
    const mobile = width < 600;
    const page = await browser.newPage({
      viewport: { width, height: 844 }, isMobile: mobile, hasTouch: mobile,
      extraHTTPHeaders: { 'x-season': mobile ? 'on' : 'off' },
      reducedMotion: mobile ? 'reduce' : 'no-preference',
    });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(origin);
    const intro = page.locator('.signal-hero');
    await intro.waitFor();
    await page.waitForFunction(() => document.querySelector('.broadcast-scene img')?.naturalWidth > 0);
    assert.equal(await intro.locator('h1').textContent(), 'اتاق کنترل استریم');
    assert.match(await intro.innerText(), /پخش آزمایشی/);
    assert.equal(await intro.locator('.lp-hero-actions .lp-cta').count(), 1);
    assert.doesNotMatch(await intro.innerText(), /kick|بدون VPN|@/i);
    assert.doesNotMatch(await page.locator('main').innerText(), /ویجت|صف آهنگ|کاکپیت/);
    const writes = [];
    page.on('request', req => { if (req.method() === 'POST') writes.push(req.url()); });
    if (process.env.PB_SCREEN_DIR) {
      await page.waitForTimeout(700);
      await page.screenshot({path:process.env.PB_SCREEN_DIR+'/intro-'+width+'.png'});
    }
    assert.equal(await intro.locator('img[src*="patogh-desk"]').count(), 0);
    const mixer = intro.locator('.level-mixer button');
    assert.equal(await mixer.count(), 2);
    for(const button of await mixer.all()) {
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'),'false');
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'),'true');
    }
    const tour = page.locator('#lp-features');
    await tour.getByRole('button',{name:'۳ روز'}).click();
    assert.equal(await tour.locator('.pb-days button').count(),3);
    await tour.getByRole('button',{name:'هدف حمایت'}).click();
    await tour.locator('.tour-goal button').click();
    assert.match(await tour.locator('.ob-gauge').innerText(),/۷۰٪/);
    await tour.getByRole('button',{name:'همراه تلگرام'}).click();
    await tour.locator('.tour-phone button').click();
    await tour.locator('[role=status]').waitFor();
    await page.evaluate(()=>scrollTo(0,0));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    if (mobile) {
      await page.locator('.yalda-hero').waitFor();
      assert.equal(await intro.locator('.broadcast-scene img').evaluate(el => el.getAnimations().length), 0);
      await page.locator('.lp-menu-toggle').tap();
      await page.locator('#lp-mobile-nav').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('#lp-mobile-nav').waitFor({ state:'hidden' });
      await page.locator('.yalda-hero-fal').tap();
      await page.locator('#yalda-fal-dialog').waitFor();
      await page.keyboard.press('Escape');
      await page.locator('#yalda-fal-dialog').waitFor({ state:'hidden' });
    } else {
      assert.equal(await page.locator('.yalda-hero').count(), 0);
      await page.mouse.wheel(0, 360);
      await page.waitForFunction(() => scrollY > 200);
    }
    const room = page.locator('#lp-preview');
    const pin = room.locator('.lp-wb-pin-btn[aria-pressed=false]').first();
    await pin.click();
    assert.equal(await room.locator('.lp-wb-msg.is-pinned').count(),1);
    await room.locator('.preview-notice').getByText('پیام پین شد').waitFor();
    const chapter = async i => {
      const tab = room.locator('.console-bar button').nth(i);
      await tab.click();
      assert.equal(await tab.getAttribute('aria-pressed'),'true');
      assert.equal(await room.locator('.console-bar [aria-pressed=true]').count(),1);
    };
    await chapter(1);
    await room.locator('.lp-wb-donate-actions .lp-wb-action-btn').click();
    assert.equal(await room.getByRole('progressbar').getAttribute('aria-valuenow'),'75');
    await room.locator('.preview-notice').getByText('حمایت تازه از دونوفا').waitFor();
    await room.locator('.lp-wb-ghost-btn').click();
    assert.equal(await room.getByRole('progressbar').getAttribute('aria-valuenow'),'65');
    await chapter(2);
    await room.locator('.lp-wb-reward-footer .lp-wb-action-btn').click();
    await room.getByText('تکرار',{exact:true}).waitFor();
    await chapter(0);
    await room.locator('.lp-wb-compose input').fill('سلام پاتوق');
    await room.locator('.lp-wb-compose input').press('Enter');
    await room.getByText('سلام پاتوق',{exact:true}).waitFor();
    assert.deepEqual(writes, []);
    assert.equal(await page.evaluate(() => localStorage.getItem('patogh_demo_session')), null);
    if (process.env.PB_SCREEN_DIR) await page.screenshot({path:process.env.PB_SCREEN_DIR+'/home-'+width+'.png', fullPage:true});
    await page.locator('.lp-faq-trigger[aria-expanded=false]').first().click();
    await page.locator('.lp-faq-answer').first().waitFor();
    await page.locator('.lp-closing .lp-cta').click();
    await page.waitForURL('**/#/login');
    assert.deepEqual(errors, []);
    await page.close();
  }
});

test('Awards switches to the ballot on Tehran time, then retires both links', async t => {
  const app = express();
  app.use('/app', express.static('public/app'));
  app.use('/api', (_, res) => res.json({authenticated:false}));
  const server = app.listen(0, '127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page = await browser.newPage({reducedMotion:'reduce'});
  page.setDefaultTimeout(5000);
  await page.clock.install({time:new Date('2026-12-31T17:29:00Z')});
  await page.goto('http://127.0.0.1:'+server.address().port+'/app/');
  await page.getByRole('timer',{name:'تا شروع رأی‌گیری نهایی'}).waitFor();
  await page.clock.fastForward(61000);
  await page.getByRole('timer',{name:'تا پایان رأی‌گیری نهایی'}).waitFor();
  assert.equal(await page.locator('.awards-go').getAttribute('href'),'https://theoneawards.com/vote');
  await page.clock.fastForward(14*86400000);
  await page.locator('.awards').waitFor({state:'detached'});
  assert.equal(await page.locator('.awards-link').count(),0);
  assert.equal(await page.locator('#lp-preview').count(),1);
});

test('public copy stays clean in every login mode, FAQ, public tab, HTML shell and metadata', { timeout: 90000 }, async t => {
  const fs = require('node:fs');
  const { publicCopy, hasAccessClaim } = require('../server/public-copy');
  const app = express();
  app.use('/app', express.static('public/app'));
  app.use('/img', express.static('public/img'));
  app.get(['/', '/blog', '/calendar'], (_, res) => res.sendFile('public/app/index.html', { root: process.cwd() }));
  app.get('/api/watch/fixture-pb', (_, res) => res.json({channel:'fixture-pb', top:[{username:'pb_demo_04',minutes:73,streak:3,points:42}]}));
  app.use('/api', (_, res) => res.json({ authenticated: false, enabled: false, items: [], profiles: [] }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 845 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const samples = [];
  function check(label, copy) {
    assert.ok(copy.trim(), label);
    assert.doesNotMatch(copy, /kick|vpn/i, label);
    assert.equal(hasAccessClaim(copy), false, label);
    assert.equal(publicCopy(copy), copy, label);
    samples.push(copy.trim());
  }
  async function snapshot(label, html) {
    // Include folded answers and accessible labels. Exclude implementation
    // details such as URLs, CSS identifiers, JS and OAuth provider codes.
    const copy = await page.evaluate(source => {
      const doc = source ? new DOMParser().parseFromString(source, 'text/html') : document;
      const body = doc.body.cloneNode(true);
      body.querySelectorAll('style,script').forEach(node => node.remove());
      const attributes = ['aria-label', 'title', 'alt', 'placeholder', 'data-title'];
      // Only the exact official brand image's accessible name is exempt;
      // the rest of the public copy is still subject to the original rules.
      const values = [...doc.querySelectorAll(attributes.map(a => '[' + a + ']').join(','))]
        .flatMap(el => attributes.map(a => a === 'alt' && el.matches('img[src="/img/brand/kick-logo.svg"]') && el.getAttribute(a) === 'Kick' ? '' : el.getAttribute(a)).filter(Boolean));
      const meta = [...doc.querySelectorAll('meta[content]')].map(el => el.content);
      return [doc.title, ...meta, ...values, body.textContent].join('\n').replace(/[ \t]+/g, ' ').replace(/\n\s*\n/g, '\n');
    }, html);
    check(label, copy);
  }
  const shells = ['index.html', 'app-src/index.html', 'widgets-src/index.html',
    'public/app/index.html', 'public/widgets/index.html', ...fs.readdirSync('public').filter(f => f.endsWith('.html')).map(f => 'public/' + f)];
  for (const path of shells) await snapshot(path, fs.readFileSync(path, 'utf8'));
  const catalog = JSON.parse(fs.readFileSync('public/features.json', 'utf8'));
  check('catalog', [...catalog.groups, ...catalog.features].flatMap(f => [f.name_fa, f.note_fa]).join('\n'));
  await page.goto(origin);
  await page.locator('.lp-faq-trigger').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('.signal-copy h1').textContent(), 'اتاق کنترل استریم');
  await snapshot('landing + FAQ');
  const questions=page.locator('.lp-faq-trigger');
  for(let i=0;i<await questions.count();i++){
    const question=questions.nth(i);
    if(await question.getAttribute('aria-expanded')!=='true') await question.click();
    await page.locator('.lp-faq-answer').first().waitFor();
    await snapshot('FAQ answer '+i);
  }
  for (const [route, group, count] of [['login', 'روش ورود', 2], ['public', 'بخش‌های عمومی', 9]]) {
    await page.goto(origin + '/#/' + route);
    const login = route === 'login';
    const choices = login ? page.getByRole('tablist', {name:group}).getByRole('tab') :
      page.getByRole('combobox', {name:group}).locator('option');
    await choices.first().waitFor({state:'attached'});
    assert.equal(await choices.count(),count);
    for (let i=0;i<count;i++) {
      if(login){
        await choices.nth(i).click();
        assert.equal(await choices.nth(i).getAttribute('aria-selected'),'true');
      }else{
        const id=await choices.nth(i).getAttribute('value');
        await page.getByRole('combobox',{name:group}).selectOption(id);
        await page.waitForURL(id==='calendar'||id==='blog' ? '**/'+id : '**/#/public?tab='+id);
        assert.equal(await page.locator('.public-sections [aria-current=page]').innerText(),await choices.nth(i).textContent());
      }
      await snapshot(route + ' ' + i);
    }
  }
  await page.goto(origin + '/app/?channel=fixture-pb#/public?tab=leaderboard');
  await page.getByText('۷۳ دقیقه', {exact:true}).waitFor();
  await page.getByText('استریک ۳ روز', {exact:true}).waitFor();
  await page.getByText('۴۲ سکه', {exact:true}).waitFor();
  await snapshot('shared watch board');
  await page.goto(origin + '/app/?auth=failed#/login');
  await page.getByRole('alert').filter({hasText:'ورود کامل نشد'}).waitFor();
  await page.goto(origin + '/#/dashboard');
  await page.getByRole('tablist', {name:'روش ورود'}).waitFor();
  await page.goto(origin + '/#/support');
  await page.getByPlaceholder('جستجو در راهنما...').waitFor();
  await snapshot('support');
  await page.goto(origin + '/#/not-found');
  await page.locator('h1').waitFor();
  await snapshot('404');
  if (process.env.PB_COPY_AUDIT) fs.writeFileSync(process.env.PB_COPY_AUDIT, samples.join('\n') + '\n');
  t.diagnostic(samples.length + ' copy samples including ' + shells.length + ' HTML shells');
});


test('public learning hub and Jalali calendar persist canonical routes and hide unpublished articles', {timeout:60000}, async t=>{
  const store=require('../server/admin-store'), schedule=require('../server/assistant/store');
  const {isPublicResourcePath}=require('../server/public-resource-routes');
  const publicHelp=require('../server/routes').publicHelpArticles;
  const first=store.createHelpArticle({title:'آموزش آزمایشیِ مسیر',category:'آموزش آزمایشی',content:'راهنمای کاربردی برای این آزمایش.\nدستور /mod PATOGHbot',enabled:true});
  const hidden=store.createHelpArticle({title:'پیش‌نویس پنهان',category:'آزمایش',content:'نباید در سایت دیده شود',enabled:false});
  t.after(()=>{store.deleteHelpArticle(first.id);store.deleteHelpArticle(hidden.id)});
  if(process.env.PB_FEATURE_SHOTS){
    for(const [title,category,content] of [
      ['راه‌اندازی ویجت در OBS','ویجت‌ها','از تنظیمات ویجت لینک خصوصی را کپی کنید و در OBS به‌عنوان Browser Source اضافه کنید.'],
      ['راه‌اندازی اولین استریم','شروع کار','پس از اتصال حساب Kick، دسترسی مدیریت ربات را در چت بررسی کنید.'],
      ['مدیریت پاداش‌های چنل‌پوینت','چنل‌پوینت','برای هر پاداش عنوان، هزینه و رنگ دلخواه را انتخاب کنید.'],
    ]){
      const article=store.createHelpArticle({title,category,content,enabled:true});
      t.after(()=>store.deleteHelpArticle(article.id));
    }
  }

  const fixture=94633, fixtureSlug='fixture_cal_94633';
  db.prepare('INSERT INTO channels(id,slug,username,created_at) VALUES(?,?,?,?)').run(fixture,fixtureSlug,fixtureSlug,Date.now());
  const due=Date.now()+120000;
  const event=schedule.add(fixture,'calendar','پخش آزمایشی تقویم',due);
  t.after(()=>schedule.change(fixture,event,'done'));
  if(process.env.PB_FEATURE_SHOTS){
    for(const [title,delta,eventType,game] of [
      ['شب مسابقات دوستانه',86400e3,'competition','شوتر رقابتی'],
      ['استریم ویژه آخر هفته',2*86400e3,'special','گفت‌وگو و گیم'],
      ['برنامه مشترک استریمرها',3*86400e3,'shared','گیم گروهی'],
    ]){
      const extra=schedule.add(fixture,'calendar',title,due+delta,{eventType,game,language:'فارسی'});
      t.after(()=>schedule.change(fixture,extra,'done'));
    }
  }

  const app=express();
  app.use('/app',express.static('public/app'));
  app.get('/api/help-faq',publicHelp);
  app.get('/api/calendar',(_,res)=>res.json(schedule.publicBoard()));
  app.use('/api',(_,res)=>res.json({authenticated:false,items:[],profiles:[]}));
  app.get('*',(req,res)=>req.path==='/'||isPublicResourcePath(req.path)?res.sendFile('public/app/index.html',{root:process.cwd()}):res.sendStatus(404));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await page.goto(origin);
  const nav=page.getByRole('navigation',{name:'منوی اصلی'});
  await nav.getByRole('link',{name:'آموزش',exact:true}).click();
  await page.waitForURL(origin+'/blog');
  await page.getByRole('heading',{name:'هر پخش، یک قدم حرفه‌ای‌تر'}).waitFor();
  await page.getByRole('link',{name:'مطالعهٔ آموزش آزمایشیِ مسیر'}).waitFor();
  await featureShot(page,'patogh-blog');
  await page.getByRole('searchbox',{name:'جست‌وجوی نوشته‌های آموزشی'}).fill('آموزش آزمایشی');
  await page.getByRole('link',{name:'مطالعهٔ آموزش آزمایشیِ مسیر'}).click();
  await page.waitForURL(origin+'/blog/'+first.id);
  await page.getByRole('heading',{name:first.title}).waitFor();
  assert.ok(await page.getByText('راهنمای کاربردی برای این آزمایش.').isVisible());
  await page.reload();
  await page.getByRole('heading',{name:first.title}).waitFor();
  await page.goBack();await page.waitForURL(origin+'/blog');
  await page.goto(origin+'/blog/'+hidden.id);
  await page.getByText('این نوشته در دسترس نیست.').waitFor();
  assert.equal(await page.getByText(hidden.content).count(),0);
  await page.goto(origin+'/#/public?tab=calendar');
  await page.waitForURL(origin+'/calendar');
  await page.getByText('تقویم پخش‌های فارسی',{exact:true}).waitFor();
  await page.getByText('پخش آزمایشی تقویم',{exact:true}).waitFor();
  await featureShot(page,'patogh-calendar');
  await page.getByRole('textbox',{name:'جست‌وجوی تقویم'}).fill('پخش آزمایشی تقویم');
  await page.getByText('پخش آزمایشی تقویم',{exact:true}).waitFor();
  const chosen=page.locator('.calendar-grid button').filter({has:page.locator('small')}).first();
  await chosen.click();
  assert.equal(await chosen.getAttribute('aria-pressed'),'true');
  await page.getByRole('button',{name:'ماه بعد',exact:true}).click();
  await page.getByText('برای این ماه برنامه‌ای با فیلتر انتخابی پیدا نشد.').waitFor();
  await page.getByRole('button',{name:'ماه قبل',exact:true}).click();
  await page.getByText('پخش آزمایشی تقویم',{exact:true}).waitFor();
  for(const width of [1280,390]){
    await page.setViewportSize({width,height:845});
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    const layout=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,over:[...document.querySelectorAll('body *')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&(b.left<-2||b.right>innerWidth+2)}).slice(0,20).map(e=>[e.tagName,String(e.className).slice(0,80),Math.round(e.getBoundingClientRect().left),Math.round(e.getBoundingClientRect().right)])}));
    assert.ok(layout.scroll<=width+2,'calendar fits '+width+': '+JSON.stringify(layout));
  }
  await page.reload();await page.getByText('تقویم پخش‌های فارسی',{exact:true}).waitFor();
  await page.goto(origin+'/blog');
  await page.getByRole('heading',{name:'هر پخش، یک قدم حرفه‌ای‌تر'}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'blog fits phone');
  assert.deepEqual(errors,[]);
});

test('mobile workspace handles empty data, dock failure, retry and widget editor bookmarks without changing OBS routes', { timeout: 90000 }, async t => {
  const app = express();
  app.use('/app', express.static('public/app'));
  app.use('/widgets', express.static('public/widgets'));
  app.get(['/widget/alerts', '/widgets/editor'], (_, res) => res.sendFile('public/widgets/index.html', { root: process.cwd() }));
  app.get(['/', '/monitor.html'], (_, res) => res.sendFile('public/app/index.html', { root: process.cwd() }));
  app.get('/api/me', (_, res) => res.json({ authenticated: true, channel: { slug: 'fixture' }, account_connected: true, settings: {bot_mod_status:'verified'} }));
  let offline = true;
  const privateId = crypto.randomUUID();
  const requests = [];
  app.get('/api/monitor/data', (req, res) => {
    if (req.query.token !== privateId) return res.sendStatus(401);
    if (offline) return res.sendStatus(503);
    res.json({ chat: [], viewers: 0, live: false });
  });
  app.use('/api', (req, res) => {
    requests.push(req.path);
    res.json({ items: [], widgets: [], queue: [], counters: {}, status: {}, chat: [] });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  for (const [route, container] of [['dashboard', '.studio-home'], ['cockpit', '.studio-chat']]) {
    await page.goto(origin + '/#/' + route);
    await page.locator(container + ' .surface-state[data-kind=empty]').first().waitFor();
    assert.doesNotMatch(await page.locator('body').innerText(), /kick|vpn/i);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  }
  for (const section of ['widgets']) {
    await page.goto(origin + '/#/' + section);
    await page.locator('main .widget-studio').waitFor();
  }
  await page.goto(origin + '/monitor.html?token=' + privateId);
  await page.locator('.studio-wait [role="alert"]').waitFor();
  assert.equal(await page.locator('.dock-chat').count(), 0);
  offline = false;
  await page.getByRole('button', { name: 'تلاش دوباره' }).click();
  await page.locator('.dock-chat .surface-state[data-kind=empty]').waitFor();
  assert.equal((await page.locator('body').innerText()).includes(privateId), false);
  requests.length = 0;
  await page.goto(origin + '/widgets/editor');
  await page.waitForURL('**/app/#/widgets');
  await page.locator('main .widget-studio').waitFor();
  for (const path of ['/widget/alerts', '/widgets/#/widget/alerts']) {
    await page.goto(origin + path + '?token=' + privateId);
    await page.locator('body.pure-render-mode').waitFor({ state: 'attached' });
    assert.equal(await page.getByText('درحال ساخت').count(), 0);
  }
  assert.deepEqual(errors, []);
});

test('QR approval from a second device, moderator switch and return, dock and badges', {timeout: 90000}, async t => {
  const app = express();
  app.use('/app', express.static('public/app'));
  app.use(express.json());
  app.use('/qr', require('../server/qr').router);
  const grant = require('../server/config').kick.fullScopes;
  const insert = db.prepare('INSERT INTO channels (id,slug,username,scopes,access_token,chatroom_id,created_at) VALUES (?,?,?,?,?,?,?)');
  for (const id of [905,906]) {
    insert.run(id,'fixture-pb-'+id,'fixture-pb-'+id,grant,'fixture',10000+id,Date.now());
    require('../server/channels').updateSettings(id,{bot_mod_status:'verified'});
  }
  db.prepare('INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES (?,?,?,?)')
    .run(906,905,'fixture-pb-905',Date.now());
  db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES (905,906,'fixture_access',0)").run();
  let title = 'عنوان اولیه';
  app.use('/api', (req,res,next) => {
    if (['/me','/moderator/channels','/moderator/switch'].includes(req.path) || req.path.startsWith('/moderators')) return next();
    if (req.path === '/stream/title') {
      title = req.body.title;
      return res.json({ok:true,title});
    }
    if (req.path === '/categories/search') return res.json({items: req.query.q === 'Counter-Strike 2' ?
      [{id:101,name:req.query.q,thumbnail:'/app/index.html'}] : []});
    if (req.path === '/cockpit') return res.json({chat:[{id:1,username:'fixture_pb_15',badges:['og','vip','top_chatter',{type:'level',count:1}],kick_level:1,level:99,content:'درود'}],
      events:[], status:{title, viewers:81,is_live:true}, counters:{commands_today:5,chat_today:33},bot_mod_status:'verified'});
    res.json({items:[],widgets:[],queue:[]});
  },api);
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const desktop=await browser.newPage({viewport:{width:1440,height:920}});
  const phone=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  for (const page of [desktop,phone]) {
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  }
  await phone.context().addCookies([{name:'pb_session',value:session.createSession(905),url:origin}]);
  await desktop.goto(origin+'/app/#/login');
  const created=desktop.waitForResponse(r=>r.url()===origin+'/qr/create');
  await desktop.getByRole('tab',{name:/QR/}).click();
  const {code}=await (await created).json();
  await desktop.getByAltText('کد ورود با گوشی').waitFor();
  await phone.goto(origin+'/app/?code='+code+'#/login');
  await phone.getByRole('button',{name:/تأیید با حساب/}).click();
  await desktop.locator('.studio-home').waitFor();
  await desktop.goto(origin+'/app/#/moderators');
  await desktop.getByText('ویرایش',{exact:true}).first().click();
  await desktop.getByRole('button',{name:'فقط مشاهده',exact:true}).click();
  await desktop.getByRole('switch',{name:'صف و پخش آهنگ'}).click();
  await desktop.getByRole('button',{name:'ذخیره دسترسی'}).click();
  await desktop.getByRole('button',{name:'ثبت مادریتور',exact:true}).waitFor();
  await desktop.reload();
  await desktop.getByText('ویرایش',{exact:true}).first().click();
  assert.equal(await desktop.getByRole('switch',{name:'صف و پخش آهنگ'}).getAttribute('aria-checked'),'true');
  assert.equal(await desktop.getByRole('switch',{name:'عنوان و بازی'}).getAttribute('aria-checked'),'false');
  await desktop.goto(origin+'/app/#/dashboard');
  await desktop.locator(".studio-home").waitFor();
  const switchChannel=async text=>{
    await desktop.getByRole('button',{name:'منوی حساب'}).click();
    await desktop.locator('summary').filter({hasText:'حالت مادریتوری استریمر'}).click();
    await desktop.getByRole('button',{name:text}).click();
  };
  await desktop.evaluate(()=>window.switchProbe=true);
  await switchChannel('fixture-pb-906');
  await desktop.locator('.studio-chat').waitFor();
  await desktop.locator('.studio-chat').getByText('fixture-pb-905').waitFor();
  await desktop.locator('.role-flag[data-role="moderator"]').waitFor();
  assert.equal(await desktop.locator('.studio-chat').getByText('fixture_pb_15').count(),1);
  const restricted=desktop.getByRole('button',{name:'کنترل OBS، قفل است'}).first();
  assert.ok(await restricted.isDisabled());
  assert.equal(await restricted.locator('.rail-lock').count(),1);
  await desktop.evaluate(()=>{location.hash='/obs'});
  await desktop.getByText('این بخش برای نقش شما قفل است',{exact:true}).waitFor();
  assert.equal(await desktop.evaluate(()=>window.switchProbe),true);
  await switchChannel('بازگشت به کانال خودم');
  await desktop.locator('.studio-home').waitFor();
  await desktop.locator('.role-flag[data-role="streamer"]').waitFor();
  await desktop.goto(origin+'/app/#/cockpit');
  await desktop.getByRole('button',{name:'ساخت داک'}).click();
  const dock=desktop.getByRole('dialog').first();
  await dock.getByText('سبز جنگلی',{exact:true}).click();
  await dock.locator('.studio-dock[data-theme=forest]').waitFor();
  await dock.getByText('کنتراست بالا',{exact:true}).click();
  await dock.getByText('برگرداندن تغییر آخر').click();
  await dock.locator('.studio-dock[data-theme=forest]').waitFor();
  await dock.getByText('راهنمای تصویری Meld Studio').click();
  await dock.getByText('بازگشت به طراحی داک').click();
  await dock.getByText('بازگشت به اتاق کنترل').click();
  await desktop.getByRole('dialog').waitFor({state:'hidden'});
  await desktop.getByRole('button',{name:'ویرایش عنوان و دستهٔ استریم'}).click();
  await desktop.getByPlaceholder(/کانتر/).fill('کانتر');
  await desktop.getByRole('button',{name:/Counter-Strike 2/}).locator('img').waitFor();
  await desktop.keyboard.press('Escape');
  await desktop.getByPlaceholder(/کانتر/).fill('');
  await desktop.locator('input[value="عنوان اولیه"]').fill('عنوان تازه');
  await desktop.getByText('بررسی و اعمال عنوان و دسته').click();
  await desktop.getByRole('button',{name:/تأیید|تایید/}).first().click();
  await desktop.getByText('اطلاعات استریم ثبت شد.').waitFor();
  await desktop.reload();
  await desktop.getByRole('button',{name:'ویرایش عنوان و دستهٔ استریم'}).click();
  await desktop.locator('input[value="عنوان تازه"]').waitFor();
  await desktop.getByRole('button',{name:'ساخت داک'}).click();
  await dock.locator('.studio-dock[data-theme=forest]').waitFor();
  await dock.getByText('بازگشت به اتاق کنترل').click();
  await dock.locator('.studio-dock').waitFor({state:'detached'});
  for (const width of [1440,390]) {
    await desktop.setViewportSize({width,height:900});
    await desktop.locator('.studio-chat').waitFor();
    if (process.env.PB_SCREEN_DIR) await desktop.screenshot({path:process.env.PB_SCREEN_DIR+'/room-'+width+'.png'});
    assert.equal(await desktop.evaluate(()=>document.documentElement.scrollWidth),width);
  }
  await desktop.locator('summary:visible').filter({hasText:'نمایش بج‌ها در چت و داک'}).first().click();
  await desktop.getByLabel('OG',{exact:true}).filter({visible:true}).first().uncheck();
  await desktop.reload();
  await desktop.locator('.studio-chat').getByText('تاپ‌چتر').last().waitFor();
  await desktop.locator('.studio-chat').getByText('لول ۱',{exact:true}).last().waitFor();
  assert.equal(await desktop.locator('.studio-chat').getByText('OG',{exact:true}).count(),1);
  assert.deepEqual(errors,[]);
});

test('real control pages persist automations, mask inputs and open each dock guide with a way back', {timeout:60000}, async t=>{
  const id=980;
  const slug='fixture_pb_'+id;
  db.prepare('INSERT INTO channels(id,slug,username,access_token,created_at) VALUES(?,?,?,?,?)')
    .run(id,slug,slug,'fixture',Date.now());
  require('../server/channels').updateSettings(id,{bot_mod_status:'verified'});
  const app=express();
  app.use('/app',express.static('public/app'));
  app.use(express.json());
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/automations/'))return next();
    if(['/me','/automations','/raids','/engagement','/engagement/queue','/raffles','/channel-points/summary','/channel-points/source','/rewards'].includes(req.path))return next();
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.setDefaultTimeout(6000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const visit=async name=>page.goto(origin+'/app/#/'+name);
  await visit('automations');
  const recipe=page.locator('.fl-recipe').filter({hasText:'صدای هایپ'});
  await recipe.getByRole('button',{name:'فعال‌سازی',exact:true}).click();
  const installed=page.locator('.fl-item').filter({hasText:'صدای هایپ'});
  await installed.getByText('هنوز اجرا نشده').waitFor();
  await page.reload();
  await installed.getByText('صدای هایپ',{exact:true}).waitFor();
  await visit('raids');
  await page.getByRole('heading',{name:'رید و استریمرها',exact:true}).first().waitFor();
  await visit('donations');
  await page.getByRole('tab',{name:'اتصال و کلید امن'}).click();
  const key=page.getByPlaceholder('کلید API ریمیت');
  await key.waitFor();
  assert.equal(await key.getAttribute('type'),'password');
  await visit('channel-points');
  const sourceButton=page.getByRole('button',{name:'کپی لینک OBS',exact:true});
  await sourceButton.waitFor();
  assert.ok(await page.locator('.redeem-source-card').evaluate(el=>el.getBoundingClientRect().top<innerHeight),'OBS link discoverable at top of page');
  const sourceCard=page.locator('.redeem-source-card');
  assert.ok((await sourceCard.boundingBox()).height<=180,'mobile owner source is compact before copying');
  await page.setViewportSize({width:1360,height:850});
  assert.ok((await sourceCard.boundingBox()).height<=120,'desktop owner source is compact before copying');
  const sourceSettings=sourceCard.locator('.redeem-source-advanced > summary');
  const rotateButton=sourceCard.getByRole('button',{name:'تعویض لینک خصوصی',exact:true});
  assert.equal(await rotateButton.isVisible(),false,'dangerous link rotation is behind disclosure');
  await sourceSettings.click();
  await rotateButton.waitFor({state:'visible'});
  await sourceSettings.click();
  assert.equal(await rotateButton.isVisible(),false);
  await page.setViewportSize({width:390,height:844});

  await sourceButton.click();
  const privateLink=page.locator('#redeem-private-link');
  await privateLink.waitFor();
  assert.equal(await privateLink.getAttribute('type'),'password');
  const original=await privateLink.inputValue();
  assert.match(original,/\/redeem-overlay\.html#r\.[A-Za-z0-9_-]{43}$/);
  await visit('gif-donations');
  await sourceButton.click();
  await privateLink.waitFor();
  assert.equal(await privateLink.inputValue(),original,'both pages reuse the same private source');
  await page.reload();
  await sourceButton.waitFor();
  assert.equal(await privateLink.count(),0,'private link must not reappear until owner requests it');
  await sourceButton.click();
  await privateLink.waitFor();
  assert.equal(await privateLink.inputValue(),original,'reading the link does not rotate it');
  await visit('points');
  await page.getByText('باز کردن صف بازی',{exact:true}).click();
  await page.getByText('بستن ورودی صف',{exact:true}).waitFor();
  await visit('raffle');
  await page.getByRole('tab',{name:'نظرسنجی',exact:true}).click();
  await page.getByRole('button',{name:'افزودن گزینه',exact:true}).click();
  assert.equal(await page.getByPlaceholder(/^گزینه /).count(),4);
  await visit('dock');
  for (const tool of ['OBS','Meld Studio']){
    await page.getByText('راهنمای تصویری '+tool,{exact:true}).click();
    await page.getByRole('dialog').getByText('بازگشت به طراحی داک').click();
    await page.getByRole('dialog').waitFor({state:'hidden'});
  }
  assert.deepEqual(errors,[]);
});

test('dedicated OBS source displays a saved reward in Chromium and reports a revoked link', {timeout:30000}, async t=>{
  const id=981;
  const source=require('../server/redeem-source');
  const actions=require('../server/redeem-actions');
  db.prepare('INSERT INTO channels(id,slug,username,created_at) VALUES(?,?,?,?)')
    .run(id,'fixture-pb-'+id,'fixture-pb-'+id,Date.now());
  const app=express();
  app.get('/api/overlay/redeems',source.serve);
  app.use(express.static('public'));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  page.setDefaultTimeout(6500);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const loaded=page.waitForResponse(r=>r.url().startsWith(origin+'/api/overlay/redeems')&&r.ok());
  await page.goto(origin+'/redeem-overlay.html#r.'+source.source(id));
  await loaded;
  actions.setAction(id,'fixture-reward',{steps:[{type:'text',template:'پخش {reward}'}]});
  actions.testRun(id,'fixture-reward','ستاره');
  await page.locator('#redeemStage .redeem-text').filter({hasText:'پخش ستاره'}).waitFor();
  source.source(id,true);
  await page.locator('#overlayState').filter({hasText:'لغو شده'}).waitFor();
});

test('song requests persist across reload, site player advances on audio end and preserves Browser Sources', {timeout:40000}, async t=>{
  const id=987,slug='fixture_pb_'+id;
  db.prepare('INSERT INTO channels(id,slug,username,access_token,created_at) VALUES(?,?,?,?,?)')
    .run(id,slug,slug,'fixture',Date.now());
  require('../server/channels').updateSettings(id,{bot_mod_status:'verified'});
  const songs=require('../server/songs');
  const app=express();
  app.use(express.static('public'));
  app.use(express.json());
  app.use('/api',(req,res,next)=>{
    if(req.path==='/me'||req.path.startsWith('/songs'))return next();
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:850}});
  page.setDefaultTimeout(8500);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>{
    if(r.request().url().startsWith('https://api.audius.co/v1/tracks/')) {
      const wav=Buffer.alloc(44+8000*15,128);
      wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
      wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
      wav.writeUInt32LE(8000,24);wav.writeUInt32LE(8000,28);wav.writeUInt16LE(1,32);
      wav.writeUInt16LE(8,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
      const start=Number(r.request().headers().range?.match(/bytes=(\d+)/)?.[1]||0);
      return r.fulfill({status:206,headers:{'accept-ranges':'bytes','content-range':'bytes '+start+'-'+(wav.length-1)+'/'+wav.length},contentType:'audio/wav',body:wav.subarray(start)});
    }
    return new URL(r.request().url()).origin===origin?r.continue():r.abort();
  });
  const fetchImpl=async()=>({ok:true,json:async()=>({data:[{id:'offlineA',title:'آهنگ اول',duration:15,is_streamable:true}]})});
  assert.equal((await songs.requestSong(id,'آهنگ اول','fixture_pb_987',{fetchImpl})).song.audio_id,'offlineA');
  assert.equal(songs.addResolved(id,{audio_id:'offlineB',title:'آهنگ دوم',duration_sec:15},'fixture_pb_988').ok,true);
  assert.equal(songs.addResolved(id,{audio_id:'offlineC',title:'آهنگ سوم',duration_sec:15},'fixture_pb_989').ok,true);
  await page.goto(origin+'/app/#/songs');
  await page.getByText('آهنگ اول',{exact:true}).waitFor();
  assert.equal(await page.locator('video,iframe[title*="یوتیوب"]').count(),0);
  await page.getByLabel('جلو بردن').last().click();
  const upcoming = page.locator('.glass-panel').filter({has:page.getByRole('button',{name:'حذف از صف'})});
  await upcoming.first().getByText('آهنگ سوم',{exact:true}).waitFor();
  await page.getByLabel('حذف از صف').first().click();
  await page.getByText('آهنگ سوم',{exact:true}).first().waitFor({state:'hidden'});
  // Explicitly exercise browser autoplay denial. With autoplay allowed the
  // new player starts immediately and the manual button disappears.
  await page.addInitScript(()=>{
    const play=HTMLMediaElement.prototype.play;
    addEventListener('click',()=>{window.allowPlayback=true},{capture:true});
    HTMLMediaElement.prototype.play=function(){
      if(!window.allowPlayback)
        return Promise.reject(new DOMException('User action required','NotAllowedError'));
      return play.call(this);
    };
  });
  await page.reload();
  await page.getByText('آهنگ دوم',{exact:true}).waitFor();
  await page.getByText(/برای اجازهٔ مرورگر/).waitFor();
  await page.getByText('شروع پخش',{exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('audio')?.currentTime>0);
  await page.getByRole('button',{name:'مکث',exact:true}).click();
  await page.getByRole('button',{name:'ادامه',exact:true}).click();
  await page.waitForFunction(()=>document.querySelector('audio')?.paused===false);
  await page.locator('audio').evaluate(el=>{el.currentTime=el.duration-0.1});
  await page.waitForFunction(()=>document.querySelector('audio')?.src.includes('offlineB'));
  assert.equal(songs.view(id).current.title,'آهنگ دوم');
  assert.equal(songs.view(id).history.find(track=>track.audio_id==='offlineA').status,'done');
});

test('dashboard entry waits for identity, retries outages and preserves two separate accounts', {timeout: 40000}, async t => {
  const app = express();
  app.use('/app', express.static('public/app'));
  app.get('/', (_, res) => res.sendFile('public/app/index.html', {root: process.cwd()}));
  let unavailable = false;
  app.use('/api', (req, res, next) => {
    if (req.path === '/me') {
      if (unavailable) return res.status(503).json({message:'تلاش دوباره'});
      if (req.query.optional) return setTimeout(next, 650);
      return next();
    }
    res.json({items:[], widgets:[], queue:[], counters:{}, status:{}, chat:[]});
  }, api);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN});
  t.after(() => browser.close());
  const accounts = await Promise.all([390, 1360].map(async width => {
    const slug = 'fixture-' + crypto.randomUUID().slice(0,12);
    const id = Number(db.prepare('INSERT INTO channels (slug, username, access_token, created_at) VALUES (?,?,?,?)')
      .run(slug,slug,'fixture',Date.now()).lastInsertRowid);
    require('../server/channels').updateSettings(id,{bot_mod_status:'verified'});
    const page = await browser.newPage({viewport:{width,height:860}});
    page.setDefaultTimeout(5500);
    await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
    await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    return {page,slug};
  }));
  for (const {page,slug} of accounts) {
    const other = accounts.find(a => a.page !== page).slug;
    const check = async () => {
      await page.locator('.studio-home').waitFor();
      assert.equal(new URL(page.url()).hash, '#/dashboard');
      const text = await page.locator('.studio-shell').textContent();
      assert.ok(text.includes(slug) && !text.includes(other));
      assert.equal(await page.locator('.studio-login').count(), 0);
    };
    await page.goto(origin+'/app/');
    await page.locator('.lp-login').click();
    await check();
    await page.reload();
    await check();
    await page.goto(origin+'/app/#/login');
    await check();
  }
  const {page} = accounts[0];
  unavailable = true;
  await page.reload();
  await page.locator('.studio-wait [role=alert]').waitFor();
  assert.equal(await page.locator('.studio-login').count(),0);
  unavailable = false;
  await page.getByRole('button',{name:'تلاش دوباره'}).click();
  await page.locator('.studio-home').waitFor();
});

// This also visits every management destination at desktop width and verifies
// the release view on two viewports. Each browser step keeps its own 5s limit.
test('private management shell restores a verified session and reads back a new directory channel and command', {timeout:90000},async t=>{
  const key=crypto.randomUUID(), old=process.env.ADMIN_KEY;
  process.env.ADMIN_KEY=key;
  const kick=require('../server/kick'),original=kick.publicApi;
  t.after(()=>{kick.publicApi=original;if(old)process.env.ADMIN_KEY=old;else delete process.env.ADMIN_KEY});
  kick.publicApi=async (_path,{slug})=>({data:[{slug,broadcaster_user_id:Math.floor(Math.random()*1e6)+1}]});
  const deployment=require('../server/admin-deployment'), oldReleaseReader=deployment.read;
  t.after(()=>deployment.read=oldReleaseReader);
  deployment.read=deployment.createReader({env:{},build:{index_sha:'a'.repeat(40),asset:'index-fixture.js'},fetcher:async url=>({ok:true,json:async()=>url.endsWith('/commits/main')?{sha:'b'.repeat(40),commit:{committer:{date:'2026-12-01T12:00:00Z'}}}:{type:'file',sha:'a'.repeat(40)}})});
  const app=express(),entry=require('../server/management-entry');
  app.use(express.json());
  app.use('/app',express.static('public/app'));
  app.use('/api',(_,res)=>res.json({authenticated:false,enabled:false}));
  entry.mount(app);
  app.use('/admin',require('../server/admin-routes'));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  for(const width of [390,1360]){
    const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    const tab=async name=>{
      const nav=page.locator('.pb-admin-nav');
      if(width<960) await nav.locator('select').selectOption({label:name});
      else await nav.getByRole('tab',{name,exact:true}).click();
      assert.equal((await nav.locator('select option:checked').innerText()).trim(),name);
    };
    await page.goto(origin+'/app/#/admin');
    await page.getByText('ورود به داشبورد',{exact:true}).waitFor();
    assert.equal(await page.locator('.studio-gate').count(),0);
    await page.goto(origin+entry.entryPath());
    await page.getByPlaceholder('کلید مدیریت').fill(key);
    await page.locator('.studio-gate button[type=submit]').click();
    await page.getByText('زمان کار سرور',{exact:true}).waitFor();
    if(width>960)await featureShot(page,'patogh-admin');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    if(process.env.PB_SCREEN_DIR) {
      await page.getByText(/ورود به پنل محرمانه/).waitFor({state:'hidden'});
      await page.screenshot({path:process.env.PB_SCREEN_DIR+'/management-'+width+'.png'});
    }
    await page.getByRole('button',{name:'بررسی انتشار'}).click();
    await page.getByText('انتشار مستقیم از پنل متصل نیست',{exact:true}).waitFor();
    await page.getByText('مطابق',{exact:true}).waitFor();
    await page.getByText('قابل تأیید نیست',{exact:true}).waitFor();
    assert.equal(await page.getByRole('link',{name:'باز کردن بررسی انتشار'}).getAttribute('href'),'https://github.com/theSURENA/PatoghBot-2/actions/workflows/test.yml');
    if(width>960)await featureShot(page,'patogh-release-status');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    if(width>960){
      await page.locator('.pb-admin-nav [role=tab][aria-selected=true]').focus();
      await page.keyboard.press('ArrowDown');
      assert.equal(await page.locator('.admin-pane').getAttribute('data-tool'),'streamers');
    }
    await tab('دایرکتوری فارسی');
    const slug='fixture-'+crypto.randomUUID().slice(0,10);
    await page.getByPlaceholder('شناسهٔ کانال Kick').fill(slug);
    await page.getByRole('button',{name:'بررسی و افزودن'}).click();
    await page.getByText(slug,{exact:true}).first().waitFor();
    await page.reload();
    await tab('دایرکتوری فارسی');
    await page.getByText(slug,{exact:true}).first().waitFor();
    await tab('دستورها');
    const name='cmd'+crypto.randomUUID().slice(0,8);
    await page.getByLabel('نام دستور',{exact:true}).fill(name);
    await page.getByLabel('پاسخ',{exact:true}).fill('آزمون');
    await page.getByRole('button',{name:'افزودن دستور'}).click();
    await page.getByText('!'+name,{exact:true}).waitFor();
    await page.reload();
    await tab('دستورها');
    await page.getByText('!'+name,{exact:true}).waitFor();
    assert.equal(require('../server/admin-store').findActiveGlobalCommand(name).response,'آزمون');
    await tab('تنظیمات سراسری');
    await page.getByText('دسترسی سراسری قابلیت‌ها',{exact:true}).waitFor();
    await tab('حمایت‌ها');
    await page.getByText('گردش حمایت‌ها',{exact:true}).waitFor();
    await tab('لاگ و سلامت');
    await page.getByLabel('نوع گزارش').selectOption('audit');
    await page.getByText('directory_add',{exact:true}).first().waitFor();
    const ticket=db.prepare('INSERT INTO support_questions(question,created_at) VALUES(?,?)').run('سؤال آزمایشی',Date.now()).lastInsertRowid;
    await page.reload();
    await page.getByText('زمان کار سرور',{exact:true}).waitFor();
    await page.locator('.pb-admin-jump').filter({hasText:'رسیدگی'}).click();
    const draft=page.getByLabel('پاسخ به تیکت').first();
    const send=page.getByRole('button',{name:'ثبت پاسخ'}).first();
    await draft.fill('  ');
    assert.ok(await send.isDisabled());
    await draft.fill('پاسخ آزمایشی');
    const endpoint='**/support/questions/'+ticket+'/answer';
    await page.route(endpoint,r=>r.fulfill({status:500,json:{message:'خطای آزمایشی'}}),{times:1});
    await send.click();
    await page.getByText('خطای آزمایشی',{exact:true}).first().waitFor();
    assert.equal(await draft.inputValue(),'پاسخ آزمایشی');
    await send.click();
    await page.getByText('پاسخ آزمایشی',{exact:true}).first().waitFor();
    assert.equal(db.prepare('SELECT status FROM support_questions WHERE id=?').get(ticket).status,'answered');
    if(width>960){
      // A ticket count can change asynchronously after the reply. Match tab IDs.
      const nav=page.locator('.pb-admin-nav');
      const ids=await nav.locator('select option').evaluateAll(options=>options.map(o=>o.value));
      for(const [index,id] of ids.entries()){
        await nav.getByRole('tab').nth(index).click();
        await page.locator('.admin-pane[data-tool="'+id+'"] .glass-card').first().waitFor();
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,id);
      }
    }
    await page.getByRole('button',{name:'قفل و خروج'}).click();
    await page.getByPlaceholder('کلید مدیریت').waitFor();
    await page.reload();
    await page.getByPlaceholder('کلید مدیریت').waitFor();
    assert.deepEqual(errors,[]);
    await page.close();
  }
});

test('raid destination opens official owner chat inside the page without crediting a preview', {timeout:90000},async t=>{
  const app=express(),owner='fixture-'+crypto.randomUUID().slice(0,8),target='fixture-'+crypto.randomUUID().slice(0,8);
  app.use('/app',express.static('public/app'));
  const writes=[];let failRaids=false;
  app.use('/api',(req,res)=>{
    // Chat, raid and credit writes are forbidden during the preview. The
    // signed shell acknowledges the tour, renews its player lease and checks announcements.
    if(req.method!=='GET' && !['/songs/player/claim','/songs/player/release','/onboarding-tour/seen','/dashboard-announcements/claim'].includes(req.path))writes.push(req.path);
    if(req.method==='POST' && req.path==='/dashboard-announcements/claim')return res.json({ok:true,item:null});
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug:owner},account_connected:true,settings:{bot_mod_status:'verified'}});
    if(req.path==='/raids'&&failRaids)return res.status(503).json({message:'ارتباط آزمایشی قطع شد'});
    if(req.path==='/raids')return res.json({owner,days:3,history:[],checked_at:Date.now(),stale:false,items:[
      {slug:'test-long',title:'نمونهٔ دوم',category:'Sports and Racing SuperLongCategoryWithoutWordBreaks مسابقات',viewers:0},
      {slug:target,title:'عنوان پخش آزمایشی',category:'بازی نمونه',thumbnail:'https://example.invalid/preview',viewers:23,pro:true}]});
    res.json({items:[],widgets:[],counters:{},chat:[],status:{}});
  });
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  for (const width of [390,1360]) {
    const page=await browser.newPage({viewport:{width,height:850}});
    page.setDefaultTimeout(5000);
    await page.addInitScript(() => {
      window.copies = [];
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => { window.copies.push(text); }}});
    });
    await page.route('**/*',r=>{
      const url=r.request().url();
      if(url==='https://kick.com/popout/'+owner+'/chat')return r.fulfill({body:'<meta charset="utf-8"><p>چت آزمایشی</p>',contentType:'text/html; charset=utf-8'});
      if(url==='https://example.invalid/preview')return r.fulfill({body:'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#493453"/></svg>',contentType:'image/svg+xml'});
      return new URL(url).origin===origin?r.continue():r.abort();
    });
    await page.goto(origin+'/app/#/raids');
    await page.getByText('عنوان پخش آزمایشی',{exact:true}).waitFor();
    await page.getByText('۲۳ بیننده',{exact:true}).waitFor();
    await page.getByRole('button',{name:'بازی نمونه',exact:true}).waitFor();
    if(width>960){
      failRaids=true;
      await page.getByRole('button',{name:'به‌روزرسانی فهرست زنده'}).click();
      await page.getByRole('alert').filter({hasText:'فهرست آخرین دریافت'}).waitFor();
      assert.ok(await page.getByText('عنوان پخش آزمایشی',{exact:true}).isVisible());
      assert.equal(await page.getByRole('button',{name:'انتخاب مقصد رید'}).first().isDisabled(),true);
      failRaids=false;
      await page.getByRole('button',{name:'تلاش مجدد',exact:true}).click();
      await page.getByRole('alert').filter({hasText:'فهرست آخرین دریافت'}).waitFor({state:'hidden'});
      assert.equal(await page.getByRole('button',{name:'انتخاب مقصد رید'}).first().isDisabled(),false);
    }
    if(process.env.PB_SCREEN_DIR)await page.screenshot({path:process.env.PB_SCREEN_DIR+'/raids-'+width+'.png'});
    if(width>960){
      const search=page.getByLabel('جستجوی دسته‌ها');
      await search.fill('racing');
      const long=page.locator('.raid-rail bdi').filter({hasText:'Sports'});
      await long.waitFor();
      assert.ok(await long.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
      await search.clear();
    }
    const category=page.getByRole('button',{name:'بازی نمونه',exact:true});
    await category.click();
    assert.equal(await category.getAttribute('aria-pressed'),'true');
    const rail=await page.locator('.raid-rail').boundingBox();
    const grid=await page.locator('.raid-grid').boundingBox();
    assert.ok(width>960?grid.x+grid.width<=rail.x+1:rail.y+rail.height<=grid.y);
    assert.ok(grid.x>=0 && grid.x+grid.width<=width);
    await page.getByLabel('جست‌وجوی پخش').fill('بدون نتیجه');
    await page.getByRole('button',{name:'حذف فیلترها'}).click();
    await page.getByRole('button',{name:'انتخاب مقصد'}).first().click();
    const modal=page.getByRole('dialog',{name:'رید به @'+target});
    await modal.waitFor();
    assert.equal(await modal.locator('.pb-raid-tick').innerText(),'۵');
    await modal.getByRole('button',{name:'انصراف از رید'}).click();
    assert.equal(await page.locator('iframe').count(),0);
    await page.getByRole('button',{name:'انتخاب مقصد'}).first().click();
    const begin=Date.now();
    await modal.getByText(/فرمان کپی شد/).waitFor({timeout:9000});
    assert.deepEqual(await page.evaluate(()=>window.copies),['/raid '+target]);
    assert.ok(Date.now()-begin>=4900);
    await page.frameLocator('iframe[title="چت رسمی کانال برای رید"]').getByText('چت آزمایشی').waitFor();
    await page.getByText('/raid '+target,{exact:true}).waitFor();
    assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(process.env.PB_SCREEN_DIR) await page.screenshot({path:process.env.PB_SCREEN_DIR+'/chat-'+width+'.png'});
    await page.getByRole('button',{name:'بازگشت به فهرست'}).click();
    assert.equal(await page.locator('iframe').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.deepEqual(writes,[]);
    await page.close();
  }
});

test(
  'Flow library installs once, round-trips edits across layouts and runs only after confirmation',
  { timeout: 60000 },
  async (t) => {
    const id = 14001;
    for (const c of [id, id + 1]) {
      db.prepare('INSERT INTO channels(id,slug,username,access_token,created_at) VALUES(?,?,?,?,?)').run(
        c,
        'demo_' + (c - id + 1),
        'نمونه',
        'fixture',
        Date.now(),
      );
      require('../server/channels').updateSettings(c, { bot_mod_status: 'verified' });
    }
    const app = express().use('/app', express.static('public/app')).use(express.json());
    const monitor = require('../server/monitor');
    const token = monitor.ensureToken(id);
    app.get('/monitor.html', (req, res) =>
      res.sendFile(require('node:path').resolve('public/app', 'index.html')),
    );
    app.get('/api/monitor/data', (req, res) =>
      req.query.token === token ? res.json({ chat: [], live: false, viewers: 0 }) : res.sendStatus(401),
    );
    require('../server/flows/inputs').mount(app, (_req, _res, next) => next());
    app.use('/api/tg', (req, res, next) =>
      ['/automations/buttons','/cockpit'].includes(req.path) ? require('../server/routes').tg(req, res, next) : next(),
    );
    app.use(
      '/api',
      (req, res, next) => {
        if (req.path === '/me' || req.path.startsWith('/automations')) return next();
        res.json({ items: [], widgets: [], chat: [], counters: {}, status: {}, leaderboard: [] });
      },
      api,
    );
    app.use((err, req, res, next) => res.status(err.httpStatus || 500).json({ message: err.message }));
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    const origin = 'http://127.0.0.1:' + server.address().port;
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1320, height: 960 }, reducedMotion: 'reduce' });
    const errors = [];
    page.setDefaultTimeout(6500);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (r) =>
      new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
    );
    const login = async (c) => {
      await page.context().addCookies([{ name: 'pb_session', value: session.createSession(c), url: origin }]);
      await page.goto(origin + '/app/?studio='+crypto.randomUUID()+'#/automations');
      await page.reload();
    };
    const panel = page.locator('.fl');
    const btn = (name, scope = panel) => ['قالب‌های آماده','فلوهای من','نمای گره‌ای','فرم ساده'].includes(name)
      ? scope.getByRole('tab',{name}) : scope.getByRole('button', { name, exact: true });
    const recipe = (name) => panel.locator('.fl-recipe').filter({ hasText: name });
    const item = (name) => panel.locator('.fl-item').filter({ hasText: name });
    const widthOK = async () =>
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const shot = async (name) => {
      if (process.env.FLOW_SHOTS) {
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        await page.screenshot({ path: process.env.FLOW_SHOTS + '/' + name + '.png' });
      }
    };
    try {
      await login(id);
      await recipe('صدای هایپ').waitFor();
      assert.equal(await panel.locator('.fl-recipe').count(), 18);
      await shot('recipes');
      await btn('فعال‌سازی', recipe('تشکر دونیت در چت')).click();
      await item('تشکر دونیت در چت').waitFor();
      await page.reload();
      await btn('توقف', item('تشکر دونیت در چت')).click();
      await btn('فعال‌سازی', item('تشکر دونیت در چت')).waitFor();
      await btn('قالب‌های آماده').click();
      await recipe('تشکر دونیت در چت').getByRole('button', { name: 'ویرایش فلو · متوقف' }).waitFor();
      await btn('فعال‌سازی', recipe('صدای هایپ')).click();
      await item('صدای هایپ').waitFor();
      await page.reload();
      await item('صدای هایپ').waitFor();
      await btn('توقف', item('صدای هایپ')).click();
      await btn('فعال‌سازی', item('صدای هایپ')).waitFor();
      await btn('قالب‌های آماده').click();
      await btn('شخصی‌سازی', recipe('جشن هر سومین دونیت')).click();
      await btn('نمای گره‌ای').waitFor();
      await shot('editor');
      await btn('فرم ساده').click();
      await panel.getByLabel('اجرا پس از چند رویداد').fill('2');
      await panel.getByLabel('نام فلو').fill('جشن آزمایشی');
      await panel.getByLabel('فعال پس از ذخیره').check();
      await btn('نمای گره‌ای').click();
      await btn('بالا بردن').click();
      await btn('ذخیرهٔ فلو').click();
      await item('جشن آزمایشی').waitFor();
      await page.reload();
      await item('جشن آزمایشی').waitFor();
      await panel.getByLabel('جستجو').fill('جشن');
      assert.equal(await panel.locator('.fl-item').count(), 1);
      const engine = require('../server/flows/engine'),
        actions = require('../server/flows/actions');
      const f = engine.list(id).find((f) => f.name === 'جشن آزمایشی');
      assert.equal(f.target, 2);
      assert.equal(f.recipe, 'third');
      assert.equal(f.actions[0].type, 'text');
      for (const n of [1, 2])
        require('../server/donofa').ingest(
          id,
          { id: 'fixture-event-' + n, name: 'بیننده', amount: 10000 * n },
          true,
        );
      const runs = () =>
        db.prepare('SELECT * FROM redeem_action_runs WHERE channel_id=? ORDER BY id').all(id);
      assert.equal(runs().length, 0);
      while (await engine.tick(actions)) {}
      assert.equal(runs().length, 2);
      assert.equal(JSON.parse(runs()[0].payload_json).steps[0].type, 'text');
      await btn('گزارش اجرا', item('جشن آزمایشی')).click();
      await panel.getByText('انجام شد', { exact: true }).waitFor();
      await btn('بازگشت').click();
      await item('جشن آزمایشی').getByText('انجام شد', { exact: true }).waitFor();
      await shot('flows');
      await page.setViewportSize({ width: 390, height: 844 });
      await btn('ویرایش', item('جشن آزمایشی')).click();
      await widthOK();
      await shot('mobile');
      await panel.locator('.fl-board').evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await shot('mobile-nodes');
      await btn('فرم ساده').click();
      await panel.getByLabel('نام فلو').fill('جشن ویرایش‌شده');
      await widthOK();
      await page.route(
        '**/api/automations/flows',
        (r) => r.fulfill({ status: 409, json: { message: 'ثبت آزمایشی انجام نشد' } }),
        { times: 1 },
      );
      await btn('ذخیرهٔ فلو').click();
      await panel.getByText('ثبت آزمایشی انجام نشد', { exact: false }).waitFor();
      assert.equal(await panel.getByLabel('نام فلو').inputValue(), 'جشن ویرایش‌شده');
      await btn('ذخیرهٔ فلو').click();
      await item('جشن ویرایش‌شده').waitFor();
      await page.reload();
      await item('جشن ویرایش‌شده').waitFor();
      const file = page.waitForEvent('download');
      await btn('خروجی JSON', item('جشن ویرایش‌شده')).click();
      const download = await file;
      const buffer = await require('node:fs/promises').readFile(await download.path());
      assert.equal(JSON.parse(buffer).enabled, false);
      assert.doesNotMatch(buffer.toString(), /ویرایش‌شده/);
      await panel
        .locator('input[type=file]')
        .setInputFiles({ name: 'flow.json', mimeType: 'application/json', buffer });
      await panel.getByText('قالب واردشده', { exact: true }).waitFor();
      assert.equal(await panel.getByLabel('فعال پس از ذخیره').isChecked(), false);
      await btn('ذخیرهٔ فلو').click();
      await item('قالب واردشده').waitFor();
      await btn('کپی', item('جشن ویرایش‌شده')).click();
      assert.equal(await panel.getByLabel('فعال پس از ذخیره').isChecked(), false);
      await panel.getByLabel('نام فلو').fill('نمونهٔ دستی');
      await panel.getByLabel('نوع رویداد').filter({ visible: true }).selectOption('manual');
      await btn('فرم ساده').click();
      await panel.getByLabel('اجرا پس از چند رویداد').fill('0');
      await btn('پیش‌نمایش امن').click();
      await btn('بررسی بدون اجرا').click();
      await panel.locator('.fl-trace').waitFor();
      assert.equal(runs().length, 2);
      await btn('بازگشت به ویرایش').click();
      await btn('ذخیرهٔ فلو').click();
      await btn('ویرایش', item('نمونهٔ دستی')).click();
      await btn('پیش‌نمایش امن').click();
      await panel.getByText('تست واقعی با تأیید من').click();
      page.once('dialog', (d) => d.dismiss());
      await btn('تست واقعی').click();
      assert.equal(await engine.tick(actions), false);
      page.once('dialog', (d) => d.accept());
      await btn('تست واقعی').click();
      await panel.getByText('در صف', { exact: true }).waitFor();
      while (await engine.tick(actions)) {}
      assert.equal(runs().length, 4);
      await btn('بازگشت').click();
      await btn('بازگشت').click();
      await btn('فعال‌سازی', item('نمونهٔ دستی')).click();
      await btn('اجرا', item('نمونهٔ دستی')).waitFor();
      const press = async (close) => {
        await btn('فلوهای دستی', page).click();
        const dialog = page.getByRole('dialog', { name: 'فلوهای دستی' });
        const choose = btn('نمونهٔ دستی', dialog);
        await choose.click();
        await btn('لغو و بازگشت به فهرست', dialog).click();
        assert.equal(await engine.tick(actions), false);
        await choose.click();
        await shot(close === 'بازگشت به داک' ? 'dock' : 'telegram');
        await btn('تأیید اجرا', dialog).click();
        await dialog.getByText(/در صف/).waitFor();
        await btn(close, dialog).click();
        await dialog.waitFor({ state: 'hidden' });
        while (await engine.tick(actions)) {}
      };
      await page.goto(origin + '/monitor.html?token=' + token);
      await press('بازگشت به داک');
      assert.equal(runs().length, 6);
      const { randomBytes, createHmac } = require('node:crypto');
      const old = process.env.TELEGRAM_BOT_TOKEN;
      process.env.TELEGRAM_BOT_TOKEN = randomBytes(32).toString('hex');
      t.after(() => {
        if (old === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
        else process.env.TELEGRAM_BOT_TOKEN = old;
      });
      db.prepare('INSERT INTO telegram_links(channel_id,chat_id,linked_at) VALUES (?,?,?)').run(
        id,
        String(id),
        Date.now(),
      );
      const params = new URLSearchParams({
        auth_date: String(Math.floor(Date.now() / 1000)),
        user: JSON.stringify({ id }),
      });
      const secret = createHmac('sha256', 'WebAppData').update(process.env.TELEGRAM_BOT_TOKEN).digest();
      params.set(
        'hash',
        createHmac('sha256', secret)
          .update([...params].map((pair) => pair.join('=')).join('\n'))
          .digest('hex'),
      );
      await page.addInitScript((initData) => {
        if (location.hash === '#/miniapp') window.Telegram = { WebApp: { initData } };
      }, params.toString());
      await page.goto(origin + '/app/#/miniapp');
      await press('بازگشت به اتاق کنترل');
      assert.equal(runs().length, 8);
      await login(id);
      page.once('dialog', (d) => d.dismiss());
      await btn('حذف', item('نمونهٔ دستی')).click();
      assert.equal(await item('نمونهٔ دستی').count(), 1);
      page.once('dialog', (d) => d.accept());
      await btn('حذف', item('نمونهٔ دستی')).click();
      await item('نمونهٔ دستی').waitFor({ state: 'hidden' });
      await login(id + 1);
      await recipe('صدای هایپ').waitFor();
      await widthOK();
      assert.equal(await panel.locator('.fl-item').count(), 0);
      for (const [index, width] of [
        [0, 320],
        [1, 390],
        [2, 768],
        [3, 1024],
        [4, 1320],
      ]) {
        await page.setViewportSize({ width, height: 820 });
        await widthOK();
        await page.mouse.move(0, 0);
        if (width === 390) await shot('mobile-recipes');
        await btn('شخصی‌سازی', panel.locator('.fl-recipe').nth(index)).click();
        await btn('فرم ساده').click();
        await widthOK();
        await btn('پیش‌نمایش امن').click();
        await btn('بررسی بدون اجرا').click();
        await panel.locator('.fl-trace').waitFor();
        await btn('بازگشت به ویرایش').click();
        assert.equal(await btn('فرم ساده').getAttribute('aria-selected'), 'true');
        page.once('dialog', (d) => d.accept());
        await btn('بازگشت').click();
      }
      assert.deepEqual(errors, []);
    } catch (e) {
      await shot('failure');
      console.error(errors, (await page.locator('body').innerText()).slice(-720));
      throw e;
    }
  },
);

test('existing reward, delivered action, toggle, create and delete survive a full refresh', {timeout:90000}, async t=>{
  const id=20861, slug='fixture-rewards-'+id;
  db.prepare('INSERT INTO channels(id,slug,username,access_token,scopes,created_at) VALUES(?,?,?,?,?,?)')
    .run(id,slug,slug,'fixture','channel:rewards:read channel:rewards:write',Date.now());
  const points=require('../server/channel-points');
  const actions=require('../server/redeem-actions');
  const source=require('../server/redeem-source');
  const items=[{id:'old',title:'قدیمی',cost:8,is_enabled:true,background_color:'#123ABC'}];
  const pending=[];
  actions.setAction(id,'old',{steps:[{type:'text',template:'متن قبلی'}]});
  points._setApiForTest(async (path,opts)=>{
    if(path.endsWith('/redemptions')) return {data:pending.filter(r=>r.status===opts.query?.status)};
    if(path.endsWith('/redemptions/accept')||path.endsWith('/redemptions/reject')){
      pending.filter(r=>opts.body.ids.includes(r.id)).forEach(r=>r.status=path.endsWith('/accept')?'accepted':'rejected');
      return {data:[]};
    }
    const index=items.findIndex(x=>path.endsWith('/'+x.id));
    switch(opts.method){
      case 'PATCH': Object.assign(items[index],opts.body); return {};
      case 'DELETE': items.splice(index,1); return {};
      case 'POST': items.push({id:'new',...opts.body});return {data:items.at(-1)};
      default: return {data:items};
    }
  });
  t.after(()=>points._setApiForTest(null));
  const app=express();
  app.get('/api/overlay/redeems',source.serve);
  app.get('/api/redeem-media/:id',(req,res)=>{const media=actions.mediaById(req.params.id);if(!media)return res.sendStatus(404);res.type(media.mime).send(media.data)});
  app.use('/api/channel-points/media',express.json({limit:'12mb'}));
  app.use(express.json());
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/channel-points'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],queue:[],chat:[],counters:{},status:{}});
  },api);
  app.get('/',(_,res)=>res.sendFile('public/app/index.html',{root:process.cwd()}));
  app.use(express.static('public'));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await (await browser.newContext()).newPage();
  page.setDefaultTimeout(6500);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.addInitScript(()=>{const Native=window.Audio;window.Audio=function(...args){const a=new Native(...args);window.__cpAudio=a;return a}});
  await page.context().route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/#/channel-points');
  const wait=async(method,suffix,button)=>{
    const response=page.waitForResponse(r=>r.url().endsWith('/rewards'+suffix)&&r.request().method()===method);
    await button.click();
    assert.equal((await response).ok(),true);
  };
  const edit=page.getByRole('button',{name:'ویرایش',exact:true});
  const close=page.getByRole('button',{name:'بستن پنجره',exact:true});
  const chain=()=>page.getByRole('tab',{name:'اکشن و پیش‌نمایش',exact:true}).click();
  await edit.click();
  await page.locator('input[maxlength="50"][value="قدیمی"]').fill('ویرایش');
  const editHex = page.getByRole('textbox',{name:'کد HEX رنگ Kick (ویرایش)',exact:true});
  assert.equal(await editHex.inputValue(), '#123ABC');
  await editHex.fill('');
  await editHex.fill('red');
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes('ذخیره مشخصات ریوارد')&&b.disabled));
  await editHex.fill('');
  await editHex.fill('#Ab12Cd');
  const preview = page.getByLabel('پیش‌نمایش رنگ پاداش (ویرایش)',{exact:true});
  assert.equal(await preview.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(171, 18, 205)');
  assert.equal(items[0].background_color,'#123ABC');
  await featureShot(page,'patogh-channel-points');
  await wait('PATCH','/old',page.getByText('ذخیره مشخصات ریوارد'));
  await page.getByText('#AB12CD',{exact:true}).last().waitFor({state:'attached'});
  assert.equal(items[0].background_color,'#AB12CD');
  await close.click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  const savedSwatch=page.locator('[title="رنگ تأییدشدهٔ پاداش در Kick"]').filter({hasText:'#AB12CD'});
  await savedSwatch.waitFor();
  assert.equal(await savedSwatch.locator('span').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(171, 18, 205)');
  await wait('PATCH','/old',page.getByRole('switch',{name:'وضعیت ویرایش'}));
  await edit.click();
  await chain();
  await page.locator('fieldset input[value="متن قبلی"]').last().fill('پیام تازه {reward}');
  await wait('PUT','/old/actions',page.getByText('ذخیره زنجیره'));
  await page.getByText('ذخیره زنجیره').waitFor({state:'hidden'});
  await page.reload();
  await edit.click();
  assert.equal(await page.getByRole('textbox',{name:'کد HEX رنگ Kick (ویرایش)',exact:true}).inputValue(),'#AB12CD');
  await chain();
  await page.locator('fieldset input[value="پیام تازه {reward}"]').waitFor();
  if(process.env.PATOGH_CP_TEXT_SCREENSHOT){await page.getByRole('button',{name:'تست همین اکشن'}).click();await page.locator('.cp-preview-stage .redeem-text').waitFor();await page.screenshot({path:process.env.PATOGH_CP_TEXT_SCREENSHOT});await page.getByRole('button',{name:'توقف پخش'}).click();}
  await close.click();
  assert.equal(await page.getByRole('switch',{name:'وضعیت ویرایش'}).getAttribute('aria-checked'),'false');
  await wait('PATCH','/old',page.getByRole('switch',{name:'وضعیت ویرایش'}));
  const output=await page.context().newPage();
  const ready=output.waitForResponse(r=>r.url().startsWith(origin+'/api/overlay/redeems')&&r.ok());
  await output.goto(origin+'/redeem-overlay.html#r.'+source.source(id));
  await ready;
  actions.runForRedemption(id,{id:'local-redemption',reward_id:'old',reward_title:'ویرایش'});
  await output.locator('#redeemStage .redeem-text').filter({hasText:'پیام تازه ویرایش'}).waitFor({timeout:7000});
  // Upload an original, tiny inert PNG through the real authenticated API
  // and use the exact OBS renderer in the draft preview.
  await edit.click();
  await chain();
  await page.getByRole('button',{name:'تصویر / گیف',exact:true}).click();
  await page.getByRole('button',{name:'فایل از دستگاه',exact:true}).click();
  const upload=page.waitForResponse(r=>r.url().endsWith('/channel-points/media')&&r.request().method()==='POST');
  const file=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0+0AAAAASUVORK5CYII=','base64');
  await page.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:file});
  const response=await upload;assert.equal(response.status(),200);
  const media=(await response.json()).media;
  await page.getByText('فایل آماده است؛ زنجیره را ذخیره کنید.').waitFor();
  await page.getByRole('button',{name:'تمام بوم',exact:true}).click();
  await page.getByRole('spinbutton',{name:'عرض رسانه',exact:true}).fill('960');
  await page.getByRole('spinbutton',{name:'ارتفاع رسانه',exact:true}).fill('540');
  await page.getByRole('button',{name:'وسط بوم',exact:true}).click();
  assert.equal(await page.getByRole('spinbutton',{name:'از چپ رسانه',exact:true}).inputValue(),'480');
  assert.equal(await page.getByRole('spinbutton',{name:'از بالا رسانه',exact:true}).inputValue(),'270');
  await page.getByRole('button',{name:'صحنه آزمایشی',exact:true}).click();
  assert.equal(await page.locator('.cp-preview-box').evaluate(el=>getComputedStyle(el).position),'relative');
  await page.getByRole('button',{name:'تست همین اکشن'}).click();
  await page.locator('.cp-preview-stage img').waitFor();
  await page.waitForFunction(()=>document.querySelector('.cp-preview-stage img')?.naturalWidth>0);
  if(process.env.PATOGH_CP_SCREENSHOT)await page.screenshot({path:process.env.PATOGH_CP_SCREENSHOT});
  assert.ok(await page.locator('.cp-preview-stage img').getAttribute('src')=== '/api/redeem-media/'+media.id);
  assert.deepEqual(await page.locator('.cp-preview-stage .redeem-layer').evaluate(el=>[el.style.left,el.style.top,el.style.width,el.style.height]),['25%','25%','50%','50%']);
  await page.getByRole('button',{name:'توقف پخش'}).click();
  assert.equal(await page.locator('.cp-preview-stage img').count(),0);
  await page.getByRole('button',{name:'پخش صدا',exact:true}).click();
  await page.getByRole('button',{name:'فایل از دستگاه',exact:true}).click();
  const voiceUpload=page.waitForResponse(r=>r.url().endsWith('/channel-points/media')&&r.request().method()==='POST');
  // Valid original 7-second silent PCM WAV; no external media or copyrighted audio.
  const pcm=Buffer.alloc(8000*2*7), wav=Buffer.alloc(44+pcm.length);
  wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);
  wav.write('data',36);wav.writeUInt32LE(pcm.length,40);pcm.copy(wav,44);
  await page.locator('input[type=file]').setInputFiles({name:'fixture-voice.wav',mimeType:'audio/wav',buffer:wav});
  const voice=(await (await voiceUpload).json()).media;
  await page.getByText('فایل آماده است؛ زنجیره را ذخیره کنید.').waitFor();
  await page.waitForFunction(()=>document.querySelector('input[aria-label="مدت پخش به ثانیه"]')?.value==='7');
  await page.getByRole('button',{name:'دستی',exact:true}).click();
  await page.getByRole('spinbutton',{name:'مدت پخش به ثانیه'}).fill('8');
  assert.equal(await page.getByRole('spinbutton',{name:'مدت پخش به ثانیه'}).inputValue(),'8');
  await page.getByRole('button',{name:'خودکار (پیشنهاد فایل)',exact:true}).click();
  assert.equal(await page.getByRole('spinbutton',{name:'مدت پخش به ثانیه'}).inputValue(),'7');
  await page.getByRole('button',{name:'تست همین اکشن'}).click();
  await page.waitForFunction(()=>window.__cpAudio?.readyState>=2&&!window.__cpAudio.paused);
  assert.ok((await page.evaluate(()=>window.__cpAudio.src)).endsWith('/api/redeem-media/'+voice.id));
  await page.getByRole('button',{name:'توقف پخش'}).click();
  await page.waitForFunction(()=>window.__cpAudio.paused);
  // Original silent blue 3.4s WebM, generated for this test. Test actual metadata,
  // pointer drag, resize/contain and persisted video geometry, not a mock image.
  await page.getByRole('button',{name:'پخش ویدیو',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('section[aria-label="منبع رسانه"]').length===1&&document.querySelector('.cp-media-box'));
  await page.locator('section[aria-label="منبع رسانه"]').getByRole('button',{name:'فایل از دستگاه',exact:true}).click();
  const clipUpload=page.waitForResponse(r=>r.url().endsWith('/channel-points/media')&&r.request().method()==='POST');
  const clip=Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAT4EU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggTi7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAqpAAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WI7PkqwjSeMsGcgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QF9eEA4JCwgSC6gRiagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WI7PkqwjSeMsFnyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAzLjQwMDAwMDAwMAAfQ7Z1QznngQCjvYEAAIDQAgCdASogABgAAEcIhYWIhYSIAgICdaoD+AIIIQg9AP7/TRL//FhX8WFfxYV/8WFf/PzO7cX85gCjlYEAZACxAQABEBAAGAAYWC/0AAhwAKOVgQDIALEBAAEQEAAYABhYL/QACHAAo5WBASwAsQEAARAQABgAGFgv9AAIcACjlYEBkACxAQABEBAAGAAYWC/0AAhwAKOVgQH0ALEBAAEQEAAYABhYL/QACHAAo5WBAlgAsQEAARAQABgAGFgv9AAIcACjlYECvACxAQABEBAUYABhYL/QACHAAKOVgQMgALEBAAEQEAAYABhYL/QACHAAo5WBA4QAsQEAARAQABgAGFgv9AAIcACjlYED6ACxAQABEBAAGAAYWC/0AAhwAKOVgQRMALEBAAEQEAAYABhYL/QACHAAo5WBBLAAsQEAARAQABgAGFgv9AAIcACjlYEFFACxAQABEBAAGAAYWC/0AAhwAKOVgQV4ALEBAAEQEAAYABhYL/QACHAAo5WBBdwAsQEAARAQABgAGFgv9AAIcACjlYEGQACxAQABEBAAGAAYWC/0AAhwAKOVgQakALEBAAEQEAAYABhYL/QACHAAo5WBBwgAsQEAARAQFGAAYWC/0AAhwACjlYEHbACxAQABEBAAGAAYWC/0AAhwAKOVgQfQALEBAAEQEAAYABhYL/QACHAAo5WBCDQAsQEAARAQABgAGFgv9AAIcACjlYEImACxAQABEBAAGAAYWC/0AAhwAKOVgQj8ALEBAAEQEAAYABhYL/QACHAAo5WBCWAAsQEAARAQABgAGFgv9AAIcACjlYEJxACxAQABEBAAGAAYWC/0AAhwAKOVgQooALEBAAEQEAAYABhYL/QACHAAo5WBCowAsQEAARAQABgAGFgv9AAIcACjlYEK8ACxAQABEBAAGAAYWC/0AAhwAKOVgQtUALEBAAEQEBRgAGFgv9AAIcAAo5WBC7gAsQEAARAQABgAGFgv9AAIcACjlYEMHACxAQABEBAAGAAYWC/0AAhwAKOVgQyAALEBAAEQEAAYABhYL/QACHAAo5WBDOQAsQEAARAQABgAGFgv9AAIcAAcU7trkbuPs4EAt4r3gQHxggGj8IED','base64');
  await page.locator('input[type=file]').setInputFiles({name:'fixture-blue.webm',mimeType:'video/webm',buffer:clip});
  const clipRes=await clipUpload;assert.equal(clipRes.status(),200);
  const video=(await clipRes.json()).media;
  await page.waitForFunction(()=>Math.abs(Number(document.querySelector('input[aria-label="مدت پخش به ثانیه"]')?.value)-3.4)<.01);
  await page.getByRole('button',{name:'تمام بوم',exact:true}).click();
  await page.getByRole('spinbutton',{name:'عرض رسانه',exact:true}).fill('960');
  await page.getByRole('spinbutton',{name:'ارتفاع رسانه',exact:true}).fill('540');
  await page.getByRole('button',{name:'وسط بوم',exact:true}).click();
  const canvasBox=page.locator('.cp-preview-box');await canvasBox.scrollIntoViewIfNeeded();
  const canvas=await canvasBox.boundingBox(), mediaBox=await page.locator('.cp-media-box').boundingBox();
  await page.mouse.move(mediaBox.x+mediaBox.width/2,mediaBox.y+mediaBox.height/2);
  await page.mouse.down();await page.mouse.move(mediaBox.x+mediaBox.width/2-canvas.width*.13,mediaBox.y+mediaBox.height/2,{steps:4});await page.mouse.up();
  const moved=Number(await page.getByRole('spinbutton',{name:'از چپ رسانه',exact:true}).inputValue());assert.ok(moved<480&&moved>0);
  await page.getByRole('button',{name:'تست همین اکشن'}).click();
  await page.waitForFunction(()=>{const v=document.querySelector('.cp-preview-stage video');return v?.readyState>=2&&!v.paused});
  assert.equal(await page.locator('.cp-preview-stage video').evaluate(el=>getComputedStyle(el).objectFit),'contain');
  await page.getByRole('button',{name:'توقف پخش'}).click();
  await wait('PUT','/old/actions',page.getByText('ذخیره زنجیره'));
  await page.getByText('ذخیره زنجیره').waitFor({state:'hidden'});
  await page.reload();await edit.click();
  const cfg=actions.getAction(id,'old');assert.equal(cfg.steps[1].source.kind,'upload');assert.equal(cfg.steps[1].source.value,media.id);assert.equal(cfg.steps[2].source.value,voice.id);
  assert.equal(cfg.steps[2].duration_ms,7000);assert.equal(cfg.steps[2].duration_mode,'auto');
  assert.deepEqual(cfg.steps[1].media_layout,{x:25,y:25,width:50,height:50,fit:'contain'});
  assert.equal(cfg.steps[3].source.value,video.id);assert.ok(Math.abs(cfg.steps[3].duration_ms-3400)<10);
  assert.equal(cfg.steps[3].duration_mode,'auto');assert.equal(cfg.steps[3].media_layout.width,50);
  assert.ok(Math.abs(cfg.steps[3].media_layout.x-moved/1920*100)<.1);
  // Same stored rectangle on an actual isolated OBS-source page.
  await output.evaluate(step=>{const stage=document.querySelector('#redeemStage');stage.replaceChildren();void window.PBRedeem.playChain(stage,{steps:[step]});},cfg.steps[3]);
  await output.locator('#redeemStage video').waitFor();
  assert.equal(await output.locator('#redeemStage .redeem-layer').evaluate(el=>el.style.width),'50%');
  await close.click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.getByRole('button',{name:'پر کردن فرم با پیشنهاد پیام روی استریم',exact:true}).click();
  assert.equal(items.length,1, 'picking a preset is a local draft only');
  assert.equal(await page.getByRole('switch',{name:'دریافت متن بیننده هنگام ساخت',exact:true}).getAttribute('aria-checked'),'true');
  await page.getByPlaceholder(/نام پاداش/).fill('دوم');
  const createBlue=page.getByRole('button',{name:'انتخاب رنگ آبی (ساخت)',exact:true});
  // Guard against scroll/focus motion from a just-closed, tall reward editor.
  // A 720px viewport also makes at least part of the form scrollable.
  await page.setViewportSize({width:1280,height:720});
  await createBlue.click();
  assert.equal(await createBlue.getAttribute('aria-pressed'),'true');
  await wait('POST','',page.getByText('افزودن پاداش جدید'));
  assert.equal(items.find(r=>r.id==='new').background_color,'#35A7FF');
  assert.equal(items.find(r=>r.id==='new').is_user_input_required,true);
  assert.equal(items.find(r=>r.id==='new').should_redemptions_skip_request_queue,false);
  await page.getByText('ویرایش مشخصات پاداش «دوم»').waitFor();
  assert.equal(actions.getAction(id,'new').trigger,'accept');
  assert.match(actions.getAction(id,'new').steps[0].template,/\{input\}/);
  assert.equal(await page.getByRole('switch',{name:'دریافت متن بیننده هنگام ویرایش',exact:true}).getAttribute('aria-checked'),'true');
  await close.click();
  pending.push({id:'fixture-text-request',status:'pending',reward:{id:'new',title:'دوم',can_manage:true},redeemer:{username:'بیننده نمونه'},user_input:'متن درخواست آزمایشی'});
  pending.push({id:'fixture-reject-request',status:'pending',reward:{id:'new',title:'دوم',can_manage:true},redeemer:{username:'بیننده نمونه دیگر'},user_input:'درخواست دوم آزمایشی'});
  await page.getByRole('button',{name:/پیام‌ها و صف درخواست‌ها/}).click();
  const requestRow=page.locator('.glass-panel').filter({has:page.getByText('متن درخواست آزمایشی',{exact:true})});
  await requestRow.waitFor();
  assert.equal(await output.locator('#redeemStage .redeem-text').filter({hasText:'متن درخواست آزمایشی'}).count(),0);
  await requestRow.getByRole('button',{name:'تأیید درخواست',exact:true}).click();
  await page.getByText('تصمیم در Kick ثبت و از صف بازخوانی شد.',{exact:true}).waitFor();
  await output.locator('#redeemStage .redeem-text').filter({hasText:'متن درخواست آزمایشی'}).waitFor({timeout:7000});
  assert.equal(pending[0].status,'accepted');
  const rejectRow=page.locator('.glass-panel').filter({has:page.getByText('درخواست دوم آزمایشی',{exact:true})});
  await rejectRow.getByRole('button',{name:'رد درخواست',exact:true}).click();
  await rejectRow.waitFor({state:'hidden'});
  assert.equal(pending[1].status,'rejected');
  await page.reload();
  await page.locator('.glass-panel').filter({has:page.getByText('دوم',{exact:true})}).getByRole('button',{name:'ویرایش',exact:true}).click();
  await page.getByText('ویرایش مشخصات پاداش «دوم»').waitFor();
  // The dialog header commits before React hydrates the selected reward's editable state.
  // Wait for the persisted true flag (not just the title); failure still fails this test.
  await page.getByRole('switch',{name:'دریافت متن بیننده هنگام ویرایش',exact:true,checked:true}).waitFor();
  assert.equal(await page.getByRole('switch',{name:'دریافت متن بیننده هنگام ویرایش',exact:true}).getAttribute('aria-checked'),'true');
  await page.getByRole('switch',{name:'دریافت متن بیننده هنگام ویرایش',exact:true}).click();
  await wait('PATCH','/new',page.getByText('ذخیره مشخصات ریوارد'));
  assert.equal(items.find(r=>r.id==='new').is_user_input_required,false);
  page.once('dialog',d=>d.accept());
  await wait('DELETE','/new',page.getByRole('button',{name:'حذف این پاداش',exact:true}));
  await page.reload();
  await page.getByRole('switch',{name:'وضعیت ویرایش'}).waitFor();
  assert.equal(items.some(r=>r.id==='new'),false);
  assert.equal(await page.getByRole('switch',{name:'وضعیت دوم',exact:true}).count(),0);
  // The now-completed requests remain in redemption history after reward deletion.

});

test('manual VIP reward persists and copies only a verified redeemer command', {timeout:60000}, async t=>{
  const id=20862, slug='fixture-rewards-'+id;
  db.prepare('INSERT INTO channels(id,slug,username,access_token,scopes,created_at) VALUES(?,?,?,?,?,?)')
    .run(id,slug,slug,'fixture','channel:rewards:read channel:rewards:write',Date.now());
  const points=require('../server/channel-points');
  const actions=require('../server/redeem-actions');
  const source=require('../server/redeem-source');
  const items=[{id:'old',title:'قدیمی',cost:8,is_enabled:true,background_color:'#123ABC'}];
  const pending=[];
  actions.setAction(id,'old',{steps:[{type:'text',template:'متن قبلی'}]});
  points._setApiForTest(async (path,opts)=>{
    if(path.endsWith('/redemptions')) return {data:pending.filter(r=>r.status===opts.query?.status)};
    if(path.endsWith('/redemptions/accept')||path.endsWith('/redemptions/reject')){
      pending.filter(r=>opts.body.ids.includes(r.id)).forEach(r=>r.status=path.endsWith('/accept')?'accepted':'rejected');
      return {data:[]};
    }
    const index=items.findIndex(x=>path.endsWith('/'+x.id));
    switch(opts.method){
      case 'PATCH': Object.assign(items[index],opts.body); return {};
      case 'DELETE': items.splice(index,1); return {};
      case 'POST': items.push({id:'new',...opts.body});return {data:items.at(-1)};
      default: return {data:items};
    }
  });
  t.after(()=>points._setApiForTest(null));
  const app=express();
  app.get('/api/overlay/redeems',source.serve);
  app.get('/api/redeem-media/:id',(req,res)=>{const media=actions.mediaById(req.params.id);if(!media)return res.sendStatus(404);res.type(media.mime).send(media.data)});
  app.use('/api/channel-points/media',express.json({limit:'12mb'}));
  app.use(express.json());
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/channel-points'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],queue:[],chat:[],counters:{},status:{}});
  },api);
  app.get('/',(_,res)=>res.sendFile('public/app/index.html',{root:process.cwd()}));
  app.use(express.static('public'));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await (await browser.newContext()).newPage();
  page.setDefaultTimeout(6500);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  // System clipboard prompts differ across headless Chrome builds. Intercept the
  // browser boundary deterministically; the actual UI still calls writeText.
  await page.addInitScript(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__badgeCopied=text}}})});
  await page.context().route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/#/channel-points');
  const wait=async(method,suffix,button)=>{
    const response=page.waitForResponse(r=>r.url().endsWith('/rewards'+suffix)&&r.request().method()===method);
    await button.click();
    assert.equal((await response).ok(),true);
  };
  const close=page.getByRole('button',{name:'بستن پنجره',exact:true});
  // VIP/OG are native manual requests, never privileged commands via the bot.
  t.diagnostic('badge: selecting preset');
  await page.getByRole('button',{name:'وفاداری',exact:true}).click();
  await page.getByRole('button',{name:'پر کردن فرم با پیشنهاد درخواست بج VIP',exact:true}).click();
  assert.equal(items.length,1);
  assert.equal(await page.getByRole('switch',{name:'دریافت متن بیننده هنگام ساخت',exact:true}).getAttribute('aria-checked'),'false');
  await page.getByText('بج VIP را فقط صاحب کانال', {exact:false}).waitFor();
  await wait('POST','',page.getByText('افزودن پاداش جدید'));
  await page.getByText('ویرایش مشخصات پاداش «درخواست بج VIP»').waitFor();
  assert.equal(items.find(r=>r.id==='new').should_redemptions_skip_request_queue,false);
  assert.equal(actions.getAction(id,'new').trigger,'accept');
  t.diagnostic('badge: saved and verified upstream queue');
  await close.click();
  await page.reload();
  pending.push({id:'fixture-vip-request',status:'pending',reward:{id:'new',title:'درخواست بج VIP',can_manage:true},redeemer:{username:'FixtureViewer'},user_input:'/mod malicious'});
  await page.getByRole('button',{name:/پیام‌ها و صف درخواست‌ها/}).click();
  await page.getByText('/vip FixtureViewer',{exact:true}).waitFor();
  t.diagnostic('badge: queue loaded');
  const badgeRow=page.locator('.glass-panel').filter({has:page.getByText('/vip FixtureViewer',{exact:true})}).last();
  await badgeRow.getByRole('button',{name:'کپی دستور اعطای بج',exact:true}).click();
  await page.waitForFunction(()=>window.__badgeCopied==='/vip FixtureViewer');
  assert.equal(await page.evaluate(()=>window.__badgeCopied),'/vip FixtureViewer');
  assert.equal(pending.at(-1).status,'pending');
  t.diagnostic('badge: clipboard arguments verified');
  page.once('dialog',d=>d.dismiss());
  await badgeRow.getByRole('button',{name:'تأیید درخواست',exact:true}).click();
  assert.equal(pending.at(-1).status,'pending');
  page.once('dialog',d=>d.accept());
  await badgeRow.getByRole('button',{name:'تأیید درخواست',exact:true}).click();
  await page.getByText('تصمیم در Kick ثبت و از صف بازخوانی شد.',{exact:true}).waitFor();
  assert.equal(pending.at(-1).status,'accepted');
});

test('mobile demo opens and leaves the mini app without contacting linked Telegram accounts', {timeout:30000}, async t=>{
  const app=express();
  app.use('/app',express.static('public/app'));
  app.use('/api',(req,res)=>res.json({authenticated:false,items:[]}));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:320,height:720},hasTouch:true});
  page.setDefaultTimeout(6500);
  await page.addInitScript(()=>localStorage.setItem('patogh_demo_session','1'));
  let telegramRequests=0;
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.pathname.startsWith('/api/tg/')||url.pathname==='/api/telegram/launch')telegramRequests++;
    return url.origin===origin?route.continue():route.abort();
  });
  await page.goto(origin+'/app/#/telegram');
  const enter=page.getByRole('button',{name:'پیش‌نمایش مینی‌اپ'});
  await enter.waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const header=await page.locator('.studio-bar h1').evaluate(h=>[h.scrollWidth-h.clientWidth,h.scrollHeight-h.clientHeight]);
  assert.ok(header.every(delta=>delta<=1), 'Title overflows by '+header.join(' × ')+'px');
  await page.getByRole('button',{name:'فقط دونیت'}).click();
  const limit=page.getByLabel('حداقل مبلغ اعلان به تومان');
  await limit.fill('-1');
  assert.ok(await page.getByRole('button',{name:'ثبت مبلغ'}).isDisabled());
  await limit.fill('۵۰٬۰۰۰');
  await page.getByRole('button',{name:'ثبت مبلغ'}).click();
  assert.equal(await limit.inputValue(),'50000');
  await enter.click();
  await page.locator('.studio-mini header').waitFor();
  assert.equal(await page.getByText(/ارتباط قطع است/).count(),0);
  assert.equal(await page.getByRole('button',{name:/همگام‌سازی داده/}).count(),0);
  const input=page.getByLabel('متن پیام چت');
  await input.focus();
  await page.setViewportSize({width:320,height:390});
  await page.waitForSelector('.studio-mini[data-keyboard]');
  const rect=await input.boundingBox();
  assert.ok(rect.y>=0 && rect.y+rect.height<=390);
  await input.blur();
  await page.setViewportSize({width:320,height:720});
  await page.getByRole('button',{name:'دستورهای سریع',exact:true}).click();
  await page.keyboard.press('Escape');
  for(const tab of ['استریم','دونیت‌ها','قرعه‌کشی','تنظیمات','اتاق کنترل']){
    await page.locator('.studio-mini>nav').getByRole('button',{name:tab,exact:true}).click();
    assert.ok(await page.locator('.studio-mini>main').evaluate(el=>el.scrollWidth<=el.clientWidth+1),tab);
  }
  await page.getByRole('button',{name:'بازگشت به پنل'}).click();
  await enter.waitFor();
  assert.equal(telegramRequests,0);
});

test('signed mobile Telegram launches isolate two linked users, unlinked sessions and stale cookies', {timeout:45000},async t=>{
  const {createHmac,randomBytes}=require('node:crypto');
  const before=process.env.TELEGRAM_BOT_TOKEN;
  process.env.TELEGRAM_BOT_TOKEN=randomBytes(32).toString('hex');
  t.after(()=>{if(before)process.env.TELEGRAM_BOT_TOKEN=before;else delete process.env.TELEGRAM_BOT_TOKEN});
  const secret=createHmac('sha256','WebAppData').update(process.env.TELEGRAM_BOT_TOKEN).digest();
  function launch(id){
    const params=new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)),user:JSON.stringify({id})});
    params.set('hash',createHmac('sha256',secret).update([...params].map(p=>p.join('=')).join('\n')).digest('hex'));
    return '#tgWebAppData='+encodeURIComponent(params.toString())+'&tgWebAppPlatform=android';
  }
  const ids=[31901,31902];
  for(const id of ids){
    const slug='fixture-tg-'+id;
    db.prepare('INSERT INTO channels(id,slug,username,created_at) VALUES(?,?,?,?)').run(id,slug,slug,Date.now());
    db.prepare('INSERT INTO telegram_links(channel_id,chat_id,owner_tg_user_id,linked_at) VALUES(?,?,?,?)').run(id,String(id),String(id),Date.now());
    db.prepare("INSERT INTO chat_messages (id,channel_id,sender_id,username,content,created_at) VALUES(?,?,?,'fixture_chat',?,?)")
      .run('tg-test-'+id,id,id,'پیام آزمایشی '+id,Date.now());
  }
  const entry=require('../server/mini-entry');
  const app=express().use(express.json());
  app.get(entry.paths,(req,res,next)=>entry.serve('public/app/index.html',res,next));
  let cookies=0,web=0;
  app.use('/api/tg',(req,res,next)=>{if(req.get('cookie'))cookies++; next()},require('../server/routes').tg);
  app.use('/api',(req,res)=>{if(req.path==='/me')web++;res.json({})});
  app.use(express.static('public'));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  for(const id of ids){
    const other=ids.find(n=>n!==id);
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    page.setDefaultTimeout(7500);
    await page.context().addCookies([{name:'pb_session',value:session.createSession(other),url:origin}]);
    await page.addInitScript(()=>localStorage.setItem('patogh_demo_session','1'));
    await page.route('**/*',r=>{
      if(r.request().url().startsWith('https://telegram.org/js/telegram-web-app.js'))return r.fulfill({
        contentType:'application/javascript',body:"window.Telegram={WebApp:{initData:new URLSearchParams(location.hash.slice(1)).get('tgWebAppData')}}"
      });
      return new URL(r.request().url()).origin===origin?r.continue():r.abort();
    });
    await page.goto(origin+'/cockpit-tg.html'+launch(id));
    for(let round=0;round<2;round++){
      if(round)await page.reload();
      await page.locator('.studio-mini header').getByText('@fixture-tg-'+id).waitFor();
      await page.getByText('پیام آزمایشی '+id,{exact:true}).first().waitFor();
      assert.equal((await page.locator('body').innerText()).includes(String(other)),false);
    }
    await page.locator('.studio-mini>nav').getByRole('button',{name:'تنظیمات'}).click();
    await page.getByRole('button',{name:'فقط دونیت'}).click();
    const limit=page.getByLabel('حداقل مبلغ اعلان به تومان');
    await limit.fill(String(id));
    await page.getByRole('button',{name:'ثبت مبلغ'}).click();
    await page.getByText('تنظیمات تلگرام ذخیره شد.',{exact:true}).first().waitFor();
    await page.waitForFunction(()=>document.querySelector('#tg-limit')?.disabled===false);
    assert.equal(require('../server/channels').getSettings(id).telegram_preferences.minDonationAlert,id);
    await page.reload();
    await page.locator('.studio-mini>nav').getByRole('button',{name:'تنظیمات'}).click();
    assert.equal(await limit.inputValue(),String(id));
    db.prepare('DELETE FROM telegram_links WHERE channel_id=?').run(id);
    await page.goto(origin+'/tg'+launch(id));
    await page.locator('.studio-mini [role=alert]').waitFor();
    assert.equal(await page.locator('.studio-mini header').count(),0);
    await page.goto(origin+'/miniapp');
    await page.getByText('اتصال تلگرام لازم است').waitFor();
    await page.close();
  }
  assert.equal(cookies,0);assert.equal(web,0);
});

test('foreign support readback stays in donations after refresh', {timeout:35000}, async t=>{
  const id=-50301,slug='fixture_fx_mobile';
  db.prepare('INSERT INTO channels(id,slug,username,access_token,created_at) VALUES(?,?,?,?,?)').run(id,slug,slug,'fixture',Date.now());
  require('../server/channels').updateSettings(id,{bot_mod_status:'verified'});
  t.mock.method(require('../server/rates'),'fetchRateItems',async()=>({items:{usd:{toman:12500}},at:Date.now(),source:'fixture.invalid'}));
  const app=express();
  app.use('/app',express.static('public/app'));
  app.use(express.json());
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/donations') || ['/me','/dashboard','/cockpit'].includes(req.path))return next();
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/app/#/donations');
  await page.getByRole('tab',{name:'حمایت ارزی'}).click();
  await page.getByText('ثبت حمایت ارزی',{exact:true}).click();
  await page.getByPlaceholder('شناسه یکتای رسید').fill('fixture-receipt');
  await page.getByPlaceholder('مبلغ اصلی').fill('2.15');
  await page.getByText('ثبت رسید دریافتی').click();
  await page.getByText(/رسید تأیید شد/).waitFor();
  await page.reload();
  await page.getByText('2.15 USD').first().waitFor();
  await page.goto(origin+'/app/#/dashboard');
  await page.locator('.ob-dashboard').waitFor();
  assert.equal(await page.getByText(/آخرین حمایت ارزی/).count(),0);
  assert.equal(await page.getByText(/fixture.invalid/).count(),0);
  await page.goto(origin+'/app/#/donations');
  await page.getByText('2.15 USD').first().waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
});

test('OBS v5 browser link verifies challenge, phone controls, drop warning, disconnection and revocation',{timeout:55000},async t=>{
  const {WebSocketServer}=require('ws');
  const {createHash,randomBytes}=require('node:crypto');
  const password=randomBytes(15).toString('hex');
  const digest=s=>createHash('sha256').update(s).digest('base64');
  const local=new WebSocketServer({port:0,host:'127.0.0.1'});
  await once(local,'listening');
  t.after(()=>{for(const c of local.clients)c.terminate();local.close()});
  let scene='آغاز',samples=0,valid=false,source=true;
  local.on('connection',ws=>{
    const send=(op,d)=>ws.send(JSON.stringify({op,d}));
    send(0,{authentication:{salt:'fixture',challenge:'test'}});
    ws.on('message',data=>{
      const {op,d}=JSON.parse(data);
      if(op===1){
        valid=d.authentication===digest(digest(password+'fixture')+'test');
        if(!valid)return ws.close(4009);
        return send(2,{negotiatedRpcVersion:1});
      }
      if(op!==6)return;
      const {requestId,requestType,requestData}=d;
      if(requestType==='SetCurrentProgramScene')scene=requestData.sceneName;
      if(requestType==='SetSceneItemEnabled')source=requestData.sceneItemEnabled;
      if(requestType==='GetStreamStatus')samples++;
      const responses={
        GetVersion:{availableRequests:['GetVersion','GetStats']},
        GetStats:{cpuUsage:12,activeFps:60},GetVideoSettings:{fpsNumerator:60,fpsDenominator:1},
        GetStreamStatus:{outputActive:true,outputBytes:1000000*samples,outputDuration:samples*4000,outputSkippedFrames:samples-1},
        GetSceneList:{currentProgramSceneName:scene,scenes:[{sceneName:'آغاز'},{sceneName:'استراحت'}]},
        GetSceneItemList:{sceneItems:[{sourceName:'ورودی آزمایش',sceneItemId:1,sceneItemEnabled:source}]},
        GetSceneTransitionList:{transitions:[{transitionName:'Fade'}]},GetHotkeyList:{hotkeys:['fixture']},
        GetInputMute:{inputMuted:false},GetInputVolume:{inputVolumeMul:0.5}
      };
      send(7,{requestId,requestType,responseData:responses[requestType]||{},requestStatus:{result:true}});
    });
  });
  const id=-5501,slug='fixture_obs_browser';
  db.prepare('INSERT INTO channels(id,slug,username,access_token,created_at) VALUES(?,?,?,?,?)').run(id,slug,slug,'fixture',Date.now());
  require('../server/channels').updateSettings(id,{bot_mod_status:'verified'});
  const app=express();
  app.use('/app',express.static('public/app'));
  app.use(express.json());
  app.use('/api',(req,res,next)=>{
    assert.ok(!JSON.stringify(req.body||{}).includes(password));
    if(req.path.startsWith('/obs/') || req.path==='/me')return next();
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  const server=app.listen(0,'127.0.0.1');
  require('../server/realtime').attach(server);
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await context.addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  context.setDefaultTimeout(11000);
  const phone=await context.newPage();
  phone.on('dialog',d=>d.accept());
  await phone.goto(origin+'/app/#/obs');
  await phone.getByText('ساخت لینک برای رایانهٔ OBS',{exact:true}).click();
  const panel=phone.locator('main');
  await phone.getByText('کپی لینک').waitFor();
  const url=await panel.locator('input[type=password]').inputValue();
  const host=await context.newPage();
  await host.goto(url);
  await host.locator('details summary').filter({hasText:'درگاه پیشرفته'}).click();
  await host.locator('input[name=port]').fill(String(local.address().port));
  await host.locator('input[name=password]').fill(password);
  await host.getByRole('button',{name:'اتصال به OBS'}).click();
  await host.getByText(/رابط OBS متصل است/).waitFor();
  assert.ok(valid);
  assert.ok(!host.url().includes('obs-link'));
  await phone.bringToFront();
  await phone.getByRole('button',{name:'استراحت',exact:true}).click();
  await phone.locator('small').filter({hasText:/روی آنتن.*استراحت/}).first().waitFor();
  assert.equal(scene,'استراحت');
  await phone.getByRole('button',{name:'پنهان کردن',exact:true}).first().click();
  await phone.getByRole('button',{name:'پنهان کردن',exact:true}).click();
  await phone.getByRole('button',{name:'نمایش منبع',exact:true}).waitFor();
  assert.equal(source,false);
  await phone.getByText(/فریم افتاده زیاد است|افت فریم در پخش/).first().waitFor();
  assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth),390);
  for(const c of local.clients)c.close();
  await phone.getByText('OBS متصل نیست',{exact:true}).waitFor();
  const bridge=require('../server/flows/obs');
  assert.throws(()=>bridge.request(id,{type:'record',on:true}),{httpStatus:409});
  assert.equal(bridge.verify(-5502,url.split('=')[1]),false);
  bridge.rotate(id);
  assert.equal(bridge.verify(id,url.split('=')[1]),false);
});

test('Telegram dashboard rejects stale reads and waits for a new personal link', {timeout:35000},async t=>{
  const app=express().use(express.json());
  app.use('/app',express.static('public/app'));
  const slug='fixture-'+crypto.randomUUID().slice(0,8);
  let preferences={notifyDonations:true,minDonationAlert:20000},persist=false,linkedAt=1;
  app.use('/api',(req,res)=>{
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug},account_connected:true,settings:{bot_mod_status:'verified'}});
    if(req.path==='/telegram')return res.json({linked:true,personal_linked_at:linkedAt,preferences});
    if(req.path==='/telegram/link')return res.json({issued_at:100,expires_at:600100,url:'https://t.me/example_invalid',bot_username:'example_invalid',code:'synthetic'});
    if(req.path==='/telegram/preferences'){
      const updated={...preferences,...req.body};
      if(persist)preferences=updated;
      return res.json({ok:true,preferences:updated});
    }
    res.json({items:[],widgets:[],counters:{},chat:[],status:{}});
  });
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844}});
  page.setDefaultTimeout(8500);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/app/#/telegram');
  const input=page.getByLabel('حداقل مبلغ اعلان به تومان');
  await input.fill('۵۰٬۰۰۰');
  const save=page.getByRole('button',{name:'ثبت مبلغ'});
  await save.click();
  await page.locator('.tg-prefs [role=alert]').waitFor();
  assert.equal(await input.inputValue(),'۵۰٬۰۰۰');
  persist=true;
  await save.click();
  await page.waitForFunction(()=>document.querySelector('#tg-limit')?.value==='50000');
  await page.reload();
  assert.equal(await input.inputValue(),'50000');
  await page.getByRole('button',{name:'اتصال دوباره'}).click();
  const code=page.getByText('/start synthetic',{exact:true});
  await code.waitFor();
  await page.waitForResponse(r=>r.url()===origin+'/api/telegram');
  assert.ok(await code.isVisible());
  linkedAt=200;
  await page.getByText('اتصال تأیید شد.',{exact:true}).waitFor();
  assert.equal(await code.count(),0);
});

test('music playback by title survives navigation and a saved playlist survives reload', {timeout:45000}, async t=>{
  const id=-50302,slug='fixture_silent_audio';
  db.prepare('INSERT INTO channels(id,slug,username,access_token,created_at) VALUES(?,?,?,?,?)').run(id,slug,slug,'fixture',Date.now());
  require('../server/channels').updateSettings(id,{bot_mod_status:'verified',song:{mode:'site'}});
  const app=express();
  app.use('/app',express.static('public/app'));
  app.use(express.json());
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/songs')||req.path==='/me')return next();
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:err.message}));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const page=await context.newPage();
  page.setDefaultTimeout(7500);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/app/#/songs');
  await page.getByRole('button',{name:/فایل‌های من/}).click();
  const bytes=8000*30,buffer=Buffer.alloc(44+bytes,128);
  buffer.write('RIFF',0);buffer.writeUInt32LE(bytes+36,4);buffer.write('WAVEfmt ',8);
  buffer.writeUInt32LE(16,16);buffer.writeUInt16LE(1,20);buffer.writeUInt16LE(1,22);
  buffer.writeUInt32LE(8000,24);buffer.writeUInt32LE(8000,28);buffer.writeUInt16LE(1,32);
  buffer.writeUInt16LE(8,34);buffer.write('data',36);buffer.writeUInt32LE(bytes,40);
  await page.locator('.music-upload input').setInputFiles({name:'قطعه آزمایشی.wav',mimeType:'audio/wav',buffer});
  await page.getByRole('button',{name:'ثبت فایل'}).click();
  await page.getByRole('button',{name:'حذف فایل'}).waitFor();
  const query=page.getByLabel('نام آهنگ یا نام خواننده');
  await query.fill('قطعه آزمايشي');
  await query.press('Enter');
  const playing=()=>page.waitForFunction(()=>[...document.querySelectorAll('audio')].some(a=>a.currentSrc.includes('/songs/media/')&&!a.paused&&a.currentTime>0));
  await playing();
  // The actual authenticated add entry point handles unsupported links and
  // offline provider errors without phantom rows; no external media is loaded.
  const songsFixture=require('../server/songs');
  const before=songsFixture.queueOf(id).length;
  await query.fill('https://example.invalid/audio.mp3');
  await query.press('Enter');
  await page.getByRole('alert').filter({hasText:'لینک معتبر'}).waitFor();
  assert.equal(songsFixture.queueOf(id).length,before);
  await query.fill('fictional unavailable recording');
  await query.press('Enter');
  await page.getByRole('alert').filter({hasText:'ارتباط با سرویس صوتی برقرار نشد'}).waitFor();
  assert.equal(songsFixture.queueOf(id).length,before);
  assert.equal(await query.inputValue(),'fictional unavailable recording');
  await query.fill('');
  const url=origin+'/api/songs/media/'+require('../server/songs').currentOf(id).audio_id;
  const partial=await page.request.get(url,{headers:{Range:'bytes=0-43'}});
  assert.equal(partial.status(),206);
  assert.deepEqual(await partial.body(),buffer.subarray(0,44));
  const other=await page.context().newPage();
  other.setDefaultTimeout(7500);
  await other.goto(origin+'/app/#/songs');
  await other.getByText('پخش در تب دیگر',{exact:true}).waitFor();
  assert.equal(await other.locator('audio[src]').count(),0);
  await other.close();
  const companion=page.waitForEvent('popup');
  await page.getByRole('button',{name:'پخش‌کننده در پنجره جدا'}).first().click();
  const popup=await companion;
  popup.setDefaultTimeout(5500);
  await popup.waitForFunction(()=>getComputedStyle(document.querySelector('.player-remote')).display==='flex');
  await popup.getByRole('button',{name:'مکث'}).click();
  await page.waitForFunction(()=>document.querySelector('audio[src*="/songs/media/"]')?.paused);
  await popup.getByRole('button',{name:'شروع پخش'}).click();
  await playing();
  assert.equal(await popup.locator('audio').count(),0);
  await popup.close();
  await playing();
  await page.getByRole('button',{name:/پلی‌لیست‌ها/}).click();
  await page.getByLabel('نام پلی‌لیست').fill('شروع استریم');
  await page.locator('.music-body form button').click();
  await page.getByRole('button',{name:'افزودن به فهرست'}).click();
  const enqueue=page.getByRole('button',{name:'افزودن پلی‌لیست به صف'});
  await enqueue.waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  const audio=await page.locator('audio[src*="/songs/media/"]').elementHandle();
  await page.evaluate(()=>location.hash='/telegram');
  await query.waitFor({state:'detached'});
  assert.equal(await audio.evaluate(a=>a.isConnected&&!a.paused),true);
  await page.evaluate(()=>location.hash='/songs');
  await page.getByRole('button',{name:'آهنگ بعدی'}).click();
  await page.locator('audio[src*="/songs/media/"]').waitFor({state:'detached'});
  await page.reload();
  await page.getByRole('button',{name:/پلی‌لیست‌ها/}).click();
  await enqueue.click();
  await playing();
  assert.equal(require('../server/songs').currentOf(id).source,'playlist');
  await page.locator('audio[src*="/songs/media/"]').evaluate(a=>{a.currentTime=a.duration-0.15});
  await page.locator('audio[src*="/songs/media/"]').waitFor({state:'detached'});
  assert.equal(require('../server/songs').currentOf(id),null);
  assert.equal((await page.request.get(url)).status(),404);
});

test('hybrid queue uses only a visible official-player adapter, preserves lease and advances with a synthetic ended event', {timeout:45000}, async t=>{
  const id=-50303,slug='fixture_hybrid_player';
  db.prepare('INSERT INTO channels(id,slug,username,access_token,created_at) VALUES(?,?,?,?,?)').run(id,slug,slug,'fixture',Date.now());
  require('../server/channels').updateSettings(id,{bot_mod_status:'verified',song:{mode:'site',youtube_enabled:true}});
  const key=process.env.YOUTUBE_DATA_API_KEY;
  process.env.YOUTUBE_DATA_API_KEY='synthetic-key-for-browser-test';
  t.after(()=>{if(key===undefined)delete process.env.YOUTUBE_DATA_API_KEY;else process.env.YOUTUBE_DATA_API_KEY=key;});
  const songs=require('../server/songs');
  const originalFetch=global.fetch;
  const ids=['fixture001a','fixture002a'];
  global.fetch=async (input,opts)=>{
    const u=new URL(input?.url||input);
    if(u.hostname!=='www.googleapis.com')return originalFetch(input,opts);
    if(u.pathname==='/youtube/v3/search')return {ok:true,json:async()=>({items:[{id:{videoId:ids[0]}}]})};
    if(u.pathname==='/youtube/v3/videos')return {ok:true,json:async()=>({items:u.searchParams.get('id').split(',').filter(id=>ids.includes(id)).map((id)=>({
      id,snippet:{title:id===ids[0]?'Synthetic fixture first':'Synthetic fixture second',channelTitle:'Synthetic provider',liveBroadcastContent:'none'},
      status:{embeddable:true,privacyStatus:'public',uploadStatus:'processed'},contentDetails:{duration:'PT1M15S'}
    }))})};
    throw Error('unexpected external endpoint');
  };
  t.after(()=>{global.fetch=originalFetch;});
  const app=express();
  app.use('/app',express.static('public/app'));
  app.use(express.json());
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/songs')||req.path==='/me')return next();
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:err.message}));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  page.setDefaultTimeout(9000);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  // No real YouTube request or protected media. The official adapter's
  // contract is exercised with a synthetic UI/event fixture.
  await page.context().route('**/*',r=>{
    if(r.request().url()==='https://www.youtube.com/iframe_api')return r.fulfill({contentType:'application/javascript',body:`
      window.YT={Player:class{
        constructor(host,opts){this.host=host;this.opts=opts;host.dataset.syntheticVideo=opts.videoId;
          const button=document.createElement('button');button.textContent='Synthetic end';button.onclick=()=>opts.events.onStateChange({data:0,target:this});host.append(button);
          setTimeout(()=>opts.events.onReady({target:this}),20);}
        playVideo(){this.opts.events.onStateChange({data:1,target:this});}
        pauseVideo(){this.opts.events.onStateChange({data:2,target:this});}
        setVolume(n){this.host.dataset.volume=n;}
        getCurrentTime(){return 2;}getDuration(){return 75;}
        destroy(){this.host.remove();}
      }};
      window.onYouTubeIframeAPIReady();
    `});
    return new URL(r.request().url()).origin===origin?r.continue():r.abort();
  });
  await page.goto(origin+'/app/#/songs');
  const query=page.getByLabel('نام آهنگ یا نام خواننده');
  await page.getByLabel('منبع درخواست').selectOption('youtube');
  await query.fill('Synthetic fixture first');
  await page.getByRole('button',{name:'دیدن نسخه‌ها'}).click();
  await page.getByRole('button',{name:'افزودن همین نسخه'}).click();
  await page.getByText('Synthetic fixture first',{exact:true}).first().waitFor();
  await query.fill('https://youtu.be/fixture002a');
  await query.press('Enter');
  await page.getByText('Synthetic fixture second',{exact:true}).first().waitFor();
  assert.equal(songs.view(id).queue[0].video_id,'fixture002a');
  const holder=page.getByLabel('پلیر رسمی یوتیوب',{exact:true});
  await holder.scrollIntoViewIfNeeded();
  await page.locator('[data-synthetic-video="fixture001a"]').waitFor();
  await page.getByRole('button',{name:'شروع / ادامه ویدیو'}).click();
  assert.equal(await page.locator('audio[src]').count(),0);
  await page.getByRole('button',{name:'Synthetic end'}).click();
  await page.locator('[data-synthetic-video="fixture002a"]').waitFor();
  assert.equal(songs.view(id).current.video_id,'fixture002a');
  assert.equal(songs.view(id).history[0].status,'done');
  await page.evaluate(()=>location.hash='/telegram');
  await page.locator('[data-synthetic-video]').waitFor({state:'detached'});
  assert.equal(await page.locator('audio[src]').count(),0);
  assert.equal(songs.view(id).current.video_id,'fixture002a');
  await page.evaluate(()=>location.hash='/songs');
  await page.getByLabel('پلیر رسمی یوتیوب',{exact:true}).scrollIntoViewIfNeeded();
  await page.locator('[data-synthetic-video="fixture002a"]').waitFor();
  await page.getByRole('button',{name:'آهنگ بعدی'}).click();
  await page.locator('[data-synthetic-video]').waitFor({state:'detached'});
  assert.equal(songs.view(id).current,null);
});

require('./assistant-browser.cjs');
require('./story-browser.cjs');
require('./telegram-username-browser.cjs');
require('./raid-browser.cjs');
require('./performance-browser.cjs');
require('./dock-theme-browser.cjs');

test('control room websocket and private dock poll keep receiving chat during a slow snapshot', {timeout:30000}, async t=>{
  const id=18901, other=18902;
  const channels=require('../server/channels');
  for(const n of [id,other]) {
    db.prepare('INSERT INTO channels(id,slug,username,access_token,created_at) VALUES(?,?,?,?,?)').run(n,'fixture-chat-'+n,'fixture-chat-'+n,'fixture',Date.now());
    channels.updateSettings(n,{bot_mod_status:'verified'});
  }
  const monitor=require('../server/monitor'),token=monitor.rotate(id);
  const app=express(), appDir=process.env.PB_CHAT_APP_DIR||'public/app';
  app.use('/app',express.static(appDir));
  app.get('/monitor.html',(_,res)=>res.sendFile(require('node:path').resolve(appDir,'index.html')));
  // Delay unrelated dock metadata (simulates a slow provider/emote service).
  // The actual authenticated /monitor/chat handler must still return chats.
  app.get('/api/monitor/chat',monitor.chatHandler);
  app.get('/api/monitor/data',(_,res)=>{const timer=setTimeout(()=>res.status(503).end(),9000);res.on('close',()=>clearTimeout(timer));});
  let hold=false,resolveHeld;
  const held=new Promise(resolve=>{resolveHeld=resolve});
  app.get('/api/cockpit',(req,res,next)=>{
    if(!hold)return next();
    hold=false;
    const json=res.json.bind(res);
    res.json=payload=>{resolveHeld(()=>{if(!res.destroyed)json(payload)});return res;};
    next();
  });
  app.use('/api',(req,res,next)=>{
    if(['/me','/cockpit'].includes(req.path))return next();
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||500).json({message:err.message}));
  const server=app.listen(0,'127.0.0.1');
  require('../server/realtime').attach(server);
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:850}});
  const dock=await browser.newPage({viewport:{width:500,height:850}});
  for(const p of [page,dock]){
    p.setDefaultTimeout(7500);
    await p.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  }
  const errors=[];
  for(const p of [page,dock])p.on('pageerror',e=>errors.push(e.message));
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.goto(origin+'/app/#/cockpit');
  await page.locator('.studio-chat').waitFor();
  await dock.goto(origin+'/monitor.html?token='+token);
  await dock.locator('.dock-chat').waitFor();
  // Ensure an actual poll response was captured before the next message,
  // then leave its stale snapshot waiting while WS pushes new chat.
  hold=true;
  const release=await Promise.race([held,new Promise((_,reject)=>setTimeout(()=>reject(Error('cockpit refresh not observed')),7500))]);
  const post=async(channel,message,text)=>require('../server/webhooks').onChat(channels.getChannel(channel),{
    message_id:message,content:text,created_at:new Date().toISOString(),
    sender:{user_id:channel+10000,username:'fixture_viewer',identity:{badges:[]}},
  });
  try {
    await post(other,'browser-other-chat','other channel marker');
    await post(id,'browser-visible-chat','پیام آزمایشی مشترک');
    await post(id,'browser-visible-chat','پیام آزمایشی مشترک');
    await page.getByText('پیام آزمایشی مشترک',{exact:true}).waitFor();
    await dock.getByText('پیام آزمایشی مشترک',{exact:true}).waitFor();
    assert.equal(await page.getByText('پیام آزمایشی مشترک',{exact:true}).count(),1);
    assert.equal(await dock.getByText('پیام آزمایشی مشترک',{exact:true}).count(),1);
    assert.equal(await page.getByText('other channel marker',{exact:true}).count(),0);
    assert.equal(await dock.getByText('other channel marker',{exact:true}).count(),0);
  }finally{release()}
  await page.waitForTimeout(300);
  assert.equal(await page.getByText('پیام آزمایشی مشترک',{exact:true}).count(),1);
  monitor.rotate(id);
  await dock.getByText('این لینک داک معتبر نیست یا چرخانده شده است؛ لینک تازه را از بخش داک کپی کنید.',{exact:true}).waitFor();
  assert.equal(await dock.getByText('پیام آزمایشی مشترک',{exact:true}).count(),0);
  assert.deepEqual(errors,[]);
  await page.close();await dock.close();
});

test('donation studio saves a W01 theme and renders the same donation in OBS without a second source',{timeout:45000},async t=>{
  const id=19334;
  const actions=require('../server/redeem-actions');
  const gif=require('../server/donation-gif');
  const source=require('../server/redeem-source');
  db.prepare('INSERT INTO channels(id,slug,username,access_token,created_at) VALUES(?,?,?,?,?)').run(id,'fixture-gif-'+id,'fixture-gif-'+id,'fixture',Date.now());
  require('../server/channels').updateSettings(id,{bot_mod_status:'verified',onboarding_tour_seen_at:Date.now()});
  const rule=gif.create(id,{title:'قانون نمونه',min_amount:1000,config:{steps:[{id:'text-original',type:'text',template:'{name} {amount}',duration_ms:6500}]}});
  const original=source.source(id);
  const media=actions.saveMedia(id,{kind:'image',mime:'image/gif',name:'sample-donation.gif',data_base64:'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'});
  const app=express();
  app.use(express.json({limit:'1mb'}));
  app.get('/api/overlay/redeems',source.serve);
  app.get('/api/redeem-media/:id',(req,res)=>{const entry=actions.mediaById(req.params.id);if(!entry)return res.sendStatus(404);res.type(entry.mime).send(entry.data)});
  app.use('/api',api);
  app.use(express.static('public'));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  page.setDefaultTimeout(10000);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/app/#/gif-donations');
  await page.getByRole('heading',{name:'استودیو گیف دونیت'}).waitFor();
  const iframe=page.frameLocator('iframe[title="پیش‌نمایش تم حمایت"]');
  await iframe.locator('#card strong').filter({hasText:'حامی نمونه'}).waitFor();
  assert.equal(await page.locator('iframe[title="پیش‌نمایش تم حمایت"]').evaluate(el=>getComputedStyle(el).colorScheme),'normal');
  await page.getByRole('button',{name:/فراست/}).first().click();
  await page.getByText('گیف، تصویر و صدا (هم‌زمان با آلرت)',{exact:true}).click();
  await page.getByRole('button',{name:'کتابخانهٔ فایل‌های کانال'}).first().click();
  await page.getByRole('button',{name:/sample-donation.gif/}).click();
  await iframe.locator('.alert-file').waitFor();
  await iframe.locator('.alert-file').evaluate(el=>el.decode());
  await page.getByRole('button',{name:'ثبت طرح روی قانون'}).click();
  await page.getByText('طرح ذخیره و بازخوانی شد.',{exact:true}).waitFor();
  const saved=gif.get(id,rule.id);
  assert.equal(saved.config.steps[0].id,'text-original');
  assert.equal(saved.config.steps[0].style.alert.config.theme,'art-frost');
  assert.equal(saved.config.steps[0].style.alert.config.rules.donation.media,'image:'+media.id);
  assert.equal(source.source(id),original);
  await page.reload();
  await page.getByRole('button',{name:'ثبت طرح روی قانون'}).waitFor();
  await page.frameLocator('iframe[title="پیش‌نمایش تم حمایت"]').locator('main[data-companion="frost"]').waitFor();
  if(process.env.PATOGH_GIF_SCREENSHOT)await page.screenshot({path:process.env.PATOGH_GIF_SCREENSHOT,fullPage:true});
  const overlay=await browser.newPage({viewport:{width:1920,height:1080}});
  overlay.setDefaultTimeout(10000);
  await overlay.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const ready=overlay.waitForResponse(r=>r.url().includes('/api/overlay/redeems')&&r.ok());
  await overlay.goto(origin+'/redeem-overlay.html#r.'+original);await ready;
  gif.runForDonation(id,{donor:'حامی آزمایشی',amount:123000,message:'پیام آزمایشی',source:'donofa',externalId:'browser-fixture'});
  const live=overlay.frameLocator('#redeemStage iframe');
  await live.locator('#card strong').filter({hasText:'حامی آزمایشی'}).waitFor();
  await live.locator('#sub').filter({hasText:'پیام آزمایشی'}).waitFor();
  await live.locator('.alert-file').evaluate(el=>el.decode());
  assert.equal(await overlay.locator('#redeemStage iframe').count(),1);
  assert.equal(await overlay.locator('#redeemStage iframe').evaluate(el=>getComputedStyle(el).colorScheme),'normal');
  assert.equal(await live.locator('main').getAttribute('data-companion'),'frost');
  assert.equal(await live.locator('#sub').innerText(),'۱۲۳٬۰۰۰ تومان · پیام آزمایشی');
  if(process.env.PATOGH_GIF_OBS_SCREENSHOT)await overlay.screenshot({path:process.env.PATOGH_GIF_OBS_SCREENSHOT,omitBackground:true});
});

test('GIF rule builder creates exact amounts, matches provider/message and persists after reload',{timeout:45000}, async t=>{
  const id=19337, gif=require('../server/donation-gif'), source=require('../server/redeem-source');
  db.prepare('INSERT INTO channels(id,slug,username,access_token,created_at) VALUES(?,?,?,?,?)').run(id,'fictional-rule-'+id,'fictional-rule-'+id,'fixture',Date.now());
  require('../server/channels').updateSettings(id,{bot_mod_status:'verified',onboarding_tour_seen_at:Date.now()});
  const old=gif.create(id,{title:'قانون قدیمی',min_amount:1000,config:{steps:[{type:'text',template:'{name}',duration_ms:1000}]}});
  const token=source.source(id),app=express(); app.use(express.json());app.use('/api',api);app.use(express.static('public'));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1366,height:930},reducedMotion:'reduce'});page.setDefaultTimeout(10000);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/app/#/gif-donations');await page.getByRole('heading',{name:'استودیو گیف دونیت'}).waitFor();
  await page.getByText('ساخت قانون جدید',{exact:true}).click();
  const form=page.locator('form').filter({has:page.getByRole('button',{name:'ساخت قانون',exact:true})});
  await form.getByLabel('عنوان قانون',{exact:true}).fill('قانون دقیق');
  await form.getByLabel('نوع شرط',{exact:true}).selectOption('exact');
  await form.getByLabel('مبلغ (تومان)',{exact:true}).fill('۲۵۰٬۰۰۰');
  await form.getByText('شرط‌های بیشتر و اولویت',{exact:true}).click();
  await form.getByLabel('منبع حمایت',{exact:true}).selectOption('reymit');
  await form.getByLabel('متن پیام',{exact:true}).selectOption('contains');
  await form.getByLabel('عبارت مورد نظر',{exact:true}).fill('کیک');
  await form.getByLabel('اولویت (بیشتر = زودتر)',{exact:true}).fill('20');
  await form.getByRole('button',{name:'ساخت قانون',exact:true}).click();
  const group=page.getByRole('group',{name:'قانون دقیق',exact:true});
  await group.waitFor();
  const rule=gif.list(id).find(r=>r.title==='قانون دقیق');
  assert.equal(rule.min_amount,250000);assert.equal(rule.max_amount,250000);assert.equal(rule.criteria.provider,'reymit');
  await page.getByLabel('منبع آزمون',{exact:true}).selectOption('reymit');
  await page.getByLabel('پیام آزمون',{exact:true}).fill('سلام کیک');
  await page.getByText('«قانون دقیق» انتخاب شد.',{exact:true}).waitFor();
  await page.getByLabel('مبلغ آزمون (تومان)',{exact:true}).fill('250001');
  await page.getByText('«قانون قدیمی» انتخاب شد.',{exact:true}).waitFor();
  assert.equal(gif.matchRule(id,{amount:250001,source:'reymit',message:'کیک'}).id,old.id);
  await page.reload();await group.waitFor();
  assert.equal(gif.get(id,rule.id).criteria.priority,20);
  assert.equal(source.source(id),token);
  assert.deepEqual(errors,[]);
  if(process.env.PATOGH_RULE_SCREENSHOT)await page.screenshot({path:process.env.PATOGH_RULE_SCREENSHOT,fullPage:false});
});

require("./admin-device-browser.cjs");
require("./announcements-browser.cjs");

test('dashboard header help opens above the sticky header, supports dismissal and leaves search usable on both viewports', {timeout:45000},async t=>{
  const app=express();
  app.use('/app',express.static('public/app'));
  app.use('/api',(req,res)=>{
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug:'fixture-guide'},account_connected:true,settings:{bot_mod_status:'verified'}});
    if(req.path==='/onboarding-tour/seen')return res.json({claimed:false});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  });
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  for(const width of [1440,390]){
    const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});page.setDefaultTimeout(7500);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.goto(origin+'/app/#/dashboard');
    const help=page.getByRole('button',{name:'راهنمای بخش داشبورد',exact:true});
    const dialog=page.getByRole('dialog',{name:'راهنمای داشبورد',exact:true});
    const x=dialog.getByRole('button',{name:'بستن راهنما',exact:true});
    const focusIs=async locator=>assert.equal(await locator.evaluate(el=>document.activeElement===el),true);
    await help.click();await dialog.waitFor();
    assert.equal(await dialog.evaluate(el=>el.matches(':modal')),true);
    await featureShot(page,'patogh-dashboard-help-'+width);
    assert.equal(await help.getAttribute('aria-expanded'),'true');
    const r=await dialog.boundingBox();
    assert.ok(r.height>150 && r.x>=0 && r.y>=0 && r.x+r.width<=width+.5 && r.y+r.height<=850+.5,JSON.stringify(r));
    await focusIs(x);
    await page.keyboard.press('Tab');
    assert.equal(await dialog.evaluate(el=>el.contains(document.activeElement)),true);
    // Inside click isn't backdrop dismissal; Escape closes and returns the
    // keyboard to the same trigger instead of leaving a stuck overlay.
    await dialog.locator('ol li').first().click();assert.equal(await dialog.isVisible(),true);
    await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await focusIs(help);
    assert.equal(await help.getAttribute('aria-expanded'),'false');
    await help.click();await x.click();await dialog.waitFor({state:'hidden'});await focusIs(help);
    await help.click();await dialog.waitFor();
    await page.mouse.click(2,2);await dialog.waitFor({state:'hidden'});await focusIs(help);
    // Ctrl+K works without leaving a second modal behind the top layer.
    await help.click();await page.keyboard.press('Control+k');
    await dialog.waitFor({state:'hidden'});
    const search=page.getByRole('dialog',{name:'جستجوی سریع پاتوق‌بات',exact:true});await search.waitFor();
    await page.waitForFunction(()=>document.activeElement?.matches('[role=dialog][aria-label="جستجوی سریع پاتوق‌بات"] input'));
    await page.keyboard.press('Escape');await search.waitFor({state:'hidden'});
    await page.getByRole('button',{name:'جستجوی سریع',exact:true}).click();await search.waitFor();
    await page.waitForFunction(()=>document.activeElement?.matches('[role=dialog][aria-label="جستجوی سریع پاتوق‌بات"] input'));
    await page.keyboard.press('Escape');await search.waitFor({state:'hidden'});
    // Navigating away closes the native modal even if the route changes from
    // an external history event, then the next page opens its own guide.
    await help.click();await page.evaluate(()=>location.hash='#/commands');await dialog.waitFor({state:'hidden'});
    const commands=page.getByRole('button',{name:'راهنمای بخش دستورات چت',exact:true});await commands.click();
    await page.getByRole('dialog',{name:'راهنمای دستورات چت',exact:true}).waitFor();
    await page.getByRole('button',{name:'شروع تور آشنایی از اول',exact:true}).click();
    const tour=page.getByRole('dialog',{name:'تور آشنایی پاتوق‌بات',exact:true});await tour.waitFor();
    await page.waitForURL(/#\/cockpit/);await tour.getByRole('button',{name:'رد کردن تور'}).click();await tour.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.deepEqual(errors,[]);await page.close();
  }
});

test('official KICK wordmark renders without squashing in login and social stats across themes and viewport sizes', {timeout:60000}, async t=>{
  const app=express();
  app.use(express.static('public'));
  app.use('/api',(req,res)=>{
    if(req.path==='/me')return res.json(req.query.fixture || req.headers.cookie?.includes('pb_fixture=1')?{authenticated:true,channel:{slug:'fixture-brand'},account_connected:true,settings:{bot_mod_status:'verified'}}:{authenticated:false});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  });
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections()});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  for(const width of [1440,390]){
    const page=await browser.newPage({viewport:{width,height:850},reducedMotion:'reduce'});page.setDefaultTimeout(9000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    const assertLogo=async locator=>{
      await locator.waitFor();
      await locator.evaluate(img=>img.decode());
      const geometry=await locator.evaluate(img=>({width:img.getBoundingClientRect().width,height:img.getBoundingClientRect().height,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,bg:getComputedStyle(img.parentElement).backgroundColor}));
      assert.equal(geometry.width,48);assert.equal(geometry.height,16);
      assert.equal(geometry.naturalWidth/geometry.naturalHeight,3);
      assert.equal(geometry.bg,'rgb(11, 14, 15)');
    };
    await page.goto(origin+'/app/#/login');
    const login=page.getByRole('img',{name:'Kick',exact:true});
    await assertLogo(login);
    await featureShot(page,'patogh-kick-logo-login-'+width);
    for(const light of [true,false]){
      await page.evaluate(v=>document.documentElement.classList.toggle('dark',!v),light);
      await assertLogo(login);
    }
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.context().addCookies([{name:'pb_fixture',value:'1',url:origin}]);
    await page.goto(origin+'/app/#/dashboard');
    await page.reload();
    await page.getByRole('tab',{name:/شبکه‌های اجتماعی/}).click();
    const social=page.locator('.network-logo[data-network=kick] img');
    await social.scrollIntoViewIfNeeded();await assertLogo(social);
    assert.equal(await social.getAttribute('alt'),'Kick');
    await featureShot(page,'patogh-kick-logo-dashboard-'+width);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    assert.deepEqual(errors,[]);await page.close();
  }
});
