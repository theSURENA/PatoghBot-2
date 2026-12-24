// Fix batch 2 (2026-12-11): !باگ reports, moderator switch from owner
// session, admin view-as, channel change history, expanded moderator
// permissions. Neutral fixtures only.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-fixbatch2-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.ADMIN_KEY = 'fixbatch2-admin-key';

const realFetch = globalThis.fetch;
const kickCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('http://127.0.0.1:')) return realFetch(url, opts);
  kickCalls.push({ url: u, auth: opts.headers?.Authorization, body: opts.body ? JSON.parse(opts.body) : null });
  return { ok: true, status: 200, json: async () => ({ data: { message_id: `m-${kickCalls.length}` } }), text: async () => '{}' };
};

const express = require('express');
const db = require('./db');
const session = require('./session');
const bot = require('./bot');
const kick = require('./kick');
const stream = require('./stream');
const routes = require('./routes');
const adminRoutes = require('./admin-routes');

const now = Date.now();
const OWNER = 9101; // streamer A (also moderator of B)
const PARTNER = 9202; // streamer B
const MOD = 9303; // pure moderator of B, no own channel tokens
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(OWNER, 'alphachan', 'alphachan', 'tok-alpha', now + 3600e3, now);
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(PARTNER, 'betachan', 'betachan', 'tok-beta', now + 3600e3, now);
db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, added_at) VALUES (?, ?, ?, ?)')
  .run(PARTNER, OWNER, 'alphachan', now);
db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, access_token, token_expires_at, added_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(PARTNER, MOD, 'moduser', 'tok-mod', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(9900, 'PATOGHbot', 'bot-token', now + 3600e3, now);
db.prepare('INSERT INTO users (channel_id, kick_user_id, username, points, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?)')
  .run(PARTNER, 9404, 'viewerx', 50, now, now);
stream.setState(PARTNER, { is_live: true, started_at: now, title: 'Beta live', category_name: 'Game', viewers: 12 });

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.use('/auth', routes.auth);
app.use('/api', routes.api);
app.use('/api/tg', routes.tg);
app.use('/admin', adminRoutes);
app.use((err, req, res, next) => res.status(err.httpStatus || 500).json({ error: 'error', message: err.message }));

const server = http.createServer(app);
let base = '';
test.before(() => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
}));
test.after(() => new Promise((resolve) => server.close(resolve)));

const ownerCookie = () => `pb_session=${session.createSession(OWNER, 'owner', null)}`;
const modCookie = () => `pb_session=${session.createSession(PARTNER, 'moderator', MOD)}`;
async function reqJson(method, p, body, cookie, headers = {}) {
  const res = await fetch(`${base}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, headers: res.headers };
}
async function adminHeaders() {
  const login = await reqJson('POST', '/admin/api/login', { admin_key: 'fixbatch2-admin-key' });
  assert.equal(login.status, 200);
  return { Authorization: `Bearer ${login.json.token}` };
}

// ---- A: !باگ ----

test('!باگ stores report with chat context + stream state, acks, rate-limits', async () => {
  for (let i = 0; i < 3; i += 1) {
    db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`).run(`ctx-${i}`, PARTNER, 9404, 'viewerx', `پیام ${i}`, now + i);
  }
  db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run('ctx-bug', PARTNER, 9404, 'viewerx', '!باگ دستور کار نمی‌کند', now + 10);

  kickCalls.length = 0;
  await bot.runCommand(PARTNER, { id: 9404, username: 'viewerx' }, '!باگ دستور کار نمی‌کند');
  const row = db.prepare('SELECT * FROM bug_reports WHERE channel_id = ?').get(PARTNER);
  assert.ok(row, 'report stored');
  assert.equal(row.channel_slug, 'betachan');
  assert.equal(row.sender_username, 'viewerx');
  assert.equal(row.note, 'دستور کار نمی‌کند');
  assert.equal(row.status, 'open');
  const ctx = JSON.parse(row.context);
  assert.equal(ctx[ctx.length - 1].content, '!باگ دستور کار نمی‌کند');
  assert.ok(ctx.length >= 4);
  const st = JSON.parse(row.stream_state);
  assert.equal(st.is_live, true);
  assert.equal(st.title, 'Beta live');
  assert.equal(kickCalls.length, 1);
  assert.match(kickCalls[0].body.content, /ثبت شد، ممنون/);
  assert.equal(kickCalls[0].auth, 'Bearer ' + 'bot' + '-token', 'ack only from PATOGHbot token');

  await bot.runCommand(PARTNER, { id: 9404, username: 'viewerx' }, '!باگ دوباره');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bug_reports').get().n, 1, 'rate-limited');
  assert.match(kickCalls[1].body.content, /صبر کن/);

  const catalog = bot.builtinCatalogFor(PARTNER).find((b) => b.key === 'bug');
  assert.ok(catalog && catalog.name === 'باگ' && catalog.enabled);
});

test('admin bug-reports list + resolve; non-admin refused', async () => {
  const anon = await reqJson('GET', '/admin/api/bug-reports');
  assert.equal(anon.status, 403);
  const headers = await adminHeaders();
  const list = await reqJson('GET', '/admin/api/bug-reports?status=open', undefined, null, headers);
  assert.equal(list.status, 200);
  assert.equal(list.json.open_count, 1);
  assert.equal(list.json.items[0].channel_slug, 'betachan');
  assert.ok(Array.isArray(list.json.items[0].context));
  const id = list.json.items[0].id;
  const resolved = await reqJson('POST', `/admin/api/bug-reports/${id}/resolve`, {}, null, headers);
  assert.equal(resolved.status, 200);
  assert.equal(resolved.json.open_count, 0);
  const again = await reqJson('POST', `/admin/api/bug-reports/${id}/resolve`, {}, null, headers);
  assert.equal(again.status, 404);
});

// ---- B: moderator switch from owner session ----

test('owner session enters moderated channel via pick + switch, and back', async () => {
  const pick = await reqJson('POST', '/api/moderator/pick', { channel_id: PARTNER }, ownerCookie());
  assert.equal(pick.status, 200, JSON.stringify(pick.json));
  assert.equal(pick.json.role, 'moderator');
  const asMod = `pb_session=${/pb_session=([^;]+)/.exec(pick.headers.get('set-cookie'))[1]}`;

  const me = await reqJson('GET', '/api/me', undefined, asMod);
  assert.equal(me.json.role, 'moderator');
  assert.equal(me.json.channel.slug, 'betachan');
  assert.ok(me.json.settings && typeof me.json.settings === 'object', 'moderator gets settings');

  const back = await reqJson('POST', '/api/moderator/pick', { channel_id: OWNER }, asMod);
  assert.equal(back.status, 200);
  assert.equal(back.json.role, 'owner');

  const stranger = await reqJson('POST', '/api/moderator/pick', { channel_id: 9999 }, ownerCookie());
  assert.equal(stranger.status, 403);
});

test('moderatorToken falls back to own channel tokens for owner-as-mod', async () => {
  const token = await kick.moderatorToken(PARTNER, OWNER);
  assert.equal(token, 'tok-alpha', 'same Kick user, own tokens');
  const modToken = await kick.moderatorToken(PARTNER, MOD);
  assert.equal(modToken, 'tok-mod');
});

// ---- G: moderator permission matrix ----

test('moderator can do operational actions', async () => {
  const c = modCookie();
  const cases = [
    ['GET', '/api/dashboard'], ['GET', '/api/cockpit'], ['GET', '/api/reports'],
    ['GET', '/api/social/stats'], ['GET', '/api/donations'], ['GET', '/api/donations/settings'],
    ['GET', '/api/rewards'], ['GET', '/api/setup'], ['GET', '/api/overlay/token'],
    ['GET', '/api/history'], ['GET', '/api/settings/export'],
    ['POST', '/api/bot/toggle', { enabled: true }],
    ['POST', '/api/bot/mute', { muted: false }],
    ['PUT', '/api/settings', { greeting: 'درود به چت' }],
    ['PUT', '/api/commands/builtins/joke', { enabled: false }],
    ['PUT', '/api/commands/builtins/joke', { enabled: true }],
    ['POST', '/api/commands', { name: 'تستماد', response: 'پاسخ تست' }],
    ['POST', '/api/timers', { name: 'تایمر تست', message: 'پیام', interval_sec: 900 }],
    ['POST', '/api/rewards', { name: 'جایزه تست', cost_points: 10 }],
    ['POST', '/api/overlay/token', {}],
    ['PUT', '/api/donations/settings', { goal_title: 'هدف تست' }],
    ['POST', '/api/connection/verify', {}],
    ['POST', '/api/chat/chatroom', { chatroom_id: 123456 }],
  ];
  for (const [method, p, body] of cases) {
    const r = await reqJson(method, p, body, c);
    assert.equal(r.status, 200, `${method} ${p} -> ${r.status} ${JSON.stringify(r.json)}`);
  }
  const dash = await reqJson('GET', '/api/dashboard', undefined, c);
  assert.ok('donations_total' in dash.json.counters, 'moderator sees donation counters');
  assert.ok(dash.json.goal, 'moderator sees goal');
});

test('owner-only actions still 403 for moderator', async () => {
  const c = modCookie();
  const cases = [
    ['POST', '/api/points/adjust', { username: 'viewerx', delta: 5 }],
    ['GET', '/api/moderators'],
    ['POST', '/api/moderators', { username: 'someone' }],
    ['DELETE', '/api/moderators/9303'],
    ['PUT', '/api/donofa/key', { api_key: 'x' }],
    ['POST', '/api/donofa/key', { api_key: 'x' }],
    ['DELETE', '/api/donofa/key'],
    ['GET', '/api/monitor/token'],
    ['POST', '/api/monitor/token', {}],
    ['DELETE', '/api/monitor/token'],
    ['POST', '/api/telegram/link', {}],
    ['DELETE', '/api/telegram'],
    ['GET', '/api/mod-code'],
    ['POST', '/api/mod-code', {}],
    ['PUT', '/api/settings/import', { format: 'patoghbot-settings', version: 1, settings: {}, commands: [], timers: [] }],
  ];
  for (const [method, p, body] of cases) {
    const r = await reqJson(method, p, body, c);
    assert.equal(r.status, 403, `${method} ${p} -> ${r.status}`);
  }
});

// ---- D: history ----

test('history records moderator actions with actor + role; no secrets', async () => {
  const c = modCookie();
  await reqJson('POST', '/api/bot/toggle', { enabled: false }, c);
  await reqJson('POST', '/api/bot/toggle', { enabled: true }, c);
  const partnerOwner = 'pb_session=' + session.createSession(PARTNER, 'owner', null);
  const credit = await reqJson('POST','/api/points/adjust',{username:'viewerx',delta:5},partnerOwner);
  assert.equal(credit.status,200);
  assert.equal(credit.json.applied,5);
  const hist = await reqJson('GET', '/api/history', undefined, c);
  assert.equal(hist.status, 200);
  const toggle = hist.json.items.find((h) => h.action === 'bot_toggle');
  assert.ok(toggle, 'bot toggle in history');
  assert.equal(toggle.actor, 'moduser');
  assert.equal(toggle.actor_role, 'moderator');
  const pointsRow = hist.json.items.find((h) => h.action === 'points_adjust');
  assert.ok(pointsRow && /viewerx/.test(pointsRow.details));
  assert.equal(pointsRow.actor_role,'owner');
  const enter = hist.json.items.find((h) => h.action === 'enter_channel');
  assert.ok(enter, 'moderator entry recorded');
  assert.equal(JSON.stringify(hist.json).includes('tok-'), false, 'no tokens in history');
});

// ---- C: admin view-as ----

test('admin view-as: enter dashboard, change settings, exit restores own session', async () => {
  const headers = await adminHeaders();
  const own = ownerCookie();
  const enter = await reqJson('POST', `/admin/api/streamers/${PARTNER}/view-as`, { target: 'dashboard' }, own, headers);
  assert.equal(enter.status, 200);
  assert.equal(enter.json.redirect, '/dashboard.html');
  const setCookie = enter.headers.get('set-cookie');
  assert.match(setCookie, /pb_prev_session=/, 'own session stashed');
  const viewToken = /pb_session=([^;]+)/.exec(setCookie)[1];
  const prevToken = /pb_prev_session=([^;]+)/.exec(setCookie)[1];
  const viewCookie = `pb_session=${viewToken}; pb_prev_session=${prevToken}`;

  const me = await reqJson('GET', '/api/me', undefined, viewCookie);
  assert.equal(me.json.role, 'admin');
  assert.equal(me.json.view_as.slug, 'betachan');
  assert.equal(me.json.channel.slug, 'betachan');

  const cockpit = await reqJson('GET', '/api/cockpit', undefined, viewCookie);
  assert.equal(cockpit.status, 200);
  assert.equal(cockpit.json.view_as.slug, 'betachan');

  const change = await reqJson('POST', '/api/bot/toggle', { enabled: false }, viewCookie);
  assert.equal(change.status, 200, 'admin can change in view-as');
  await reqJson('POST', '/api/bot/toggle', { enabled: true }, viewCookie);

  const hist = await reqJson('GET', '/api/history', undefined, viewCookie);
  const enterRow = hist.json.items.find((h) => h.action === 'admin_view_enter');
  assert.ok(enterRow && enterRow.actor_role === 'admin');
  const changeRow = hist.json.items.find((h) => h.action === 'bot_toggle' && h.actor_role === 'admin');
  assert.ok(changeRow, 'admin change in channel history');

  const exit = await reqJson('POST', '/api/view-as/exit', {}, viewCookie);
  assert.equal(exit.status, 200);
  assert.equal(exit.json.redirect, '/admin');
  assert.match(exit.headers.get('set-cookie'), new RegExp(`pb_session=${prevToken}`), 'own session restored');

  const after = await reqJson('GET', '/api/me', undefined, `pb_session=${viewToken}`);
  assert.equal(after.status, 401, 'view-as session deleted on exit');
});

test('view-as requires admin auth', async () => {
  const r = await reqJson('POST', `/admin/api/streamers/${PARTNER}/view-as`, {}, ownerCookie());
  assert.equal(r.status, 403);
});

test('E: X syndication + IG sources parse real counts, failures stay unavailable', async () => {
  const social = require('./social-stats');
  const realFetch = global.fetch;
  try {
    social.clearCache();
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('syndication.twitter.com')) {
        const payload = { props: { pageProps: { timeline: { entries: [
          { content: { tweet: { user: { screen_name: 'someoneelse', followers_count: 5 } } } },
          { content: { tweet: { user: { screen_name: 'SampleHandle', followers_count: 12345 } } } },
        ] } } } };
        return { ok: true, text: async () => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(payload)}</script>` };
      }
      if (u.includes('web_profile_info')) {
        return { ok: true, json: async () => ({ data: { user: { edge_followed_by: { count: 6789 } } } }) };
      }
      return { ok: false, status: 429, text: async () => '', json: async () => null };
    };
    const x = await social.fetchOne('x', 'samplehandle');
    assert.equal(x.available, true);
    assert.equal(x.count, 12345);
    const ig = await social.fetchOne('instagram', 'sample.page');
    assert.equal(ig.available, true);
    assert.equal(ig.count, 6789);

    social.clearCache();
    global.fetch = async () => ({ ok: false, status: 429, text: async () => '', json: async () => null });
    const xDown = await social.fetchOne('x', 'samplehandle');
    assert.equal(xDown.available, false);
    assert.equal(xDown.count, null);
    const igDown = await social.fetchOne('instagram', 'sample.page');
    assert.equal(igDown.available, false);
  } finally {
    global.fetch = realFetch;
    social.clearCache();
  }
});
