const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// Reconnect-needed state for moderation:ban (and, by the same mechanism,
// moderation:chat_message:manage on the bot account). Kick returns the granted
// scopes with the token; a connection made before the scope existed has NULL
// scopes, and /me reports it as not ready so the streamer can reconnect once.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-scopes-'));
process.env.DB_PATH = path.join(dir, 'test.db');

let tokenScope = 'user:read channel:read channel:write chat:write events:subscribe moderation:ban';
globalThis.fetch = async () => ({
  ok: true,
  status: 200,
  json: async () => ({
    access_token: 'tok-new',
    refresh_token: 'ref-new',
    expires_in: 3600,
    ...(tokenScope === null ? {} : { scope: tokenScope }),
  }),
});

const express = require('express');
const db = require('./db');
const session = require('./session');
const kick = require('./kick');
const routes = require('./routes');

const C = 9101;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'scopechan', 'scopechan', 'token-owner', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)')
  .run(778, 'patoghbot', 'bot-token-y', 'bot-refresh-y', now + 3600e3, now);
const ownerSession = session.createSession(C);
db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES(?,?,'fixture_access',0)").run(C,4343);
const moderatorSession = session.createSession(C, 'moderator', 4343);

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

test('اسکوپ از پاسخ توکن خوانده و ذخیره می‌شود؛ رفرش بدون اسکوپ، قبلی را پاک نمی‌کند', async () => {
  tokenScope = 'user:read moderation:ban';
  const t = await kick.tokenRequest({ grant_type: 'authorization_code', code: 'x' });
  assert.equal(t.scope, 'user:read moderation:ban');
  kick.store('channel', C, t);
  assert.equal(db.prepare('SELECT scopes FROM channels WHERE id = ?').get(C).scopes, 'user:read moderation:ban');

  tokenScope = null;
  const t2 = await kick.tokenRequest({ grant_type: 'refresh_token', refresh_token: 'ref-new' });
  assert.equal(t2.scope, null);
  kick.store('channel', C, t2);
  assert.equal(db.prepare('SELECT scopes FROM channels WHERE id = ?').get(C).scopes, 'user:read moderation:ban');
  tokenScope = 'user:read channel:read channel:write chat:write events:subscribe moderation:ban';
});

test('/me برای صاحب کانال آماده‌بودن بن را گزارش می‌کند؛ حساب ربات فقط bot_connected است', async () => {
  // No scopes stored yet: reconnect needed.
  db.prepare('UPDATE channels SET scopes = NULL WHERE id = ?').run(C);
  db.prepare('UPDATE bot_account SET scopes = NULL WHERE id = 1').run();
  let me = JSON.parse((await request('GET', '/api/me', ownerSession)).body);
  assert.equal(me.moderation_ban_ready, false);
  // 2026-12-11: the bot account is owner/admin-only; streamers see only
  // bot_connected, never bot internals or a delete-ready action.
  assert.equal(typeof me.bot_connected, 'boolean');
  assert.equal('bot' in me, false);
  assert.equal('moderation_delete_ready' in me, false);

  // Scopes without the moderation ones: still not ready.
  db.prepare('UPDATE channels SET scopes = ? WHERE id = ?').run('user:read channel:read', C);
  me = JSON.parse((await request('GET', '/api/me', ownerSession)).body);
  assert.equal(me.moderation_ban_ready, false);

  // With the scopes: ready.
  db.prepare('UPDATE channels SET scopes = ? WHERE id = ?').run('user:read moderation:ban', C);
  db.prepare('UPDATE bot_account SET scopes = ? WHERE id = 1').run('user:read moderation:chat_message:manage');
  me = JSON.parse((await request('GET', '/api/me', ownerSession)).body);
  assert.equal(me.moderation_ban_ready, true);
});

test('/me برای مادریتور اسکوپ صاحب کانال را آماده نشان نمی‌دهد', async () => {
  const res = await request('GET', '/api/me', moderatorSession);
  const me = JSON.parse(res.body);
  assert.equal(me.moderation_ban_ready, false);
  assert.equal('moderation_delete_ready' in me, false);
});
