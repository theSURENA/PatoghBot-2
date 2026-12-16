const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-tg-webapp-'));
const BOT_TOKEN = '123456:TEST-MINIAPP-TOKEN';
const MINI_APP_URL = 'https://patoghbot.example.com/cockpit-tg.html';
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.TELEGRAM_BOT_TOKEN = BOT_TOKEN;
process.env.TELEGRAM_MINI_APP_URL = MINI_APP_URL;

const realFetch = globalThis.fetch;
const tgApiCalls = [];
const kickApiCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('http://127.0.0.1')) {
    return realFetch(url, opts);
  }
  if (u.includes('api.telegram.org')) {
    tgApiCalls.push({ url: u, body: opts.body ? JSON.parse(opts.body) : null });
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { username: 'PatoghTestBot' } }) };
  }
  if (u.includes('api.kick.com/public/v1/channels') && opts.method === 'PATCH') {
    kickApiCalls.push({ url: u, body: JSON.parse(opts.body) });
    return { ok: true, status: 204, json: async () => ({}) };
  }
  if (u.includes('api.kick.com/public/v1/chat')) {
    return { ok: true, status: 200, json: async () => ({ data: { message_id: 'kick-msg-1' } }) };
  }
  return { ok: true, status: 200, json: async () => ({ data: [] }) };
};

const { WebSocket } = require('ws');
const db = require('./db');
const telegram = require('./telegram');
const telegramWebApp = require('./telegram-webapp');
const routes = require('./routes');
const session = require('./session');
const realtime = require('./realtime');

function signInitData(userObj, { authDate = Math.floor(Date.now() / 1000), botToken = BOT_TOKEN } = {}) {
  const params = new URLSearchParams();
  params.set('auth_date', String(authDate));
  params.set('query_id', 'AAHdF6IQAAAAAN0XohDhrOrc');
  params.set('user', JSON.stringify(userObj));
  const pairs = [];
  for (const [k, v] of params.entries()) pairs.push([k, v]);
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const check = pairs.map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secret).update(check).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(1111, 'streamerone', 'StreamerOne', 'kick-tok-1', now + 3600e3, now);
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(2222, 'streamertwo', 'StreamerTwo', 'kick-tok-2', now + 3600e3, now);
db.prepare('INSERT INTO donofa_keys (channel_id, api_key, updated_at) VALUES (?, ?, ?)').run(1111, 'donofa-secret-1', now);
db.prepare('INSERT INTO donation_settings (channel_id, goal_title, goal_target, updated_at) VALUES (?, ?, ?, ?)').run(1111, 'میکروفون', 1000000, now);
db.prepare("INSERT INTO donations (channel_id, external_id, donor, amount, created_at) VALUES (?, 'd-1', 'Sina', 250000, ?)").run(1111, now);
db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run('msg-111', 1111, 55, 'ViewerA', 'سلام استریمر', now);
db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, access_token, token_expires_at, added_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(1111, 7001, 'ModAli', 'mod-kick-tok', now + 3600e3, now);

// Link streamer one via private Telegram chat (tgUserId = 81001)
const ownerCode = telegram.createLinkCode(1111);
// Link streamer two via Telegram group (-100999888) while actor is 82002
const groupCode = telegram.createLinkCode(2222);
// Link moderator ModAli (kickUserId = 7001) for channel 1111 (tgUserId = 83003)
const modCode = telegram.createLinkCode(1111, { role: 'moderator', kickUserId: 7001 });

const app = express();
app.use(express.json());
app.use('/api/tg', routes.tg);
app.use((err, req, res, _next) => {
  res.status(err.httpStatus || 500).json({ error: err.code || 'err', message: err.message });
});

async function withServer(fn) {
  const srv = app.listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const { port } = srv.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    srv.close();
  }
}

test('verifyInitData validates HMAC-SHA256 signature and rejects tampered or stale auth_date', () => {
  const nowSec = Math.floor(Date.now() / 1000);
  const valid = signInitData({ id: 81001, first_name: 'Reza', username: 'reza' }, { authDate: nowSec - 10 });
  const ok = telegramWebApp.verifyInitData(valid, BOT_TOKEN, { nowSec });
  assert.equal(ok.ok, true);
  assert.equal(ok.tgUserId, '81001');

  // Tamper user id
  const tampered = valid.replace('81001', '81002');
  const badHash = telegramWebApp.verifyInitData(tampered, BOT_TOKEN, { nowSec });
  assert.equal(badHash.ok, false);
  assert.equal(badHash.error, 'invalid_init_data');

  // Expired auth_date (> 24h)
  const stale = signInitData({ id: 81001, first_name: 'Reza' }, { authDate: nowSec - 90000 });
  const badAge = telegramWebApp.verifyInitData(stale, BOT_TOKEN, { nowSec });
  assert.equal(badAge.ok, false);
  assert.equal(badAge.error, 'expired_init_data');

  // Future auth_date
  const future = signInitData({ id: 81001, first_name: 'Reza' }, { authDate: nowSec + 300 });
  const badFuture = telegramWebApp.verifyInitData(future, BOT_TOKEN, { nowSec });
  assert.equal(badFuture.ok, false);
});

test('Bot Menu Button and /start inline web_app button work in private chat and omit web_app in groups', async () => {
  tgApiCalls.length = 0;
  const menuOk = await telegram.configureMenuButton();
  assert.equal(menuOk, true);
  const menuCall = tgApiCalls.find((c) => c.url.includes('/setChatMenuButton'));
  assert.equal(menuCall.body.menu_button.type, 'web_app');
  assert.equal(menuCall.body.menu_button.text, 'اتاق کنترل');
  assert.equal(menuCall.body.menu_button.web_app.url, MINI_APP_URL);

  // Private /start bare greeting sends web_app button
  await telegram.handle(81001, '/start', { fromUserId: 81001, chatType: 'private' });
  assert.equal(tgApiCalls.at(-1).body.reply_markup.inline_keyboard[0][0].web_app.url, MINI_APP_URL);

  // Streamer 1 links in private chat
  await telegram.handle(81001, `/start ${ownerCode}`, { fromUserId: 81001, chatType: 'private' });
  assert.match(tgApiCalls.at(-1).body.text, /اتصال انجام شد/);
  assert.equal(tgApiCalls.at(-1).body.reply_markup.inline_keyboard[0][0].text, 'اتاق کنترل');

  // Streamer 2 links in group chat: owner_tg_user_id saved, no web_app markup sent to group
  await telegram.handle(-100999888, `/start@PatoghTestBot ${groupCode}`, { fromUserId: 82002, chatType: 'group' });
  assert.match(tgApiCalls.at(-1).body.text, /اتصال انجام شد/);
  assert.equal(tgApiCalls.at(-1).body.reply_markup, undefined);

  // Moderator links in private chat
  await telegram.handle(83003, `/start ${modCode}`, { fromUserId: 83003, chatType: 'private' });
  assert.match(tgApiCalls.at(-1).body.text, /مادریتور/);
});

test('Mini App API rejects browser cookies/missing initData, enforces isolation, and restricts moderators', async () => {
  await withServer(async (base) => {
    const ownerCookie = session.setCookie({ secure: false, get: () => '' }, session.createSession(1111, 'owner')).split(';')[0];

    // 1. Browser request with no initData (even with valid Kick owner cookie!) -> 401
    const noInitRes = await fetch(`${base}/api/tg/cockpit`, {
      headers: { Cookie: ownerCookie },
    });
    assert.equal(noInitRes.status, 401);
    const noInitBody = await noInitRes.json();
    assert.match(noInitBody.message, /فقط از داخل تلگرام/);
    assert.equal(noInitBody.channel, undefined);

    // 2. Unlinked Telegram user -> 403, zero channel data
    const strangerInit = signInitData({ id: 999999, first_name: 'Stranger' });
    const strangerRes = await fetch(`${base}/api/tg/cockpit`, {
      headers: { 'X-Telegram-Init-Data': strangerInit },
    });
    assert.equal(strangerRes.status, 403);
    const strangerBody = await strangerRes.json();
    assert.equal(strangerBody.channel, undefined);

    // 3. Linked Streamer 1 -> 200 with owner channel, donations, and title edit access
    const owner1Init = signInitData({ id: 81001, first_name: 'StreamerOne' });
    const owner1Res = await fetch(`${base}/api/tg/cockpit`, {
      headers: { 'X-Telegram-Init-Data': owner1Init },
    });
    assert.equal(owner1Res.status, 200);
    const owner1Data = await owner1Res.json();
    assert.equal(owner1Data.channel.id, 1111);
    assert.equal(owner1Data.permissions.is_owner, true);
    assert.equal(owner1Data.donations.length, 1);
    assert.equal(owner1Data.goal.target, 1000000);

    // Owner cannot hijack Streamer 2's channel via X-Channel-Id
    const hijackRes = await fetch(`${base}/api/tg/cockpit`, {
      headers: { 'X-Telegram-Init-Data': owner1Init, 'X-Channel-Id': '2222' },
    });
    assert.equal(hijackRes.status, 403);

    // Group-linked Streamer 2 opens their own channel via owner_tg_user_id
    const owner2Init = signInitData({ id: 82002, first_name: 'StreamerTwo' });
    const owner2Res = await fetch(`${base}/api/tg/cockpit`, {
      headers: { 'X-Telegram-Init-Data': owner2Init },
    });
    assert.equal(owner2Res.status, 200);
    assert.equal((await owner2Res.json()).channel.id, 2222);

    // Owner 1 changes title
    const titleOk = await fetch(`${base}/api/tg/stream/title`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': owner1Init },
      body: JSON.stringify({ title: 'استریم جدید تست' }),
    });
    assert.equal(titleOk.status, 200);

    // 4. Linked Moderator opens Channel 1111 with near-owner access
    const modInit = signInitData({ id: 83003, first_name: 'Ali' });
    const modRes = await fetch(`${base}/api/tg/cockpit`, {
      headers: { 'X-Telegram-Init-Data': modInit },
    });
    assert.equal(modRes.status, 200);
    const modData = await modRes.json();
    assert.equal(modData.channel.id, 1111);
    assert.equal(modData.role, 'moderator');
    assert.equal(modData.permissions.is_owner, false);
    assert.equal(modData.permissions.can_edit_title, true);
    assert.equal(modData.donations.length, 1);
    assert.equal(modData.goal.target, 1000000);

    const toggle = body => fetch(`${base}/api/tg/quick-settings`, {
      method: 'POST', headers: { 'X-Telegram-Init-Data': modInit, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal((await toggle({ welcomeEnabled: false, botEnabled: false })).status, 400);
    assert.equal((await toggle({ welcomeEnabled: false })).status, 200);
    const reloaded = await fetch(`${base}/api/tg/cockpit`, { headers: { 'X-Telegram-Init-Data': owner1Init } });
    const quick = (await reloaded.json()).quick_settings;
    assert.deepEqual(quick, { ...modData.quick_settings, welcomeEnabled: false });
    assert.equal((await toggle({ welcomeEnabled: modData.quick_settings.welcomeEnabled })).status, 200);

    // Moderator can pin a message
    const pinOk = await fetch(`${base}/api/tg/chat/msg-111/pin`, {
      method: 'POST',
      headers: { 'X-Telegram-Init-Data': modInit },
    });
    assert.equal(pinOk.status, 200);

    // Moderator CAN edit title, category, mute, and sync Donofa (item G)
    for (const [method, endpoint, payload] of [
      ['POST', '/api/tg/stream/title', { title: 'عنوان از مادریتور' }],
      ['POST', '/api/tg/stream/category', { category_id: 1, name: 'Just Chatting' }],
      ['POST', '/api/tg/bot/mute', { muted: true }],
      ['POST', '/api/tg/bot/mute', { muted: false }],
    ]) {
      const allowed = await fetch(`${base}${endpoint}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': modInit },
        body: JSON.stringify(payload),
      });
      assert.equal(allowed.status, 200, `${endpoint} must work for moderator`);
    }
    const syncRes = await fetch(`${base}/api/tg/donofa/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': modInit },
      body: JSON.stringify({}),
    });
    assert.notEqual(syncRes.status, 403, 'donofa sync must not be owner-gated for moderator');
  });
});

test('/ws-tg enforces initData auth; moderators receive realtime events too', async () => {
  const srv = app.listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  realtime.attach(srv);
  const { port } = srv.address();
  const wsUrl = `ws://127.0.0.1:${port}/ws-tg`;

  try {
    // 1. Rejects missing tg-auth protocol
    await assert.rejects(
      () => new Promise((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        ws.once('open', () => { ws.close(); resolve('opened'); });
        ws.once('error', reject);
        ws.once('unexpected-response', (_req, res) => reject(new Error(`status_${res.statusCode}`)));
      }),
      /status_401|Unexpected server response: 401/,
    );

    const ownerInit = signInitData({ id: 81001, first_name: 'StreamerOne' });
    const modInit = signInitData({ id: 83003, first_name: 'Ali' });
    const enc = (s) => Buffer.from(s, 'utf8').toString('base64url');

    const ownerEvents = [];
    const modEvents = [];

    const openSocket = (init, events) => new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl, [`tg-auth.${enc(init)}`]);
      ws.on('message', (buf) => events.push(JSON.parse(String(buf))));
      ws.once('open', () => resolve(ws));
      ws.once('error', reject);
    });

    const wsOwner = await openSocket(ownerInit, ownerEvents);
    const wsMod = await openSocket(modInit, modEvents);

    realtime.publish(1111, 'donation', { donor: 'Sina', amount: 100000 });
    realtime.publish(1111, 'goal', { current: 350000, target: 1000000 });
    realtime.publish(1111, 'chat', { id: 'm-ws-1', username: 'Viewer', content: 'سلام' });

    await new Promise((r) => setTimeout(r, 60));

    assert.deepEqual(ownerEvents.map((e) => e.type), ['donation', 'goal', 'chat']);
    assert.deepEqual(modEvents.map((e) => e.type), ['donation', 'goal', 'chat']);

    wsOwner.close();
    wsMod.close();
  } finally {
    srv.close();
  }
});

test('cockpit-tg.html is unlisted across public pages and has noindex + no Kick login form', () => {
  const pubDir = path.join(__dirname, '..', 'public');
  const walk = (dirPath) => {
    const out = [];
    for (const ent of fs.readdirSync(dirPath, { withFileTypes: true })) {
      const full = path.join(dirPath, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else if (/\.(html|js|json|xml|txt)$/i.test(ent.name)) out.push(full);
    }
    return out;
  };
  for (const f of walk(pubDir)) {
    const rel = path.relative(pubDir, f).replace(/\\/g, '/');
    if (rel === 'cockpit-tg.html' || rel === 'js/cockpit-tg.js') continue;
    // Batch 24: the SPA bundle contains the route string for page
    // detection (mini-app now served at the same URL) — not a public link.
    if (rel.startsWith('app/')) continue;
    const text = fs.readFileSync(f, 'utf8');
    assert.equal(text.includes('cockpit-tg'), false, `${rel} must NOT link or reference cockpit-tg`);
  }
  const html = fs.readFileSync(path.join(pubDir, 'cockpit-tg.html'), 'utf8');
  assert.match(html, /<meta[^>]+name="robots"[^>]+noindex/i);
  assert.equal(html.includes('/auth/kick'), false);
  assert.equal(html.includes('demo='), false);
});
