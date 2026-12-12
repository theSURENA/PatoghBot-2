// Fix batch 2026-12-11 (items A–E): bot-account connection is owner-only,
// monitor dock title/category/refresh/donation surge, no Google-hosted
// links, dashboard wiring (me identity, followers, banners), real social
// stats. Neutral fixtures only.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-fixbatch-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.ADMIN_KEY = 'fixbatch-admin-key';

// Social-stats fetchers hit public pages; stub them so tests never touch
// the network. Instagram answers without a follower count (unavailable).
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('http://127.0.0.1:')) return realFetch(url, opts);
  if (u.startsWith('https://t.me/')) {
    return { ok: true, status: 200, text: async () => '<div class="tgme_page_extra">12 345 subscribers</div>' };
  }
  if (u.startsWith('https://www.youtube.com/')) {
    return { ok: true, status: 200, text: async () => '{"subscriberCountText":{"simpleText":"98.7K subscribers"}}' };
  }
  if (u.startsWith('https://www.instagram.com/') || u.startsWith('https://x.com/')) {
    return { ok: true, status: 200, text: async () => '<html><head><title>profile</title></head></html>' };
  }
  return { ok: false, status: 404, text: async () => '', json: async () => ({}) };
};

const express = require('express');
const db = require('./db');
const session = require('./session');
const channels = require('./channels');
const kick = require('./kick');
const stream = require('./stream');
const monitor = require('./monitor');
const telegram = require('./telegram');
const routes = require('./routes');
const adminRoutes = require('./admin-routes');

const now = Date.now();
const OWNER = 8101;
const PARTNER = 8202;
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at, avatar_url) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(OWNER, 'ownerchan', 'ownerchan', 'tok-owner', now + 3600e3, now, 'https://files.kick.com/avatar-owner.png');
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(PARTNER, 'partnerchan', 'partnerchan', 'tok-partner', now + 3600e3, now);
db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, added_at) VALUES (?, ?, ?, ?)')
  .run(PARTNER, OWNER, 'ownerchan', now);
channels.updateSettings(OWNER, {
  social: { telegram: 'ownerchan_tg', youtube: 'ownerchan_yt', instagram: 'ownerchan_ig', x: 'ownerchan_x' },
});

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.use('/auth', routes.auth);
app.use('/api', routes.api);
app.use('/admin', adminRoutes);

const server = http.createServer(app);
let base = '';
test.before(() => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
}));
test.after(() => new Promise((resolve) => server.close(resolve)));

const ownerCookie = () => `pb_session=${session.createSession(OWNER, 'owner', null)}`;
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

// ---- Item A: bot account is owner/admin-only ----

test('admin can start bot-connect; streamer session and anonymous cannot', async () => {
  const anon = await reqJson('POST', '/admin/api/bot-connect/start', {});
  assert.equal(anon.status, 403);

  const streamer = await reqJson('POST', '/admin/api/bot-connect/start', {}, ownerCookie());
  assert.equal(streamer.status, 403, 'a streamer session is not admin auth');

  const login = await reqJson('POST', '/admin/api/login', { admin_key: 'fixbatch-admin-key' });
  assert.equal(login.status, 200);
  const started = await reqJson('POST', '/admin/api/bot-connect/start', { scope: 'moderation' }, null, {
    Authorization: `Bearer ${login.json.token}`,
  });
  assert.equal(started.status, 200);
  assert.match(started.json.url, /^\/auth\/kick\/start\?role=bot&ticket=[A-Za-z0-9_-]{43}$/);
});

test('streamer pages carry no connect-bot step; calm preparing note exists', () => {
  const connections = fs.readFileSync(path.join(__dirname, '..', 'public', 'connections.html'), 'utf8');
  const dashboard = fs.readFileSync(path.join(__dirname, '..', 'public', 'dashboard.html'), 'utf8');
  assert.equal(connections.includes('role=bot'), false);
  assert.equal(dashboard.includes('role=bot'), false);
  const login = fs.readFileSync(path.join(__dirname, '..', 'public', 'login.html'), 'utf8');
  assert.equal(login.includes('role=bot'), false);
  assert.match(connections, /id="botReadyNote"[^>]*hidden/);
  assert.match(connections, /ربات در حال آماده‌سازی است/);
});

test('/api/me exposes bot_connected only, never the bot account object', async () => {
  const me = await reqJson('GET', '/api/me', undefined, ownerCookie());
  assert.equal(me.status, 200);
  assert.equal(typeof me.json.bot_connected, 'boolean');
  assert.equal('bot' in me.json, false);
  assert.equal('moderation_delete_ready' in me.json, false);
});

// ---- Item D: identity, followers, switch ----

test('/api/me?optional=1: guest is unauthenticated, owner gets identity fields', async () => {
  const guest = await reqJson('GET', '/api/me?optional=1');
  assert.equal(guest.status, 200);
  assert.equal(guest.json.authenticated, false);

  const me = await reqJson('GET', '/api/me?optional=1', undefined, ownerCookie());
  assert.equal(me.status, 200);
  assert.equal(me.json.authenticated, true);
  assert.equal(me.json.role, 'owner');
  assert.equal(me.json.own_channel.slug, 'ownerchan');
  assert.equal(me.json.avatar_url, 'https://files.kick.com/avatar-owner.png');
  assert.deepEqual(me.json.moderator_channels.map((c) => c.slug), ['partnerchan']);
});

test('dashboard followers: null before first fetch, real count after', async () => {
  const before = await reqJson('GET', '/api/dashboard', undefined, ownerCookie());
  assert.equal(before.status, 200);
  assert.equal(before.json.counters.followers_count, null, 'never fetched must not render as 0');

  db.prepare('UPDATE channels SET followers_count = ?, followers_updated_at = ? WHERE id = ?')
    .run(1540, Date.now(), OWNER);
  const after = await reqJson('GET', '/api/dashboard', undefined, ownerCookie());
  assert.equal(after.json.counters.followers_count, 1540);
});

test('moderator switch: own channel, moderated channel, forbidden channel', async () => {
  const toPartner = await reqJson('POST', '/api/moderator/switch', { slug: 'partnerchan' }, ownerCookie());
  assert.equal(toPartner.status, 200);
  assert.equal(toPartner.json.role, 'moderator');
  const partnerCookie = `pb_session=${/pb_session=([^;]+)/.exec(toPartner.headers.get('set-cookie'))[1]}`;

  const cockpit = await reqJson('GET', '/api/cockpit', undefined, partnerCookie);
  assert.equal(cockpit.status, 200);
  assert.equal(cockpit.json.role, 'moderator');
  assert.equal(cockpit.json.channel.slug, 'partnerchan');
  assert.equal(cockpit.json.own_channel.slug, 'ownerchan');
  assert.equal(typeof cockpit.json.bot_connected, 'boolean');
  assert.ok('bot_mod_status' in cockpit.json);

  const back = await reqJson('POST', '/api/moderator/switch', { slug: 'ownerchan' }, partnerCookie);
  assert.equal(back.status, 200);
  assert.equal(back.json.role, 'owner');

  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
    .run(8303, 'strangerchan', 'strangerchan', now);
  const forbidden = await reqJson('POST', '/api/moderator/switch', { slug: 'strangerchan' }, ownerCookie());
  assert.equal(forbidden.status, 403);

  const list = await reqJson('GET', '/api/moderator/channels', undefined, ownerCookie());
  assert.equal(list.status, 200);
  assert.equal(list.json.own_channel.slug, 'ownerchan');
  assert.deepEqual(list.json.items.map((c) => c.slug), ['partnerchan']);
});

test('chat status exposes bot_connected only about the bot account', async () => {
  const cs = await reqJson('GET', '/api/chat/status', undefined, ownerCookie());
  assert.equal(cs.status, 200);
  assert.equal(typeof cs.json.bot_connected, 'boolean');
  assert.equal('bot_username' in cs.json, false);
});

// ---- Item E: social stats ----

test('/api/social/stats: real Telegram/YouTube, honest unavailable Instagram/X', async () => {
  const res = await reqJson('GET', '/api/social/stats', undefined, ownerCookie());
  assert.equal(res.status, 200);
  const byId = Object.fromEntries(res.json.items.map((n) => [n.key, n]));
  assert.equal(byId.telegram.followers, 12345);
  assert.equal(byId.telegram.stats_available, true);
  assert.ok(byId.telegram.fetched_at > 0);
  assert.match(byId.youtube.stats_text, /98\.7K/);
  assert.equal(byId.youtube.stats_available, true);
  assert.equal(byId.instagram.stats_available, false);
  assert.equal(byId.instagram.followers, null, 'never a fabricated number');
  assert.equal(byId.x.stats_available, false);
  assert.equal(byId.x.followers, null);
});

// ---- Item C: no Google-hosted links ----

test('ai.studio env URLs are treated as unset for the Mini App', () => {
  const prevMini = process.env.TELEGRAM_MINI_APP_URL;
  const prevPublic = process.env.PUBLIC_URL;
  try {
    delete process.env.PUBLIC_URL;
    process.env.TELEGRAM_MINI_APP_URL = 'https://patoghbot.ai.studio/cockpit-tg.html';
    const url = telegram.miniAppUrl();
    assert.equal(url.includes('ai.studio'), false);
  } finally {
    if (prevMini === undefined) delete process.env.TELEGRAM_MINI_APP_URL; else process.env.TELEGRAM_MINI_APP_URL = prevMini;
    if (prevPublic === undefined) delete process.env.PUBLIC_URL; else process.env.PUBLIC_URL = prevPublic;
  }
});

// ---- Item B: monitor dock ----

test('monitor title/category go through the streamer token path', async () => {
  const calls = [];
  const prevApi = kick.api;
  kick.api = async (p, opts) => { calls.push({ p, opts }); return { data: [] }; };
  try {
    const title = await stream.setTitle(OWNER, '  عنوان تازه  ');
    assert.equal(title, 'عنوان تازه');
    assert.deepEqual(calls[0].opts.body, { stream_title: 'عنوان تازه' });
    assert.equal(calls[0].opts.channelId, OWNER);
    await stream.setCategory(OWNER, 15, 'Just Chatting', null);
    assert.deepEqual(calls[1].opts.body, { category_id: 15 });
    await assert.rejects(() => stream.setTitle(OWNER, '   '), /عنوان خالی/);
    await assert.rejects(() => stream.setCategory(OWNER, 0, '', null), /نامعتبر/);
  } finally {
    kick.api = prevApi;
  }
});

test('monitor dock UI: refresh, title edit, category picker, donation surge', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'monitor.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'monitor.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'app.css'), 'utf8');
  for (const id of ['monRefresh', 'monTitleEdit', 'monTitleInput', 'monCatEdit', 'monCatSearch', 'monCatSave']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(js, /\/api\/monitor\/title/);
  assert.match(js, /\/api\/monitor\/category/);
  assert.match(js, /\/api\/monitor\/categories/);
  assert.match(js, /donation-surge/);
  assert.match(css, /\.monitor-head\.donation-surge/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(html, /app\.css\?v=26/);
  assert.match(html, /monitor\.js\?v=11/);
});

test('monitor token gate: channelIdOfToken rejects bad tokens', () => {
  assert.equal(monitor.channelIdOfToken('x'.repeat(43)), null);
  const token = monitor.rotate(OWNER);
  assert.equal(monitor.channelIdOfToken(token), OWNER);
});
