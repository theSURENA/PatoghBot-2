const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// §5 moderator mode:
// - a moderator of several channels (session channel_id 0, nothing picked
//   yet) can list their channels with live status + viewers and pick one —
//   the /moderator/* routes must not sit behind requireChannel;
// - picking a channel they do not moderate is refused;
// - ban/timeout/unban and message deletion by a moderator go out with the
//   moderator's OWN token, never the streamer's and never the bot's;
// - the rights list (what a moderator can / cannot do) is exposed to the UI.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-mod-mode-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const calls = [];
const json = (obj, status = 200) => ({ ok: status < 400, status, json: async () => obj });
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  let body = null;
  try { body = opts.body ? JSON.parse(opts.body) : null; } catch { body = null; }
  calls.push({ url: u, method: opts.method || 'GET', auth: opts.headers?.Authorization, body });
  if (u.includes('/public/v1/chat')) return json({ data: { message_id: 'm-1' } });
  return json({ data: {} });
};

const express = require('express');
const db = require('./db');
const session = require('./session');
const routes = require('./routes');

const now = Date.now();
const C_LIVE = 9101;
const C_OFF = 9102;
const C_OTHER = 9103;
const MOD = 555;
const insertChannel = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, avatar_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
insertChannel.run(C_LIVE, 'livechan', 'livechan', 'token-owner-live', now + 3600e3, 'https://example.com/a.png', now);
insertChannel.run(C_OFF, 'offchan', 'offchan', 'token-owner-off', now + 3600e3, null, now);
insertChannel.run(C_OTHER, 'otherchan', 'otherchan', 'token-owner-other', now + 3600e3, null, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)')
  .run(4242, 'PATOGHbot', 'bot-token', 'bot-refresh', now + 3600e3, now);
for (const c of [C_LIVE, C_OFF]) {
  db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, access_token, refresh_token, token_expires_at, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(c, MOD, 'moduser', 'mod-token', 'mod-refresh', now + 3600e3, now);
}
db.prepare('INSERT INTO live_state (channel_id, is_live, title, category_name, viewers, started_at, updated_at) VALUES (?, 1, ?, ?, ?, ?, ?)')
  .run(C_LIVE, 'لایو امشب', 'Just Chatting', 321, now - 3600e3, now);
db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run('msg-1', C_LIVE, 777, 'viewer1', 'اسپم', now);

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
        resolve({ status: res.statusCode, body: parsed, headers: res.headers });
      });
    });
    req.on('error', reject);
    if (text) req.write(text);
    req.end();
  });
}

// Multi-channel moderator: logged in, no channel picked yet.
const unpickedToken = session.createSession(0, 'moderator', MOD);
const modToken = session.createSession(C_LIVE, 'moderator', MOD);

test('مادریتور چندکاناله قبل از انتخاب کانال، لیست را با وضعیت زنده و بیننده می‌بیند', async () => {
  const r = await request('GET', '/api/moderator/channels', unpickedToken);
  assert.equal(r.status, 200);
  assert.equal(r.body.items.length, 2);
  const live = r.body.items.find((i) => i.channel_id === C_LIVE);
  assert.equal(live.is_live, true);
  assert.equal(live.viewers, 321);
  assert.equal(live.avatar_url, 'https://example.com/a.png');
  const off = r.body.items.find((i) => i.channel_id === C_OFF);
  assert.equal(off.is_live, false);
  assert.ok(Array.isArray(r.body.rights.can) && r.body.rights.can.length > 0);
  assert.ok(Array.isArray(r.body.rights.cannot) && r.body.rights.cannot.length > 0);
});

test('انتخاب کانال با یک کلیک کار می‌کند و کانال بی‌ربط رد می‌شود', async () => {
  const ok = await request('POST', '/api/moderator/pick', unpickedToken, { channel_id: C_LIVE });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.channel_id, C_LIVE);
  const no = await request('POST', '/api/moderator/pick', unpickedToken, { channel_id: C_OTHER });
  assert.equal(no.status, 403);
  const anon = await request('GET', '/api/moderator/channels', null);
  assert.equal(anon.status, 401);
});

test('بن و تایم‌اوت مادریتور با توکن خودش می‌رود، نه استریمر و نه ربات', async () => {
  calls.length = 0;
  const ban = await request('POST', '/api/moderation/bans', modToken, { user_id: 777, duration: 10, reason: 'اسپم' });
  assert.equal(ban.status, 200);
  const unban = await request('DELETE', '/api/moderation/bans', modToken, { user_id: 777 });
  assert.equal(unban.status, 200);
  const modCalls = calls.filter((c) => c.url.includes('/public/v1/moderation/bans'));
  assert.equal(modCalls.length, 2);
  for (const c of modCalls) {
    assert.equal(c.auth, 'Bearer mod-token');
    assert.equal(c.body.broadcaster_user_id, C_LIVE);
  }
});

test('حذف پیام توسط مادریتور با توکن خودش می‌رود', async () => {
  calls.length = 0;
  const r = await request('POST', '/api/chat/msg-1/delete', modToken, {});
  assert.equal(r.status, 200);
  const del = calls.find((c) => c.method === 'DELETE' && c.url.includes('/public/v1/chat/msg-1'));
  assert.ok(del, 'delete called');
  assert.equal(del.auth, 'Bearer mod-token');
  const row = db.prepare('SELECT deleted FROM chat_messages WHERE id = ?').get('msg-1');
  assert.equal(row.deleted, 1);
});
