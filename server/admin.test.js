const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-admin-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.ADMIN_KEY = 'super-secret-owner-key-9988';
process.env.KICK_CLIENT_ID = 'kick-client-1234';
process.env.KICK_CLIENT_SECRET = 'kick-secret-xyz987';
process.env.TELEGRAM_BOT_TOKEN = 'tg-secret-token-7766';
process.env.TELEGRAM_BOT_USERNAME = 'PatoghKickBot';

const express = require('express');
const db = require('./db');
const kick = require('./kick');
const session = require('./session');
const channels = require('./channels');
const liveData = require('./live-data');
const webhooks = require('./webhooks');
const telegram = require('./telegram');
const bot = require('./bot');
const routes = require('./routes');
const adminRoutes = require('./admin-routes');
const adminStore = require('./admin-store');
const { planOf } = require('./plans');

const A = 1001;
const B = 1002;
const now = Date.now();

db.prepare('INSERT INTO channels (id, slug, username, plan, access_token, refresh_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  .run(A, 'streamer_alpha', 'AlphaStream', 'free', 'raw-kick-access-alpha-secret', 'raw-kick-refresh-alpha', now + 3600e3, now);
db.prepare('INSERT INTO channels (id, slug, username, plan, access_token, refresh_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  .run(B, 'streamer_beta', 'BetaStream', 'free', 'raw-kick-access-beta-secret', 'raw-kick-refresh-beta', now + 3600e3, now);
db.prepare('INSERT INTO donofa_keys (channel_id, api_key, updated_at) VALUES (?, ?, ?)')
  .run(A, 'donofa-secret-api-key-alpha-4455', now);
db.prepare('INSERT INTO telegram_links (channel_id, chat_id, owner_tg_user_id, linked_at) VALUES (?, ?, ?, ?)')
  .run(A, '55110011', '55110011', now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(99001, 'PATOGHbot', 'bot-secret-token-99', now + 3600e3, now);
db.prepare('INSERT INTO live_state (channel_id, is_live, title, category_name, viewers, started_at, updated_at) VALUES (?, 1, ?, ?, 42, ?, ?)')
  .run(A, 'استریم آزمایشی آلفا', 'Just Chatting', now, now);

const cookieA = session.createSession(A, 'owner');
const cookieB = session.createSession(B, 'owner');

const chatReplies = [];
kick.api = async (pathname, opts = {}) => {
  if (pathname === '/public/v1/chat' && opts.method === 'POST') {
    chatReplies.push({ channelId: opts.channelId, content: opts.body?.content || '' });
    return { data: { message_id: `msg-${chatReplies.length}` } };
  }
  return { data: [] };
};
liveData.rateText = async () => 'دلار: ۹۰٬۰۰۰ تومان';

const app = express();
app.use((req, res, next) => {
  const p = req.path || '';
  let bucket = null;
  if (p.startsWith('/api/')) bucket = 'api';
  else if (p.startsWith('/admin/api/')) bucket = 'admin';
  if (!bucket) return next();
  res.on('finish', () => adminStore.recordApiMetric(bucket, res.statusCode >= 500));
  next();
});
app.use(express.json());
app.get('/api/help-faq', routes.publicHelpArticles);
app.post('/api/support/ask', routes.publicSupportAsk);
app.use('/api', routes.api);
require('./management-entry').mount(app);
app.use('/admin', adminRoutes);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});

const server = http.createServer(app);
test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function httpCall(method, pathname, { body, headers = {}, cookie = '' } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1',
      port: server.address().port,
      path: pathname,
      method,
      headers: {
        ...(cookie ? { Cookie: `pb_session=${encodeURIComponent(cookie)}` } : {}),
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...headers,
      },
    }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, raw, json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

let adminToken = '';

test('release inventory is authenticated and has no deployment mutation', async () => {
  assert.equal((await httpCall('GET','/admin/api/deployment')).status,403);
  const module=require('./admin-deployment');
  const original=module.read;
  module.read=module.createReader({fetcher:async()=>{throw new Error('offline fixture')},env:{},build:{index_sha:null,asset:null}});
  try {
    const status=await httpCall('GET','/admin/api/deployment',{headers:{'x-admin-key':process.env.ADMIN_KEY}});
    assert.equal(status.status,200);
    assert.equal(status.json.can_deploy,false);
    assert.equal(status.json.upstream.state,'unavailable');
    assert.equal(status.headers['cache-control'],'no-store');
    const mutate=await httpCall('POST','/admin/api/deployment',{headers:{'x-admin-key':process.env.ADMIN_KEY},body:{command:'anything'}});
    assert.equal(mutate.status,404);
  }finally{module.read=original;}
});

test('only the unlisted route serves the management gate, never a public alias', async () => {
  assert.equal((await httpCall('GET','/admin')).status,404);
  assert.equal((await httpCall('GET','/admin/api/entry')).status,403);
  const entry = await httpCall('GET','/admin/api/entry',{headers:{'x-admin-key':process.env.ADMIN_KEY}});
  assert.equal(entry.json.path,require('./management-entry').entryPath());
  const page = await httpCall('GET', entry.json.path);
  assert.equal(page.status, 200);
  assert.match(page.headers['x-robots-tag'] || '', /noindex/i);
  assert.match(page.raw, /data-management="true"/);
  assert.equal(page.headers['referrer-policy'],'no-referrer');
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'../public/app/index.html'),'utf8'),/data-management/);
  assert.ok(!page.raw.includes('AlphaStream'), 'HTML shell must never embed streamer data');
  assert.ok(!page.raw.includes('donofa-secret'), 'HTML shell must never leak secrets');

  const pubDir = path.join(__dirname, '..', 'public');
  const htmlFiles = fs.readdirSync(pubDir).filter((f) => f.endsWith('.html'));
  for (const f of htmlFiles) {
    const content = fs.readFileSync(path.join(pubDir, f), 'utf8');
    assert.ok(!content.includes('/admin'), `${f} must not link to /admin`);
  }
  const commonJs = fs.readFileSync(path.join(pubDir, 'js', 'common.js'), 'utf8');
  assert.ok(!commonJs.includes('/admin'), 'common.js must not reference /admin');
});

test('access without ADMIN_KEY or with wrong key or streamer cookie is rejected with 403 دسترسی نداری', async () => {
  const noAuth = await httpCall('GET', '/admin/api/overview');
  assert.equal(noAuth.status, 403);
  assert.equal(noAuth.json?.message, 'دسترسی نداری');

  const wrongLogin = await httpCall('POST', '/admin/api/login', { body: { admin_key: 'wrong-key-123' } });
  assert.equal(wrongLogin.status, 403);
  assert.equal(wrongLogin.json?.message, 'دسترسی نداری');

  const streamerAttempt = await httpCall('GET', '/admin/api/streamers', { cookie: cookieA });
  assert.equal(streamerAttempt.status, 403);
  assert.equal(streamerAttempt.json?.message, 'دسترسی نداری');

  const auditAfterFail = adminStore.listAudit({ page: 1, limit: 5 });
  assert.equal(auditAfterFail.items[0].action, 'login_failed');
});

test('valid ADMIN_KEY logs in, masks secrets, and writes audit log', async () => {
  const login = await httpCall('POST', '/admin/api/login', { body: { admin_key: process.env.ADMIN_KEY } });
  assert.equal(login.status, 200);
  assert.ok(login.json.token);
  adminToken = login.json.token;

  const authHeaders = { Authorization: `Bearer ${adminToken}` };
  const [ov, st, hl] = await Promise.all([
    httpCall('GET', '/admin/api/overview', { headers: authHeaders }),
    httpCall('GET', '/admin/api/streamers?q=alpha', { headers: authHeaders }),
    httpCall('GET', '/admin/api/health', { headers: authHeaders }),
  ]);

  assert.equal(ov.status, 200);
  assert.equal(ov.json.streamers.total, 2);
  assert.equal(ov.json.streamers.live_now, 1);

  assert.equal(st.status, 200);
  assert.equal(st.json.items.length, 1);
  assert.equal(st.json.items[0].donofa_hint, '••••4455');

  const serialized = JSON.stringify({ ov: ov.json, st: st.json, hl: hl.json });
  assert.ok(!serialized.includes('raw-kick-access-alpha-secret'));
  assert.ok(!serialized.includes('donofa-secret-api-key-alpha-4455'));
  assert.ok(!serialized.includes('kick-secret-xyz987'));
  assert.ok(!serialized.includes('tg-secret-token-7766'));
  assert.ok(!serialized.includes('bot-secret-token-99'));
  assert.ok(!serialized.includes(process.env.ADMIN_KEY));
});

test('changing one streamer plan affects ONLY that streamer', async () => {
  const authHeaders = { Authorization: `Bearer ${adminToken}` };
  const upd = await httpCall('PATCH', `/admin/api/streamers/${A}/plan`, {
    headers: authHeaders,
    body: { plan: 'pro' },
  });
  assert.equal(upd.status, 200);
  assert.equal(upd.json.plan, 'pro');

  const [meA, meB] = await Promise.all([
    httpCall('GET', '/api/me', { cookie: cookieA }),
    httpCall('GET', '/api/me', { cookie: cookieB }),
  ]);
  assert.equal(meA.json.channel.plan, 'pro');
  assert.equal(meA.json.quota.limit, 1000);
  assert.equal(meB.json.channel.plan, 'free');
  assert.equal(meB.json.quota.limit, 100);

  // Verify real quota limit enforcement: create 6 commands on Streamer A (succeeds on pro) vs Streamer B (blocked at 6th on free)
  for (let i = 1; i <= 6; i += 1) {
    const rA = await httpCall('POST', '/api/commands', { cookie: cookieA, body: { name: `acmd${i}`, response: `ok ${i}` } });
    assert.equal(rA.status, 200, `Streamer A pro plan should allow command #${i}`);
  }
  for (let i = 1; i <= 5; i += 1) {
    const rB = await httpCall('POST', '/api/commands', { cookie: cookieB, body: { name: `bcmd${i}`, response: `ok ${i}` } });
    assert.equal(rB.status, 200);
  }
  const rB6 = await httpCall('POST', '/api/commands', { cookie: cookieB, body: { name: 'bcmd6', response: 'blocked' } });
  assert.equal(rB6.status, 409, 'Streamer B remains on free plan (limit 5)');
});

test('per-streamer feature toggle only disables feature for that streamer', async t => {
  const authHeaders = { Authorization: `Bearer ${adminToken}` };
  const dis = await httpCall('PATCH', `/admin/api/streamers/${A}/feature`, {
    headers: authHeaders,
    body: { feature: 'song_queue', enabled: false },
  });
  assert.equal(dis.status, 200);

  const original=globalThis.fetch;
  t.after(()=>{globalThis.fetch=original});
  globalThis.fetch=(url,opts)=>String(url).startsWith('https://api.audius.co/') ? Promise.resolve({ok:true,json:async()=>({data:[{id:'offlineTest',title:'Local track',is_streamable:true,duration:90}]})}) : original(url,opts);
  const track = {query:'Local track'};
  const songA = await httpCall('POST', '/api/songs', { cookie: cookieA, body: track });
  assert.equal(songA.status, 403);

  const songB = await httpCall('POST', '/api/songs', { cookie: cookieB, body: track });
  assert.equal(songB.status, 200);

  await httpCall('PATCH', `/admin/api/streamers/${A}/feature`, {
    headers: authHeaders,
    body: { feature: 'song_queue', enabled: true },
  });
});

test('turning off a global feature flag disables it for ALL streamers, and turning back on restores it', async () => {
  const authHeaders = { Authorization: `Bearer ${adminToken}` };
  chatReplies.length = 0;

  // Give user 501 points on both channels so loyalty commands have data
  db.prepare('INSERT OR REPLACE INTO users (channel_id, kick_user_id, username, points, first_seen, last_seen) VALUES (?, ?, ?, 25, ?, ?)')
    .run(A, 501, 'viewer1', now, now);
  db.prepare('INSERT OR REPLACE INTO users (channel_id, kick_user_id, username, points, first_seen, last_seen) VALUES (?, ?, ?, 30, ?, ?)')
    .run(B, 501, 'viewer1', now, now);

  // Baseline: !سکه works on both A and B
  await bot.runCommand(A, { id: 501, username: 'viewer1', badges: [] }, '!سکه');
  await bot.runCommand(B, { id: 501, username: 'viewer1', badges: [] }, '!سکه');
  assert.equal(chatReplies.length, 2);

  // Disable loyalty globally
  const off = await httpCall('PATCH', '/admin/api/flags/loyalty', {
    headers: authHeaders,
    body: { enabled: false },
  });
  assert.equal(off.status, 200);

  chatReplies.length = 0;
  await bot.runCommand(A, { id: 501, username: 'viewer1', badges: [] }, '!سکه');
  await bot.runCommand(B, { id: 501, username: 'viewer1', badges: [] }, '!سکه');
  assert.equal(chatReplies.length, 0, 'Loyalty commands must not reply for ANY channel when global flag is OFF');

  // Also test onChat point earning is disabled globally when loyalty flag is OFF
  await webhooks.onChat(channels.getChannel(A), {
    message_id: 'chat-loyalty-off-1',
    sender: { user_id: 501, username: 'viewer1', identity: { badges: [] } },
    content: 'سلام چت',
    created_at: new Date().toISOString(),
  });
  const ptsA = db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(A, 501).points;
  assert.equal(ptsA, 25, 'Points must not increment while global loyalty flag is OFF');

  // Also test global song_queue OFF disables song endpoints for all streamers
  await httpCall('PATCH', '/admin/api/flags/song_queue', { headers: authHeaders, body: { enabled: false } });
  const songBBlocked = await httpCall('POST', '/api/songs', { cookie: cookieB, body: { title: 'Blocked Globally' } });
  assert.equal(songBBlocked.status, 403);
  await httpCall('PATCH', '/admin/api/flags/song_queue', { headers: authHeaders, body: { enabled: true } });

  // Restore loyalty globally -> works again for both streamers
  await httpCall('PATCH', '/admin/api/flags/loyalty', { headers: authHeaders, body: { enabled: true } });
  await bot.runCommand(A, { id: 501, username: 'viewer1', badges: [] }, '!سکه');
  await bot.runCommand(B, { id: 501, username: 'viewer1', badges: [] }, '!سکه');
  assert.equal(chatReplies.length, 2);
});

test('global commands work across all channels', async () => {
  const authHeaders = { Authorization: `Bearer ${adminToken}` };
  const created = await httpCall('POST', '/admin/api/commands', {
    headers: authHeaders,
    body: {
      name: 'قوانین',
      aliases: 'rules',
      cooldown_sec: 0,
      required_role: 'all',
      response: 'قوانین کانال {channel} برای @{user}: احترام بگذارید',
    },
  });
  assert.equal(created.status, 200);

  chatReplies.length = 0;
  await bot.runCommand(A, { id: 601, username: 'ali', badges: [] }, '!قوانین');
  await bot.runCommand(B, { id: 602, username: 'reza', badges: [] }, '!rules');
  assert.equal(chatReplies.length, 2);
  assert.match(chatReplies[0].content, /streamer_alpha/);
  assert.match(chatReplies[1].content, /streamer_beta/);
});

test('broadcast requires confirm and delivers to linked Telegram streamers', async () => {
  const authHeaders = { Authorization: `Bearer ${adminToken}` };
  const unconfirmed = await httpCall('POST', '/admin/api/broadcast', {
    headers: authHeaders,
    body: { message: 'سلام استریمرها', plan_filter: 'all', confirm: false },
  });
  assert.equal(unconfirmed.status, 400);

  const origFetch = global.fetch;
  const tgPayloads = [];
  global.fetch = async (url, init) => {
    if (String(url).includes('/sendMessage')) {
      tgPayloads.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
    }
    return origFetch(url, init);
  };
  try {
    const sent = await httpCall('POST', '/admin/api/broadcast', {
      headers: authHeaders,
      body: { message: 'به‌روزرسانی مهم PatoghBot', plan_filter: 'all', confirm: true },
    });
    assert.equal(sent.status, 200);
    assert.equal(sent.json.sent, 1);
    assert.equal(tgPayloads.length, 1);
    assert.equal(tgPayloads[0].chat_id, '55110011');
  } finally {
    global.fetch = origFetch;
  }
});

test('support FAQ matching, unanswered logging, and owner publish-to-FAQ', async () => {
  const authHeaders = { Authorization: `Bearer ${adminToken}` };
  const archived = adminStore.createHelpArticle({ title: 'دسترسی', content: 'بدون VPN', keywords: 'نسخه‌قدیمی' });
  assert.ok(!adminStore.listHelpArticles({ enabledOnly: true }).some(row => row.id === archived.id));
  assert.equal(adminStore.listHelpArticles().find(row => row.id === archived.id).content, archived.content);
  const hit = await httpCall('POST', '/api/support/ask', { body: { question: 'چطور اتاق کنترل را امتحان کنم؟' } });
  assert.equal(hit.status, 200);
  assert.equal(hit.json.answered, true);
  assert.match(hit.json.article.content, /نسخهٔ نمایشی/);

  const miss = await httpCall('POST', '/api/support/ask', { body: { question: 'چطور رنک کوکی ماینکرفت تنظیم کنم؟' } });
  assert.equal(miss.status, 200);
  assert.equal(miss.json.answered, false);
  assert.ok(miss.json.question_id > 0);

  const ans = await httpCall('POST', `/admin/api/support/questions/${miss.json.question_id}/answer`, {
    headers: authHeaders,
    body: {
      answer: 'برای تنظیم کوکی ماینکرفت از بخش دستورهای سفارشی استفاده کنید.',
      publish_to_faq: true,
    },
  });
  assert.equal(ans.status, 200);

  const hit2 = await httpCall('POST', '/api/support/ask', { body: { question: 'چطور رنک کوکی ماینکرفت تنظیم کنم؟' } });
  assert.equal(hit2.status, 200);
  assert.equal(hit2.json.answered, true);
});

test('plans config editing persists and audit log captures all actions', async () => {
  const authHeaders = { Authorization: `Bearer ${adminToken}` };
  const upd = await httpCall('PATCH', '/admin/api/plans/free', {
    headers: authHeaders,
    body: { botMessagesPerDay: 150, commands: 7, timers: 2 },
  });
  assert.equal(upd.status, 200);
  assert.equal(planOf('free').botMessagesPerDay, 150);
  assert.equal(planOf('free').commands, 7);

  const audit = await httpCall('GET', '/admin/api/audit?page=1&limit=20', { headers: authHeaders });
  assert.equal(audit.status, 200);
  const actions = audit.json.items.map((i) => i.action);
  assert.ok(actions.includes('login_success'));
  assert.ok(actions.includes('streamer_plan_change'));
  assert.ok(actions.includes('global_flag_toggle'));
  assert.ok(actions.includes('global_command_create'));
  assert.ok(actions.includes('plan_config_update'));
});

test('public help and announcements respect copy rules without editing stored rows', async () => {
  const { hasAccessClaim, publicCopy } = require('./public-copy');
  for (const phrase of ['V.P.N', 'فیلتر‌شکن', 'وی پی ان', 'بدون نیاز به تغییر IP', 'بدون پروکسی']) {
    assert.equal(hasAccessClaim(phrase), true);
  }
  assert.equal(publicCopy('تفکیک پیام‌ها'), 'تفکیک پیام‌ها');
  const old = adminStore.createHelpArticle({ title: 'ورود با Kick', content: 'در کیک', keywords: 'kIcK' });
  const entry = adminStore.listHelpArticles({ enabledOnly: true }).find(row => row.id === old.id);
  assert.doesNotMatch(JSON.stringify(entry), /kick|کیک/i);
  assert.equal(adminStore.listHelpArticles().find(row => row.id === old.id).title, old.title);
  const prior = adminStore.getSiteAnnouncement();
  for (const message of ['بدون VPN', 'ورود با Kick']) {
    const result = await httpCall('PUT', '/admin/api/site-announcement', {
      headers: { Authorization: `Bearer ${adminToken}` }, body: { title: 'اعلان', message, active: true },
    });
    assert.equal(result.status, 400);
  }
  assert.deepEqual(adminStore.getSiteAnnouncement(), prior);
});

test('verified directory addition is idempotent, keeps previous live evidence and gives only a guest badge', async t => {
  const kick = require('./kick');
  const directory = require('./streamer-directory');
  const headers = {'x-admin-key':process.env.ADMIN_KEY};
  const slug='fixture-'+crypto.randomUUID().slice(0,12);
  const route='/admin/api/directory';
  const add = body => httpCall('POST',route,{body,headers});
  assert.equal((await httpCall('POST',route,{body:{slug}})).status,403);
  assert.equal((await add({slug:'bad/path'})).status,400);
  const original=kick.publicApi;
  t.after(()=>{kick.publicApi=original});
  kick.publicApi=async()=>({data:[]});
  assert.equal((await add({slug})).status,404);
  kick.publicApi=async()=>{throw Error('unreachable')};
  assert.equal((await add({slug})).status,502);
  assert.equal(directory.guestInfo(slug),null);
  kick.publicApi=async(path,query)=>{
    assert.equal(path,'/public/v1/channels');
    assert.deepEqual(query,{slug});
    return {data:[{slug,broadcaster_user_id:Math.floor(Math.random()*1e6)+1}]};
  };
  assert.equal((await add({slug:'@'+slug.toUpperCase()})).json.item.verified,true);
  assert.equal(directory.guestFields(slug).guest_streamer,true);
  assert.equal(directory.guestFields(slug,{ownerSlug:slug}).guest_streamer,false);
  assert.equal(directory.guestFields(slug).guest_live,false);
  db.prepare('UPDATE directory_streamers SET is_live=1,last_viewers=58,manual_badge=1 WHERE slug=?').run(slug);
  assert.equal((await add({slug})).status,200);
  const rows=(await httpCall('GET',route+'?q='+slug,{headers})).json.items;
  assert.equal(rows.length,1);
  assert.equal(rows[0].viewers,58);
  assert.equal(rows[0].manual_badge,true);
  assert.equal(directory.guestFields(slug).guest_endorsed,true);
  assert.deepEqual(rows[0].sources,['manual']);
});

test('admin donation ledger filters by source and excludes donor text, message and external identifiers',async()=>{
  const slug='fixture-'+crypto.randomUUID().slice(0,12);
  const now=Date.now();
  const channel=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run(slug,slug,now).lastInsertRowid;
  for(const source of ['reymit','donofa']) {
    db.prepare('INSERT INTO donations(channel_id,external_id,donor,message,amount,created_at,source) VALUES(?,?,?,?,?,?,?)')
      .run(channel,crypto.randomUUID(),'نمونه','آزمایش',1234,now,source);
  }
  const path='/admin/api/donations?days=7&q='+slug;
  const headers={'x-admin-key':process.env.ADMIN_KEY};
  assert.equal((await httpCall('GET',path)).status,403);
  const ledger=(await httpCall('GET',path,{headers})).json;
  db.prepare('INSERT INTO donations(channel_id,external_id,donor,message,amount,created_at,source) VALUES(?,?,?,?,?,?,?)')
    .run(channel,crypto.randomUUID(),'نمونه','آزمایش',3333,now,'foreign');
  const foreign=(await httpCall('GET',path+'&source=foreign',{headers})).json;
  assert.equal(foreign.amount,3333);
  assert.equal(foreign.total,1);
  assert.equal(ledger.amount,2468);
  assert.equal(ledger.channels,1);
  assert.equal(ledger.total,2);
  assert.doesNotMatch(JSON.stringify(ledger),/external_id|donor|message/);
  assert.equal((await httpCall('GET',path+'&source=reymit',{headers})).json.amount,1234);
});
