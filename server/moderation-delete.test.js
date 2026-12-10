const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// Moderation-delete end to end: POST /api/chat/:id/delete calls Kick's DELETE
// /public/v1/chat/:id with the BOT account token (kind 'bot', scope
// moderation:chat_message:manage), marks the message deleted locally, and
// tells the streamer in plain words when the bot token lacks the scope.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-moddel-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const calls = [];
let kickStatus = 200;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  calls.push({ url: u, method: opts.method, auth: opts.headers?.Authorization });
  return { ok: kickStatus < 400, status: kickStatus, json: async () => ({ message: 'Forbidden' }) };
};

const express = require('express');
const db = require('./db');
const session = require('./session');
const routes = require('./routes');

const C = 9001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'delchan', 'delchan', 'token-owner', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)')
  .run(777, 'patoghbot', 'bot-token-x', 'bot-refresh-x', now + 3600e3, now);
// Round-4 §5 (identity): a moderator's delete runs with the moderator's OWN
// token, so the moderator row (with tokens) must exist for the live-op test.
db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, access_token, refresh_token, token_expires_at, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C, 4242, 'mod1', 'mod-token', 'mod-refresh', now + 3600e3, now);
const ownerSession = session.createSession(C);
const moderatorSession = session.createSession(C, 'moderator', 4242);
const seed = (id, pinned = 0) => db.prepare(
  'INSERT INTO chat_messages (id, channel_id, sender_id, username, color, badges, content, flagged, pinned, deleted, is_command, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0, 0, ?)'
).run(id, C, 123, 'viewer1', '#53FC18', '[]', 'hello', pinned, now);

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
      hostname: '127.0.0.1',
      port: server.address().port,
      path: pathname,
      method,
      headers: token ? { Cookie: `pb_session=${encodeURIComponent(token)}` } : {},
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (part) => { data += part; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('حذف پیام: درخواست دقیق Kick با توکن ربات + علامت حذف در دیتابیس', async () => {
  seed('msg-1', 1);
  calls.length = 0;
  const res = await request('POST', '/api/chat/msg-1/delete', ownerSession);
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), { ok: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.kick.com/public/v1/chat/msg-1');
  assert.equal(calls[0].method, 'DELETE');
  assert.equal(calls[0].auth, 'Bearer bot-token-x');
  const row = db.prepare('SELECT deleted, pinned FROM chat_messages WHERE id = ?').get('msg-1');
  assert.equal(row.deleted, 1);
  assert.equal(row.pinned, 0, 'a deleted message must not stay pinned');
});

test('مادریتور هم می‌تواند پیام حذف کند (عملیات زنده)', async () => {
  seed('msg-2');
  calls.length = 0;
  const res = await request('POST', '/api/chat/msg-2/delete', moderatorSession);
  assert.equal(res.status, 200);
  assert.equal(calls[0].auth, 'Bearer mod-token', 'a moderator deletes with their OWN token, never the bot token');
});

test('اگر Kick با 403 جواب دهد، خطا اسکوپ را به زبان ساده می‌گوید', async () => {
  seed('msg-3');
  kickStatus = 403;
  const res = await request('POST', '/api/chat/msg-3/delete', ownerSession);
  assert.equal(res.status, 403);
  assert.match(res.body, /moderation:chat_message:manage/);
  assert.equal(db.prepare('SELECT deleted FROM chat_messages WHERE id = ?').get('msg-3').deleted, 0);
  kickStatus = 200;
});

test('بدون نشست حذف رد می‌شود', async () => {
  const res = await request('POST', '/api/chat/msg-1/delete', null);
  assert.equal(res.status, 401);
});
