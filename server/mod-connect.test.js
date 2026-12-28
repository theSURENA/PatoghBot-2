const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// §1: moderator self-detection + «اتصال به چت» wizard.
// - a command while the bot is explicitly NOT a moderator gets an explanation,
//   not silence, throttled to once per channel per 10 minutes;
// - 'unknown' never blocks a command (it only triggers a background re-check);
// - the bot's own message carrying a moderator badge marks the channel verified;
// - verifyAllModerators re-checks every connected channel (server start + periodic);
// - GET /api/chat/status and POST /api/chat/test (owner-only) prove the connection.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-mod-connect-'));
process.env.DB_PATH = path.join(dir, 'test.db');

// Mutable Kick v2 moderators payload, set per test.
let v2Moderators = [];
const chatCalls = [];
const json = (obj, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => obj });
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('/public/v1/chat') && opts.method === 'POST') {
    let body = null;
    try { body = JSON.parse(opts.body); } catch { body = null; }
    chatCalls.push({ url: u, body });
    return json({ data: { message_id: `m-${chatCalls.length}` } });
  }
  if (u.includes('/public/v1/events/subscriptions')) return json({ data: [] });
  if (u.includes('kick.com/api/v2/channels/') && u.includes('/chatroom')) {
    return json({ id: 9001, moderators: v2Moderators });
  }
  if (u.includes('kick.com/api/v2/channels/')) {
    return json({ chatroom: { id: 9001, moderators: v2Moderators } });
  }
  if (u.includes('/chatrooms/') && u.includes('/moderators')) {
    return json({ data: v2Moderators });
  }
  return json({});
};

const express = require('express');
const db = require('./db');
const session = require('./session');
const bot = require('./bot');
const modVerify = require('./mod-verify');
const webhooks = require('./webhooks');
const { updateSettings, getSettings, getChannel } = require('./channels');
const routes = require('./routes');

const now = Date.now();
const C_NOTMOD = 6001;
const C_VERIFIED = 6002;
const C_UNKNOWN = 6003;
const C_ROUTE = 6004;
const BOT_KICK_ID = 4242;
const insertChannel = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
insertChannel.run(C_NOTMOD, 'notmod', 'notmod', 'token-notmod', now + 3600e3, now);
insertChannel.run(C_VERIFIED, 'verchan', 'verchan', 'token-verchan', now + 3600e3, now);
insertChannel.run(C_UNKNOWN, 'unkchan', 'unkchan', 'token-unkchan', now + 3600e3, now);
insertChannel.run(C_ROUTE, 'routechan', 'routechan', 'token-routechan', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)')
  .run(BOT_KICK_ID, 'PATOGHbot', 'bot-token', 'bot-refresh', now + 3600e3, now);
updateSettings(C_NOTMOD, { bot_mod_status: 'not_mod' });
updateSettings(C_VERIFIED, { bot_mod_status: 'verified' });
updateSettings(C_UNKNOWN, { bot_mod_status: 'unknown' });

const viewer = { id: 777, username: 'viewer1', badges: [] };

test('دستور وقتی ربات مادریتور نیست با توضیح جواب داده می‌شود، نه با جواب دستور', async () => {
  chatCalls.length = 0;
  await bot.runCommand(C_NOTMOD, viewer, '!شعر');
  assert.equal(chatCalls.length, 1);
  assert.match(chatCalls[0].body.content, /\/mod PATOGHbot/);
  assert.doesNotMatch(chatCalls[0].body.content, /حافظ|سعدی|مولانا|خیام|نظامی|فردوسی/);
});

test('توضیح مادریتور نشدن حداکثر هر ۱۰ دقیقه یک بار فرستاده می‌شود', async () => {
  await bot.runCommand(C_NOTMOD, viewer, '!شعر');
  await bot.runCommand(C_NOTMOD, viewer, '!فال');
  assert.equal(chatCalls.length, 1);
});

test('وقتی مادریتور تایید شده، دستور عادی جواب داده می‌شود', async () => {
  const before = chatCalls.length;
  await bot.runCommand(C_VERIFIED, viewer, '!شعر');
  assert.equal(chatCalls.length, before + 1);
  assert.doesNotMatch(chatCalls[chatCalls.length - 1].body.content, /مادریتورم/);
  assert.ok(chatCalls[chatCalls.length - 1].body.content.length > 10);
});

test('وضعیت نامشخص دستور را مسدود نمی‌کند', async () => {
  const before = chatCalls.length;
  await bot.runCommand(C_UNKNOWN, viewer, '!شعر');
  assert.equal(chatCalls.length, before + 1);
  assert.doesNotMatch(chatCalls[chatCalls.length - 1].body.content, /مادریتورم/);
});

test('verifyAllModerators مادریتور شدن را از API کیک می‌خواند', async () => {
  v2Moderators = [{ username: 'PATOGHbot' }];
  const results = await modVerify.verifyAllModerators();
  assert.ok(results.length >= 4);
  assert.equal(getSettings(C_NOTMOD).bot_mod_status, 'verified');
  assert.equal(getSettings(C_VERIFIED).bot_mod_status, 'verified');
});

test('پیام خود ربات با بج مادریتور، وضعیت را تایید می‌کند (خودتشخیصی)', async () => {
  updateSettings(C_ROUTE, { bot_mod_status: 'unknown' });
  const channel = getChannel(C_ROUTE);
  await webhooks.onChat(channel, {
    message_id: 'self-1',
    content: 'سلام! PatoghBot به چت وصل شد',
    created_at: new Date().toISOString(),
    sender: { user_id: BOT_KICK_ID, username: 'PATOGHbot', identity: { badges: [{ type: 'moderator', text: 'مادریشن' }] } },
  });
  assert.equal(getSettings(C_ROUTE).bot_mod_status, 'verified');
});

// ---- HTTP endpoints (same harness as command-routes.test.js) ----

const app = express();
app.use(express.json());
app.use('/api', routes.api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});
const server = http.createServer(app);
test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function request(method, pathname, token, body) {
  return new Promise((resolve, reject) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1', port: server.address().port, path: pathname, method,
      headers: {
        ...(token ? { Cookie: `pb_session=${encodeURIComponent(token)}` } : {}),
        ...(text ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } : {}),
      },
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(data); } catch { parsed = null; }
        resolve({ status: res.statusCode, body: parsed });
      });
    });
    req.on('error', reject);
    if (text) req.write(text);
    req.end();
  });
}

const ownerToken = session.createSession(C_ROUTE);
db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES(?,?,'fixture_access',0)").run(C_ROUTE,555);
const modToken = session.createSession(C_ROUTE, 'moderator', 555);

test('GET /api/chat/status وضعیت زنده چت و مادریتور را می‌دهد', async () => {
  const r = await request('GET', '/api/chat/status', ownerToken);
  assert.equal(r.status, 200);
  assert.equal(typeof r.body.listening, 'boolean');
  assert.equal(r.body.mod_status, 'verified');
  assert.equal(r.body.bot_connected, true);
  // 2026-12-11: streamers see bot_connected only, no bot internals.
  assert.equal('bot_username' in r.body, false);
});

test('GET /api/chat/status بدون ورود 401 می‌دهد', async () => {
  const r = await request('GET', '/api/chat/status', null);
  assert.equal(r.status, 401);
});

test('POST /api/chat/test پیام تست می‌فرستد و وضعیت مادریتور را دوباره بررسی می‌کند', async () => {
  v2Moderators = [{ username: 'PATOGHbot' }];
  const before = chatCalls.length;
  const r = await request('POST', '/api/chat/test', ownerToken, {});
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.ok(String(r.body.id).length > 0);
  assert.equal(r.body.mod_status, 'verified');
  assert.equal(chatCalls.length, before + 1);
  assert.match(chatCalls[chatCalls.length - 1].body.content, /PatoghBot به چت وصل شد/);
});

test('POST /api/chat/test برای صاحب کانال و مادریتور باز است، مهمان نه', async () => {
  const noAuth = await request('POST', '/api/chat/test', null, {});
  assert.equal(noAuth.status, 401);
  const asMod = await request('POST', '/api/chat/test', modToken, {});
  assert.equal(asMod.status, 200);
});

test('only server evidence for the configured bot changes mod status', async () => {
  const prior=v2Moderators;
  try {
    v2Moderators=[{user_id:BOT_KICK_ID+500,username:'PATOGHbot'}];
    const verify = await request('POST','/api/connection/verify',ownerToken,{channel_id:C_ROUTE,browser_moderators:[{user_id:BOT_KICK_ID}]});
    assert.equal(verify.body.mod_status,'not_mod');
    assert.equal((await request('GET','/api/chat/status',ownerToken)).body.mod_status,'not_mod');
    assert.equal((await request('POST','/api/connection/verify',ownerToken,{channel_id:C_VERIFIED})).status,409);
    assert.equal((await request('POST','/api/bot/mute',ownerToken,{muted:true})).status,403);
    v2Moderators=[{user_id:BOT_KICK_ID}];
    const check=await request('POST','/api/connection/verify',ownerToken,{channel_id:C_ROUTE});
    assert.equal(check.body.mod_status,'verified');
    assert.equal((await request('GET','/api/chat/status',ownerToken)).body.mod_status,'verified');
    assert.equal(getSettings(C_ROUTE).bot_setup_pending,false);
  } finally { v2Moderators=prior }
});
