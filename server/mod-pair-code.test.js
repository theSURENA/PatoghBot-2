const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// §1 v2 — pairing code: the connections page shows a one-time 12-character
// alphanumeric code; the streamer or a moderator types it in Kick chat and
// the bot marks the channel verified. Wrong/expired codes and codes from
// ordinary chatters are silently ignored and never consume the code; a
// correct code is one-time use. The API check (mod-verify.js) and badge
// self-detection stay untouched.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-mod-pair-'));
process.env.DB_PATH = path.join(dir, 'test.db');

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
  if (u.includes('kick.com/api/v2/channels/')) return json({ chatroom: { id: 9001, moderators: [] } });
  return json({});
};

const express = require('express');
const db = require('./db');
const session = require('./session');
const modPairCode = require('./mod-pair-code');
const webhooks = require('./webhooks');
const { updateSettings, getSettings, getChannel } = require('./channels');
const routes = require('./routes');

const now = Date.now();
const C_PAIR = 7001;
const C_ROUTE = 7002;
const BOT_KICK_ID = 4242;
const insertChannel = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
insertChannel.run(C_PAIR, 'pairchan', 'pairchan', 'token-pair', now + 3600e3, now);
insertChannel.run(C_ROUTE, 'routechan', 'routechan', 'token-route', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)')
  .run(BOT_KICK_ID, 'PATOGHbot', 'bot-token', 'bot-refresh', now + 3600e3, now);
updateSettings(C_PAIR, { bot_mod_status: 'unknown' });
updateSettings(C_ROUTE, { bot_mod_status: 'unknown' });

function chatPayload(channelId, senderId, username, content, badges = []) {
  return {
    message_id: `msg-${channelId}-${Math.random().toString(36).slice(2)}`,
    content,
    created_at: new Date().toISOString(),
    sender: { user_id: senderId, username, identity: { badges: badges.map((t) => ({ type: t, text: t })) } },
  };
}

test('ساختن کد: ۱۲ کاراکتر حروف+عدد، ۱۰ دقیقه اعتبار، در تنظیمات کانال ذخیره می‌شود', () => {
  const created = modPairCode.createModPairCode(C_PAIR);
  assert.match(created.code, /^[A-Za-z0-9]{12}$/);
  assert.ok(created.expires_at > Date.now() + 9 * 60e3);
  assert.ok(created.expires_at <= Date.now() + 10 * 60e3 + 1000);
  const stored = getSettings(C_PAIR).mod_pair_code;
  assert.equal(stored.code, created.code);
  assert.equal(modPairCode.getModPairCode(C_PAIR).code, created.code);
});

test('کدهای ساخته‌شده یکتا و تصادفی‌اند و هر سه دسته کاراکتر را دارند', () => {
  const seen = new Set();
  let hasUpper = false;
  let hasLower = false;
  let hasDigit = false;
  for (let i = 0; i < 100; i++) {
    const code = modPairCode.generateCode();
    assert.match(code, /^[A-Za-z0-9]{12}$/);
    assert.ok(!seen.has(code), 'دو کد یکسان ساخته نشد');
    seen.add(code);
    if (/[A-Z]/.test(code)) hasUpper = true;
    if (/[a-z]/.test(code)) hasLower = true;
    if (/[0-9]/.test(code)) hasDigit = true;
  }
  assert.ok(hasUpper && hasLower && hasDigit, 'کدها از هر سه دسته حروف بزرگ، حروف کوچک و عدد می‌آیند');
});

test('کد اشتباه تایید نمی‌کند و کد را مصرف نمی‌کند', async () => {
  const { code } = modPairCode.createModPairCode(C_PAIR);
  const r = modPairCode.tryVerifyWithCode(C_PAIR, 'AAAAAAAAAAAA', { user_id: C_PAIR, username: 'pairchan', identity: { badges: [{ type: 'broadcaster' }] } });
  assert.equal(r.matched, false);
  assert.equal(getSettings(C_PAIR).bot_mod_status, 'unknown');
  assert.equal(modPairCode.getModPairCode(C_PAIR).code, code);
});

test('کد درست از فرستنده عادی تایید نمی‌کند و کد را مصرف نمی‌کند', async () => {
  const { code } = modPairCode.createModPairCode(C_PAIR);
  const channel = getChannel(C_PAIR);
  const before = chatCalls.length;
  await webhooks.onChat(channel, chatPayload(C_PAIR, 999, 'viewer1', code));
  assert.equal(getSettings(C_PAIR).bot_mod_status, 'unknown');
  assert.equal(modPairCode.getModPairCode(C_PAIR).code, code);
  assert.equal(chatCalls.length, before, 'کد جفت‌سازی هرگز جواب عمومی در چت نمی‌دهد');
});

test('کد صاحب کانال فقط دریافت چت را تایید می‌کند و یک‌بارمصرف است', async () => {
  const { code } = modPairCode.createModPairCode(C_PAIR);
  const channel = getChannel(C_PAIR);
  const before = chatCalls.length;
  await webhooks.onChat(channel, chatPayload(C_PAIR, C_PAIR, 'pairchan', code, ['broadcaster']));
  assert.equal(getSettings(C_PAIR).bot_mod_status, 'unknown');
  assert.ok(getSettings(C_PAIR).chat_paired_at);
  assert.notEqual(getSettings(C_PAIR).bot_mod_method, 'code');
  assert.equal(modPairCode.getModPairCode(C_PAIR).code, null);
  assert.equal(chatCalls.length, before, 'تایید کد هرگز جواب عمومی در چت نمی‌دهد');
  // Same code again: already consumed, status stays but nothing re-verifies.
  updateSettings(C_PAIR, { bot_mod_status: 'unknown', bot_mod_method: undefined });
  const again = modPairCode.tryVerifyWithCode(C_PAIR, code, { user_id: C_PAIR, username: 'pairchan', identity: { badges: [{ type: 'broadcaster' }] } });
  assert.equal(again.matched, false);
  assert.equal(getSettings(C_PAIR).bot_mod_status, 'unknown');
});

test('کد مادریتور دسترسی مدیریت ربات را تایید نمی‌کند', async () => {
  const { code } = modPairCode.createModPairCode(C_PAIR);
  const channel = getChannel(C_PAIR);
  await webhooks.onChat(channel, chatPayload(C_PAIR, 1234, 'somemod', `سلام ${code}`, ['moderator']));
  assert.equal(getSettings(C_PAIR).bot_mod_status, 'unknown');
  assert.ok(getSettings(C_PAIR).chat_paired_at);
  assert.notEqual(getSettings(C_PAIR).bot_mod_method, 'code');
});

test('کد میان چند کلمه دیگر هم پیدا می‌شود؛ کلمه کوتاه ۱۲ کاراکتریِ اشتباه مصرف نمی‌کند', async () => {
  const { code } = modPairCode.createModPairCode(C_PAIR);
  const channel = getChannel(C_PAIR);
  // A different 12-char token first, the real code second: only the real one verifies.
  await webhooks.onChat(channel, chatPayload(C_PAIR, C_PAIR, 'pairchan', `AAAAAAAAAAAA ${code} سلام`, ['broadcaster']));
  assert.equal(getSettings(C_PAIR).bot_mod_status, 'unknown');
  assert.ok(getSettings(C_PAIR).chat_paired_at);
  assert.deepEqual(modPairCode.extractCodes('hello world'), []);
  assert.equal(modPairCode.extractCode('کد من Ab3xK9mQ2wErT است'), 'Ab3xK9mQ2wErT');
});

test('کد منقضی تایید نمی‌کند', async () => {
  const { code } = modPairCode.createModPairCode(C_PAIR);
  updateSettings(C_PAIR, {
    bot_mod_status: 'unknown',
    mod_pair_code: { code, created_at: Date.now() - 11 * 60e3, expires_at: Date.now() - 60e3 },
  });
  assert.equal(modPairCode.getModPairCode(C_PAIR).expired, true);
  const r = modPairCode.tryVerifyWithCode(C_PAIR, code, { user_id: C_PAIR, username: 'pairchan', identity: { badges: [{ type: 'broadcaster' }] } });
  assert.equal(r.matched, false);
  assert.equal(r.reason, 'expired');
  assert.equal(getSettings(C_PAIR).bot_mod_status, 'unknown');
});

test('ساختن کد تازه، کد قبلی را باطل می‌کند', () => {
  const first = modPairCode.createModPairCode(C_PAIR);
  const second = modPairCode.createModPairCode(C_PAIR);
  assert.notEqual(second.code, first.code);
  const r = modPairCode.tryVerifyWithCode(C_PAIR, first.code, { user_id: C_PAIR, username: 'pairchan', identity: { badges: [{ type: 'broadcaster' }] } });
  assert.equal(r.matched, false);
  assert.equal(r.reason, 'wrong_code');
});

// ---- HTTP endpoints (same harness as mod-connect.test.js) ----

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
const modToken = session.createSession(C_ROUTE, 'moderator', 555);

test('POST /api/mod-code کد می‌سازد و GET همان کد را برمی‌گرداند', async () => {
  const created = await request('POST', '/api/mod-code', ownerToken, {});
  assert.equal(created.status, 200);
  assert.match(created.body.code, /^[A-Za-z0-9]{12}$/);
  assert.ok(created.body.expires_at > Date.now());
  const fetched = await request('GET', '/api/mod-code', ownerToken);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.code, created.body.code);
  assert.equal(fetched.body.expires_at, created.body.expires_at);
});

test('POST دوباره /api/mod-code کد قبلی را باطل می‌کند', async () => {
  const first = await request('POST', '/api/mod-code', ownerToken, {});
  const second = await request('POST', '/api/mod-code', ownerToken, {});
  assert.equal(second.status, 200);
  assert.notEqual(second.body.code, first.body.code);
  const r = modPairCode.tryVerifyWithCode(C_ROUTE, first.body.code, { user_id: C_ROUTE, username: 'routechan', identity: { badges: [{ type: 'broadcaster' }] } });
  assert.equal(r.matched, false);
});

test('GET /api/chat/status روش تایید (mod_method) را هم می‌دهد', async () => {
  const r = await request('GET', '/api/chat/status', ownerToken);
  assert.equal(r.status, 200);
  assert.ok('mod_method' in r.body);
});

test('اندپوینت‌های کد فقط برای صاحب کانال است', async () => {
  const noAuthGet = await request('GET', '/api/mod-code', null);
  assert.equal(noAuthGet.status, 401);
  const noAuthPost = await request('POST', '/api/mod-code', null, {});
  assert.equal(noAuthPost.status, 401);
  const asModGet = await request('GET', '/api/mod-code', modToken);
  assert.equal(asModGet.status, 403);
  const asModPost = await request('POST', '/api/mod-code', modToken, {});
  assert.equal(asModPost.status, 403);
});
