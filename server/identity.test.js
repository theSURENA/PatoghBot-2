// Identity, strict (feedback 2026-12-10 item 5 + round-4 §6):
// - every bot/command reply goes out ONLY with the PATOGHbot account token;
// - a human chat message goes out ONLY with the logged-in streamer's own
//   token (as:'channel') or the logged-in moderator's own token
//   (as:'moderator'); the two are never mixed;
// - the bot never answers its own messages;
// - a moderator can list the channels they moderate (full Mini App + bot
//   access is enforced by the routes, tested here at the API level).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-identity-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const chatCalls = [];
const json = (obj, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => obj });
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('/public/v1/chat') && opts.method === 'POST') {
    let body = null;
    try { body = JSON.parse(opts.body); } catch { body = null; }
    chatCalls.push({ url: u, body, auth: opts.headers?.Authorization || opts.headers?.authorization || null });
    return json({ data: { message_id: `m-${chatCalls.length}` } });
  }
  if (u.includes('/public/v1/events/subscriptions')) return json({ data: [] });
  if (u.includes('kick.com/api/v2/channels/')) return json({ chatroom: { id: 9001, moderators: [] } });
  return json({});
};

const express = require('express');
const db = require('./db');
const session = require('./session');
const bot = require('./bot');
const webhooks = require('./webhooks');
const { getChannel } = require('./channels');
const routes = require('./routes');

const now = Date.now();
const C_ID = 8001;
const BOT_KICK_ID = 4242;
const MOD_KICK_ID = 555;
db.prepare('INSERT INTO channels (id, slug, username, access_token, refresh_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C_ID, 'idchan', 'idchan', 'chan-token', 'chan-refresh', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)')
  .run(BOT_KICK_ID, 'PATOGHbot', 'bot-token', 'bot-refresh', now + 3600e3, now);
db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, access_token, refresh_token, token_expires_at, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C_ID, MOD_KICK_ID, 'somemod', 'mod-token', 'mod-refresh', now + 3600e3, now);

test('پیام ربات فقط با توکن PATOGHbot فرستاده می‌شود', async () => {
  chatCalls.length = 0;
  await bot.say(C_ID, 'سلام چت!', { as: 'bot' });
  assert.equal(chatCalls.length, 1);
  assert.equal(chatCalls[0].auth, 'Bearer bot-token');
});

test('پیام آدمیِ استریمر فقط با توکن خود استریمر فرستاده می‌شود', async () => {
  chatCalls.length = 0;
  await bot.say(C_ID, 'سلام از طرف خودم', { as: 'channel' });
  assert.equal(chatCalls.length, 1);
  assert.equal(chatCalls[0].auth, 'Bearer chan-token');
});

test('پیام آدمیِ مادریتور فقط با توکن خود مادریتور فرستاده می‌شود', async () => {
  chatCalls.length = 0;
  await bot.say(C_ID, 'سلام از طرف ماد', { as: 'moderator', moderatorId: MOD_KICK_ID });
  assert.equal(chatCalls.length, 1);
  assert.equal(chatCalls[0].auth, 'Bearer mod-token');
});

test('ربات هرگز به پیام خودش جواب نمی‌دهد', async () => {
  const channel = getChannel(C_ID);
  const before = chatCalls.length;
  await webhooks.onChat(channel, {
    message_id: 'msg-bot-self',
    content: '!امتیاز',
    created_at: new Date().toISOString(),
    sender: { user_id: BOT_KICK_ID, username: 'PATOGHbot', identity: { badges: [{ type: 'bot', text: 'bot' }] } },
  });
  assert.equal(chatCalls.length, before, 'پیام خود ربات هیچ خروجی در چت ندارد');
});

// ---- Moderator channel list (full access for moderators) ----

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

function request(method, pathname, token) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1', port: server.address().port, path: pathname, method,
      headers: token ? { Cookie: `pb_session=${encodeURIComponent(token)}` } : {},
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
    req.end();
  });
}

test('مادریتور لیست کانال‌هایی را که در آن‌ها مادریتور است می‌بیند', async () => {
  const modToken = session.createSession(0, 'moderator', MOD_KICK_ID);
  const r = await request('GET', '/api/moderator/channels', modToken);
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body.items));
  assert.ok(r.body.items.some((c) => c.channel_id === C_ID && c.slug === 'idchan'));
});
