// Fix batch 7 items 4+5 — !so shoutout, pricing page, plan countdown and
// the verified-streamer free Pro month. All slugs/names are fictional.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-so-pricing-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.ADMIN_KEY = 'fictional-admin-key-for-tests';
process.env.PATOGH_DIRECTORY_SYNC = 'off';

const chatCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  chatCalls.push({ url: String(url), auth: opts.headers?.Authorization, body: opts.body ? JSON.parse(opts.body) : null });
  return { ok: true, status: 200, json: async () => ({ data: { message_id: `so-${chatCalls.length}` } }) };
};

const express = require('express');
const db = require('./db');
const bot = require('./bot');
const session = require('./session');
const routes = require('./routes');
const adminRoutes = require('./admin-routes');
const plans = require('./plans');

const now = Date.now();
const DAY = 86400e3;

function seedChannel(id, slug, { plan = 'free', expires = null, claimed = null, settings = null } = {}) {
  db.prepare(`INSERT INTO channels (id, slug, username, plan, plan_expires_at, pro_claimed_at, settings, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, slug, slug, plan, expires, claimed, settings ? JSON.stringify(settings) : '{}', now);
}
function seedDirectory(slug, { live = 0, viewers = null, category = null, title = null, kick = true, display = null } = {}) {
  db.prepare(`INSERT INTO directory_streamers
    (slug, display_name, kick_url, first_seen, last_seen_live, last_viewers, last_category, last_title, is_live, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(slug, display || slug, kick ? `https://kick.com/${slug}` : null, now, live ? now : now - DAY, viewers, category, title, live, now);
}

db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(99001, 'PATOGHbot', 'bot-token', now + 3600e3, now);

// Shoutout channels (one per successful shoutout: 30s per-channel limit).
for (const [id, slug] of [[7010, 'fic_chan_a'], [7011, 'fic_chan_b'], [7012, 'fic_chan_c'], [7013, 'fic_chan_d']]) {
  seedChannel(id, slug);
}
seedChannel(7014, 'fic_chan_off', { settings: { builtin_overrides: { shoutout: { enabled: false } } } });
seedDirectory('fic_live_streamer', { live: 1, viewers: 123, category: 'Just Chatting', title: 'Fictional live title', display: 'FicLive' });
seedDirectory('fic_offline_streamer', { live: 0, category: 'Valorant', title: 'Fictional last title', display: 'FicOffline' });

// Plan channels.
seedChannel(7001, 'fic_verified_owner'); // directory + streamed -> eligible
seedDirectory('fic_verified_owner');
db.prepare('INSERT INTO stream_sessions (channel_id, started_at, ended_at, peak_viewers) VALUES (?, ?, ?, ?)')
  .run(7001, now - DAY, now - DAY + 3600e3, 10);
seedChannel(7002, 'fic_unverified_owner'); // not in directory
db.prepare('INSERT INTO stream_sessions (channel_id, started_at, ended_at, peak_viewers) VALUES (?, ?, ?, ?)')
  .run(7002, now - DAY, now - DAY + 3600e3, 5);
seedChannel(7003, 'fic_nostream_owner'); // directory, never streamed
seedDirectory('fic_nostream_owner');
seedChannel(7004, 'fic_claimed_owner', { plan: 'pro', expires: now + 10 * DAY, claimed: now - 20 * DAY });
seedDirectory('fic_claimed_owner');
db.prepare('INSERT INTO stream_sessions (channel_id, started_at, ended_at, peak_viewers) VALUES (?, ?, ?, ?)')
  .run(7004, now - DAY, now - DAY + 3600e3, 5);
seedChannel(7005, 'fic_expired_owner', { plan: 'pro', expires: now - DAY, claimed: now - 31 * DAY });
seedChannel(7006, 'fic_free_owner');
db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, added_at) VALUES (?, ?, ?, ?)')
  .run(7001, 7100, 'fic_mod', now);

const cookieOwner = session.createSession(7001, 'owner');
const cookieMod = session.createSession(7001, 'moderator', 7100);
const cookieUnverified = session.createSession(7002, 'owner');
const cookieNostream = session.createSession(7003, 'owner');
const cookieClaimed = session.createSession(7004, 'owner');
const cookieExpired = session.createSession(7005, 'owner');
const cookieFree = session.createSession(7006, 'owner');

const app = express();
app.use(express.json());
app.use('/api', routes.api);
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
        resolve({ status: res.statusCode, raw, json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const mod = { id: 7100, username: 'fic_mod', badges: [{ type: 'moderator' }] };
const viewer = { id: 7200, username: 'fic_viewer' };

// ---------- item 4: !so ----------

test('!so catalog entry is moderator-only, toggleable, with Persian alias', () => {
  const entry = bot.BUILTIN_CATALOG.find((b) => b.key === 'shoutout');
  assert.ok(entry, 'shoutout in catalog');
  assert.equal(entry.name, 'so');
  assert.equal(entry.role, 'moderator');
  assert.ok(entry.aliases.includes('شات‌اوت'));
  const listed = bot.builtinCatalogFor(7010).find((b) => b.key === 'shoutout');
  assert.equal(listed.enabled, true);
  const off = bot.builtinCatalogFor(7014).find((b) => b.key === 'shoutout');
  assert.equal(off.enabled, false, 'toggle off reflected in catalog');
});

test('!so by a mod shouts out a live directory streamer with link, viewers, category, title', async () => {
  chatCalls.length = 0;
  await bot.runCommand(7010, mod, '!so @fic_live_streamer');
  assert.equal(chatCalls.length, 1);
  assert.equal(chatCalls[0].auth, 'Bearer bot-token', 'reply only via PATOGHbot token');
  const text = chatCalls[0].body.content;
  assert.match(text, /FicLive/);
  assert.match(text, /kick\.com\/fic_live_streamer/);
  assert.match(text, /زنده/);
  assert.match(text, /123/);
  assert.match(text, /Just Chatting/);
  assert.match(text, /Fictional live title/);
  assert.match(text, /فالو/);
});

test('!so rate limit: second shoutout within 30s on the same channel is refused with wait time', async () => {
  chatCalls.length = 0;
  await bot.runCommand(7010, mod, '!so @fic_offline_streamer');
  assert.equal(chatCalls.length, 1);
  assert.match(chatCalls[0].body.content, /ثانیه دیگر/);
  assert.doesNotMatch(chatCalls[0].body.content, /kick\.com\/fic_offline_streamer/);
});

test('!شات‌اوت alias by the broadcaster shouts out an offline directory streamer', async () => {
  chatCalls.length = 0;
  await bot.runCommand(7011, { id: 7011, username: 'fic_chan_b' }, '!شات‌اوت @fic_offline_streamer');
  assert.equal(chatCalls.length, 1);
  const text = chatCalls[0].body.content;
  assert.match(text, /FicOffline/);
  assert.match(text, /kick\.com\/fic_offline_streamer/);
  assert.match(text, /Valorant/);
  assert.doesNotMatch(text, /همین حالا زنده/);
});

test('!so unknown-but-valid slug still gets a shoutout with the link', async () => {
  chatCalls.length = 0;
  await bot.runCommand(7012, mod, '!so @fic_unknown_guest');
  assert.equal(chatCalls.length, 1);
  assert.match(chatCalls[0].body.content, /kick\.com\/fic_unknown_guest/);
  assert.match(chatCalls[0].body.content, /فالو/);
});

test('!so invalid slug gets a short usage reply and does not consume the rate limit', async () => {
  chatCalls.length = 0;
  await bot.runCommand(7013, mod, '!so @x!');
  assert.equal(chatCalls.length, 1);
  assert.match(chatCalls[0].body.content, /!so @username/);
  await bot.runCommand(7013, mod, '!so');
  assert.equal(chatCalls.length, 2);
  assert.match(chatCalls[1].body.content, /!so @username/);
  await bot.runCommand(7013, mod, '!so @fic_unknown_guest');
  assert.equal(chatCalls.length, 3, 'valid shoutout right after invalid ones still works');
  assert.match(chatCalls[2].body.content, /kick\.com\/fic_unknown_guest/);
});

test('!so from a plain viewer is refused (no reply), even with a role override to all', async () => {
  chatCalls.length = 0;
  await bot.runCommand(7010, viewer, '!so @fic_live_streamer');
  assert.equal(chatCalls.length, 0);
  // Owner mistakenly opens the command to everyone in the dashboard: the
  // handler still enforces mods+broadcaster only.
  seedChannel(7015, 'fic_chan_open', { settings: { builtin_overrides: { shoutout: { enabled: true, required_role: 'all' } } } });
  await bot.runCommand(7015, viewer, '!so @fic_live_streamer');
  assert.equal(chatCalls.length, 0);
});

test('!so toggle off silences the command for mods too', async () => {
  chatCalls.length = 0;
  await bot.runCommand(7014, mod, '!so @fic_live_streamer');
  assert.equal(chatCalls.length, 0);
});

// ---------- item 5: plan state / claim ----------

test('planStateOf: free has no expiry, expired pro is effectively free with 0 days', () => {
  const free = plans.planStateOf(db.prepare('SELECT * FROM channels WHERE id = 7006').get(), now);
  assert.equal(free.effective_plan, 'free');
  assert.equal(free.expires_at, null);
  assert.equal(free.days_remaining, null);
  const expired = plans.planStateOf(db.prepare('SELECT * FROM channels WHERE id = 7005').get(), now);
  assert.equal(expired.plan, 'pro');
  assert.equal(expired.expired, true);
  assert.equal(expired.effective_plan, 'free');
  assert.equal(expired.days_remaining, 0);
  const claimed = plans.planStateOf(db.prepare('SELECT * FROM channels WHERE id = 7004').get(), now);
  assert.equal(claimed.effective_plan, 'pro');
  assert.equal(claimed.days_remaining, 10);
  assert.equal(claimed.claim.reason, 'already_claimed');
});

test('claim eligibility: verified+streamed only', () => {
  const row = (id) => db.prepare('SELECT * FROM channels WHERE id = ?').get(id);
  assert.deepEqual(plans.claimEligibility(row(7001)), { eligible: true, reason: 'eligible' });
  assert.equal(plans.claimEligibility(row(7002)).reason, 'not_verified');
  assert.equal(plans.claimEligibility(row(7003)).reason, 'not_streamed');
  assert.equal(plans.claimEligibility(row(7004)).reason, 'already_claimed');
});

test('/me exposes plan_state with countdown to the owner, null to moderators', async () => {
  const me = await httpCall('GET', '/api/me', { cookie: cookieClaimed });
  assert.equal(me.status, 200);
  assert.equal(me.json.plan.id, 'pro');
  assert.equal(me.json.plan_state.days_remaining, 10);
  assert.ok(me.json.plan_state.expires_at > now);
  const meMod = await httpCall('GET', '/api/me', { cookie: cookieMod });
  assert.equal(meMod.json.plan_state, null, 'billing state stays owner-only');
  const meExpired = await httpCall('GET', '/api/me', { cookie: cookieExpired });
  assert.equal(meExpired.json.plan.id, 'free', 'expired pro reports effective free plan');
  assert.equal(meExpired.json.plan_state.expired, true);
  const meFree = await httpCall('GET', '/api/me', { cookie: cookieFree });
  assert.equal(meFree.json.plan_state.days_remaining, null);
});

test('owner claims the free Pro month once; second claim and ineligible claims are refused', async () => {
  const modClaim = await httpCall('POST', '/api/plan/claim-pro', { cookie: cookieMod, body: {} });
  assert.equal(modClaim.status, 403, 'moderators cannot claim');

  const before = Date.now();
  const claim = await httpCall('POST', '/api/plan/claim-pro', { cookie: cookieOwner, body: {} });
  assert.equal(claim.status, 200, claim.raw);
  assert.equal(claim.json.plan_state.effective_plan, 'pro');
  assert.equal(claim.json.plan_state.days_remaining, 30);
  assert.ok(claim.json.plan_state.expires_at >= before + 30 * DAY - 5000);
  assert.ok(claim.json.plan_state.pro_claimed_at >= before);
  const auditRow = db.prepare("SELECT * FROM audit_log WHERE channel_id = 7001 AND action = 'pro_claim'").get();
  assert.ok(auditRow, 'claim is audit-logged in channel history');

  const again = await httpCall('POST', '/api/plan/claim-pro', { cookie: cookieOwner, body: {} });
  assert.equal(again.status, 409);
  assert.match(again.json.message, /قبلاً/);

  const unverified = await httpCall('POST', '/api/plan/claim-pro', { cookie: cookieUnverified, body: {} });
  assert.equal(unverified.status, 409);
  const nostream = await httpCall('POST', '/api/plan/claim-pro', { cookie: cookieNostream, body: {} });
  assert.equal(nostream.status, 409);
  const claimed = await httpCall('POST', '/api/plan/claim-pro', { cookie: cookieClaimed, body: {} });
  assert.equal(claimed.status, 409);
  const row = db.prepare('SELECT plan, pro_claimed_at FROM channels WHERE id = 7002').get();
  assert.equal(row.plan, 'free', 'refused claim changes nothing');
  assert.equal(row.pro_claimed_at, null);
});

test('admin can grant Pro for custom days, revoke to Free, and the streamers list shows expiry', async () => {
  const noAuth = await httpCall('PATCH', '/admin/api/streamers/7006/plan', { body: { plan: 'pro', days: 45 } });
  assert.equal(noAuth.status, 403, 'grant is behind requireAdmin');

  const login = await httpCall('POST', '/admin/api/login', { body: { admin_key: process.env.ADMIN_KEY } });
  assert.equal(login.status, 200);
  const auth = { Authorization: `Bearer ${login.json.token}` };

  const grant = await httpCall('PATCH', '/admin/api/streamers/7006/plan', { headers: auth, body: { plan: 'pro', days: 45 } });
  assert.equal(grant.status, 200, grant.raw);
  assert.equal(grant.json.plan_state.effective_plan, 'pro');
  assert.equal(grant.json.plan_state.days_remaining, 45);
  const auditRow = db.prepare("SELECT * FROM audit_log WHERE channel_id = 7006 AND action = 'plan_change'").get();
  assert.ok(auditRow, 'admin grant lands in channel history');

  const list = await httpCall('GET', '/admin/api/streamers?q=fic_free_owner', { headers: auth });
  assert.equal(list.status, 200);
  assert.equal(list.json.items[0].plan, 'pro');
  assert.ok(list.json.items[0].plan_expires_at > now);
  assert.equal(list.json.items[0].plan_state.days_remaining, 45);

  const badDays = await httpCall('PATCH', '/admin/api/streamers/7006/plan', { headers: auth, body: { plan: 'pro', days: 0 } });
  assert.equal(badDays.status, 400);

  const revoke = await httpCall('PATCH', '/admin/api/streamers/7006/plan', { headers: auth, body: { plan: 'free' } });
  assert.equal(revoke.status, 200);
  assert.equal(revoke.json.plan_state.effective_plan, 'free');
  assert.equal(revoke.json.plan_state.expires_at, null);
});

test('migration: pre-existing DB without plan columns gains them, rows preserved', () => {
  const oldDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-old-db-'));
  const oldPath = path.join(oldDir, 'old.db');
  const script = `
    const Database = require(${JSON.stringify(path.join(__dirname, '..', 'node_modules', 'better-sqlite3'))});
    const seed = new Database(${JSON.stringify(oldPath)});
    seed.exec("CREATE TABLE channels (id INTEGER PRIMARY KEY, slug TEXT NOT NULL, username TEXT NOT NULL, plan TEXT NOT NULL DEFAULT 'free', access_token TEXT, refresh_token TEXT, token_expires_at INTEGER, settings TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL)");
    seed.prepare("INSERT INTO channels (id, slug, username, plan, created_at) VALUES (42, 'fic_old_chan', 'fic_old_chan', 'pro', 1)").run();
    seed.close();
    process.env.DB_PATH = ${JSON.stringify(oldPath)};
    const db = require(${JSON.stringify(path.join(__dirname, 'db'))});
    const cols = db.prepare('PRAGMA table_info(channels)').all().map((c) => c.name);
    const row = db.prepare('SELECT slug, plan, plan_expires_at, pro_claimed_at FROM channels WHERE id = 42').get();
    console.log(JSON.stringify({ cols, row }));
  `;
  const out = execFileSync(process.execPath, ['-e', script], { encoding: 'utf8' });
  const { cols, row } = JSON.parse(out.trim().split('\n').pop());
  assert.ok(cols.includes('plan_expires_at'));
  assert.ok(cols.includes('pro_claimed_at'));
  assert.equal(row.slug, 'fic_old_chan');
  assert.equal(row.plan, 'pro');
  assert.equal(row.plan_expires_at, null);
  assert.equal(row.pro_claimed_at, null);
});

// ---------- item 5: pricing page ----------

test('pricing page: period toggle structure, no prices, free-month and smart teaser, CSP-safe', () => {
  const pub = path.join(__dirname, '..', 'public');
  const html = fs.readFileSync(path.join(pub, 'pricing.html'), 'utf8');
  for (const label of ['ماهانه', 'سه‌ماهه', 'یک‌ساله']) assert.ok(html.includes(label), label);
  assert.match(html, /تخفیف: به‌زودی/, 'discount badge structure only');
  assert.match(html, /قیمت: به‌زودی اعلام می‌شود/);
  assert.match(html, /یک ماه پرو رایگان/);
  assert.match(html, /پاتوق باهوش — به‌زودی/);
  assert.doesNotMatch(html, /[0-9۰-۹][0-9۰-۹,٬]*\s*تومان/, 'no invented prices anywhere');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)/, 'no inline scripts (CSP)');
  assert.doesNotMatch(html, /\sstyle=/, 'no inline styles (CSP)');
  assert.match(html, /app\.css\?v=19/);
  assert.match(html, /pricing\.js\?v=1/);
  assert.match(html, /support-chat\.js/, 'support widget like other public pages');
  // Linked from landing nav/footer and dashboard.
  const index = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
  assert.ok((index.match(/\/pricing\.html/g) || []).length >= 2, 'landing links to pricing page');
  const dash = fs.readFileSync(path.join(pub, 'dashboard.html'), 'utf8');
  assert.match(dash, /\/pricing\.html/);
  assert.match(dash, /dashboard\.js\?v=17/);
  assert.match(dash, /id="claimProBtn"/);
  const adminHtml = fs.readFileSync(path.join(__dirname, 'views', 'admin.html'), 'utf8');
  assert.match(adminHtml, /admin\.js\?v=7/);
  assert.match(adminHtml, /admin\.css\?v=6/);
});
